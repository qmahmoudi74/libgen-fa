import "server-only";
import { foldText } from "./ai";
import type { ResultItem } from "./types";

/**
 * مرتب‌سازی «محبوب‌ترین»:
 * API رسمی لایبجن (index.php / json.php) هیچ فیلد یا پارامتر محبوبیتی ندارد؛
 * برای اینکه عدد و رتبه‌بندی ساختگی نباشد، دادهٔ محبوبیت از Open Library Search API
 * خوانده می‌شود: ابتدا با ISBN و برای کتاب‌های بدون تطابق ISBN، با جست‌وجوی دسته‌ای
 * عنوان. معیار: تعداد «می‌خواهم بخوانم»، «خوانده‌شده» و تعداد/میانگین امتیازها.
 */

interface OlDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  isbn?: string[];
  want_to_read_count?: number;
  already_read_count?: number;
  currently_reading_count?: number;
  ratings_count?: number;
  ratings_average?: number;
}

interface OlResponse {
  docs?: OlDoc[];
}

interface PopularityData {
  wantToRead: number;
  alreadyRead: number;
  ratingsCount: number;
  ratingsAverage: number | null;
}

type Cached = { data: PopularityData | null; at: number };

const holder = globalThis as typeof globalThis & {
  __libgenFaPopularity?: Map<string, Cached>;
};
const TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_LIMIT = 6000;
const OL_TIMEOUT_MS = 5500;
const OL_FIELDS =
  "key,title,author_name,isbn,want_to_read_count,already_read_count,currently_reading_count,ratings_count,ratings_average";

function cache(): Map<string, Cached> {
  if (!holder.__libgenFaPopularity) holder.__libgenFaPopularity = new Map();
  return holder.__libgenFaPopularity;
}

function cacheSet(key: string, data: PopularityData | null) {
  const memory = cache();
  if (memory.has(key)) memory.delete(key);
  else if (memory.size >= CACHE_LIMIT) {
    const oldest = memory.keys().next().value;
    if (oldest) memory.delete(oldest);
  }
  memory.set(key, { data, at: Date.now() });
}

function normalizeIsbn(raw: string): string | null {
  const digits = raw.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (digits.length === 13 && /^97[89]\d{10}$/.test(digits)) return digits;
  if (digits.length === 10 && /^\d{9}[\dX]$/.test(digits)) return digits;
  return null;
}

function isbnsOf(item: ResultItem): string[] {
  if (!item.isbn) return [];
  const found: string[] = [];
  for (const part of item.isbn.split(/[;,/|]+/)) {
    const normalized = normalizeIsbn(part.trim());
    if (normalized && !found.includes(normalized)) found.push(normalized);
  }
  // اولویت با ISBN-13
  return found.sort((a, b) => b.length - a.length).slice(0, 2);
}

function toData(doc: OlDoc): PopularityData {
  return {
    wantToRead: Number(doc.want_to_read_count) || 0,
    alreadyRead: Number(doc.already_read_count) || 0,
    ratingsCount: Number(doc.ratings_count) || 0,
    ratingsAverage:
      typeof doc.ratings_average === "number" ? doc.ratings_average : null,
  };
}

function scoreOf(data: PopularityData): number {
  return (
    data.wantToRead +
    data.alreadyRead * 0.7 +
    data.ratingsCount * 2.5 +
    (data.ratingsAverage ?? 0) * data.ratingsCount * 0.4
  );
}

function hasSignal(data: PopularityData): boolean {
  return data.wantToRead + data.alreadyRead + data.ratingsCount > 0;
}

function titleKey(raw: string): string {
  return foldText(raw)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** عنوان قابل جست‌وجو در Open Library (بدون پرانتز/براکت و شماره‌های انتهایی) */
function titleQuery(raw: string): string {
  let t = raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  t = t.replace(/\s+\d+(\s+\d+)*$/, "").trim();
  if (t.length > 80)
    t = t
      .slice(0, 80)
      .replace(/\s+\S*$/, "")
      .trim();
  return t;
}

const titleStop = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "book",
  "vol",
  "volume",
  "part",
  "edition",
  "ed",
  "new",
  "complete",
  "guide",
  "introduction",
  "python",
]);

function authorsOverlap(
  itemAuthors: string | undefined,
  docAuthors?: string[],
) {
  if (!itemAuthors || !docAuthors?.length) return true;
  const itemTokens = new Set(
    titleKey(itemAuthors)
      .split(" ")
      .filter((token) => token.length >= 3 && !titleStop.has(token)),
  );
  if (!itemTokens.size) return true;
  const docTokens = titleKey(docAuthors.join(" ")).split(" ");
  return docTokens.some((token) => token.length >= 3 && itemTokens.has(token));
}

async function olFetch(query: string, limit: number): Promise<OlDoc[]> {
  const url = new URL("https://openlibrary.org/search.json");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", OL_FIELDS);
  url.searchParams.set("limit", String(limit));
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "libgen-fa/1.0" },
    signal: AbortSignal.timeout(OL_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Open Library status ${res.status}`);
  const json = (await res.json()) as OlResponse;
  return json.docs ?? [];
}

async function fetchIsbnBatch(
  isbns: string[],
): Promise<Map<string, PopularityData>> {
  const result = new Map<string, PopularityData>();
  if (!isbns.length) return result;
  const query = isbns.map((isbn) => `isbn:${isbn}`).join(" OR ");
  const docs = await olFetch(query, 20);
  const wanted = new Set(isbns);
  for (const doc of docs) {
    const data = toData(doc);
    if (!hasSignal(data)) continue;
    const matches = (doc.isbn ?? [])
      .map(normalizeIsbn)
      .filter((value): value is string => Boolean(value && wanted.has(value)));
    for (const isbn of matches) result.set(isbn, data);
  }
  return result;
}

async function fetchTitleBatch(
  titles: Array<{ key: string; query: string; authors?: string }>,
): Promise<Map<string, PopularityData>> {
  const result = new Map<string, PopularityData>();
  if (!titles.length) return result;
  const query = titles
    .map((entry) => `title:"${entry.query.replace(/"/g, " ")}"`)
    .join(" OR ");
  const docs = await olFetch(query, 24);
  const normalizedDocs = docs.map((doc) => ({
    doc,
    data: toData(doc),
    key: titleKey(doc.title ?? ""),
    authors: doc.author_name,
  }));
  for (const entry of titles) {
    let best: PopularityData | null = null;
    let bestScore = 0;
    for (const candidate of normalizedDocs) {
      if (candidate.key.length < 4 || entry.key.length < 4) continue;
      const titleMatches =
        candidate.key === entry.key ||
        candidate.key.startsWith(entry.key) ||
        entry.key.startsWith(candidate.key);
      if (!titleMatches) continue;
      if (!authorsOverlap(entry.authors, candidate.authors)) continue;
      if (!hasSignal(candidate.data)) continue;
      const score = scoreOf(candidate.data);
      if (score > bestScore) {
        bestScore = score;
        best = candidate.data;
      }
    }
    if (best) result.set(entry.key, best);
  }
  return result;
}

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

async function lookupPopularity(
  isbns: string[],
  titleEntries: Array<{ key: string; query: string; authors?: string }>,
): Promise<{
  byIsbn: Map<string, PopularityData>;
  byTitle: Map<string, PopularityData>;
}> {
  const now = Date.now();
  const memory = cache();
  const byIsbn = new Map<string, PopularityData>();
  const byTitle = new Map<string, PopularityData>();
  const missingIsbns: string[] = [];
  const missingTitles: typeof titleEntries = [];

  for (const isbn of isbns) {
    const hit = memory.get(`i:${isbn}`);
    if (hit && now - hit.at < TTL_MS) {
      if (hit.data) byIsbn.set(isbn, hit.data);
    } else missingIsbns.push(isbn);
  }
  for (const entry of titleEntries) {
    const hit = memory.get(`t:${entry.key}`);
    if (hit && now - hit.at < TTL_MS) {
      if (hit.data) byTitle.set(entry.key, hit.data);
    } else missingTitles.push(entry);
  }

  const isbnBatches = chunk(missingIsbns, 6);
  const titleBatches = chunk(missingTitles, 4);
  const [isbnResults, titleResults] = await Promise.all([
    Promise.allSettled(isbnBatches.map(fetchIsbnBatch)),
    Promise.allSettled(titleBatches.map(fetchTitleBatch)),
  ]);

  isbnResults.forEach((outcome, index) => {
    const batch = isbnBatches[index];
    if (outcome.status === "fulfilled") {
      for (const isbn of batch) {
        const data = outcome.value.get(isbn) ?? null;
        cacheSet(`i:${isbn}`, data);
        if (data) byIsbn.set(isbn, data);
      }
    }
  });

  titleResults.forEach((outcome, index) => {
    const batch = titleBatches[index];
    if (outcome.status === "fulfilled") {
      for (const entry of batch) {
        const data = outcome.value.get(entry.key) ?? null;
        cacheSet(`t:${entry.key}`, data);
        if (data) byTitle.set(entry.key, data);
      }
    }
  });

  return { byIsbn, byTitle };
}

/**
 * افزودن محبوبیت Open Library به آیتم‌های یک صفحه و مرتب‌سازی آن‌ها.
 * آیتم‌های بدون دادهٔ محبوبیت در انتها و به ترتیب اصلی می‌مانند.
 */
export async function applyPopularitySort(
  items: ResultItem[],
  ordermode: "asc" | "desc" = "desc",
): Promise<ResultItem[]> {
  const isbnsByItem = items.map(isbnsOf);
  const allIsbns = [...new Set(isbnsByItem.flat())];
  const titleMeta = items.map((item) => {
    const query = titleQuery(item.title);
    return { query, key: titleKey(query), authors: item.authors };
  });
  const titleEntries = [
    ...new Map(
      titleMeta
        .filter((entry) => entry.key.length >= 4)
        .map((entry) => [entry.key, entry]),
    ).values(),
  ];
  if (!allIsbns.length && !titleEntries.length) return items;

  let byIsbn = new Map<string, PopularityData>();
  let byTitle = new Map<string, PopularityData>();
  try {
    const result = await lookupPopularity(allIsbns, titleEntries);
    byIsbn = result.byIsbn;
    byTitle = result.byTitle;
  } catch {
    return items;
  }

  const indexed = items.map((item, index) => {
    let data: PopularityData | undefined;
    for (const isbn of isbnsByItem[index]) {
      data = byIsbn.get(isbn);
      if (data) break;
    }
    if (!data) data = byTitle.get(titleMeta[index].key);
    if (!data) return { item, index, score: null as number | null };
    return {
      item: {
        ...item,
        popularity: {
          score: scoreOf(data),
          wantToRead: data.wantToRead,
          alreadyRead: data.alreadyRead,
          ratingsCount: data.ratingsCount,
          ratingsAverage: data.ratingsAverage,
        },
      },
      index,
      score: scoreOf(data),
    };
  });

  const matched = indexed.filter(
    (entry): entry is typeof entry & { score: number } => entry.score !== null,
  );
  const unmatched = indexed.filter((entry) => entry.score === null);
  matched.sort((a, b) =>
    ordermode === "asc"
      ? a.score - b.score || a.index - b.index
      : b.score - a.score || a.index - b.index,
  );
  return [...matched, ...unmatched].map((entry) => entry.item);
}
