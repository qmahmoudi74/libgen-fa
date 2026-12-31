import "server-only";
import {
  analyzeQuery,
  cosine,
  detectScript,
  extractKeywords,
  foldText,
  type QueryInsight,
  type TextScript,
  tokenize,
} from "./ai";
import { AI_MODEL_ID, semanticEmbed } from "./ai-server";
import { DEFAULT_COLUMNS, DEFAULT_OBJECTS, DEFAULT_TOPICS } from "./constants";
import { normalizeLanguage } from "./format";
import { getLatestBooks } from "./rss";
import { search } from "./search";
import type { ResultItem, RssBook, SearchResult } from "./types";
import { safe } from "./upstream";

/* ------------------------------------------------------------------ */
/* کش‌های حافظه‌ای (روی globalThis تا در توسعه با HMR از دست نروند)      */
/* ------------------------------------------------------------------ */

interface Caches {
  assist: Map<string, { data: AssistResponse; at: number }>;
  recommend: Map<string, { data: RecommendResponse; at: number }>;
}
const holder = globalThis as typeof globalThis & {
  __libgenFaAiCaches?: Caches;
};
function caches(): Caches {
  if (!holder.__libgenFaAiCaches) {
    holder.__libgenFaAiCaches = { assist: new Map(), recommend: new Map() };
  }
  return holder.__libgenFaAiCaches;
}
function putCache<T>(
  map: Map<string, { data: T; at: number }>,
  key: string,
  data: T,
) {
  if (map.size >= 120) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, { data, at: Date.now() });
}

const ASSIST_TTL_MS = 10 * 60 * 1000;
const RECOMMEND_TTL_MS = 3 * 60 * 1000;
const ASSIST_TIMEOUT_MS = 5000;

function rssToItem(book: RssBook): ResultItem {
  return {
    type: "f",
    id: book.id,
    title: book.title,
    authors: book.authors,
    series: book.series,
    publisher: book.publisher,
    year: book.year,
    language: book.language,
    size: book.size,
    extension: book.extension,
    md5: book.md5,
    cover: book.cover,
    mirrors: [],
    href: `/book/${book.id}`,
    fileId: book.id,
  };
}

async function searchQuiet(
  query: string,
  timeoutMs = ASSIST_TIMEOUT_MS,
): Promise<SearchResult | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    return await Promise.race([
      search({
        req: query,
        curtab: "f",
        page: 1,
        columns: [...DEFAULT_COLUMNS],
        objects: [...DEFAULT_OBJECTS],
        topics: [...DEFAULT_TOPICS],
      }).catch(() => null),
      timeout,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* دستیار جست‌وجو: پاک‌سازی عبارت + مفاهیم مرتبط از نتایج واقعی + مدل    */
/* ------------------------------------------------------------------ */

export interface AssistSuggestion {
  label: string;
  query: string;
  reason: "clean" | "related";
  score?: number;
}

export interface AssistResponse extends QueryInsight {
  suggestions: AssistSuggestion[];
  corpusCount: number;
  degraded: boolean;
  model: { id: string; source: "model" | "fallback"; dim: number };
  tookMs: number;
}

/** استخراج عبارت‌های نامزد (تک‌واژه و دوتایی) از مجموعه عنوان‌های واقعی */
function candidatePhrases(titles: string[], limit = 40): string[] {
  const unigramDisplay = new Map<string, string>();
  const unigramCount = new Map<string, number>();
  const bigramDisplay = new Map<string, string>();
  const bigramCount = new Map<string, number>();

  for (const title of titles) {
    const tokens = tokenize(title).slice(0, 14);
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const folded = foldText(token);
      if (folded.length < 3 || /^\d+$/.test(folded)) continue;
      const pretty = /^[a-z]/.test(token)
        ? token.charAt(0).toUpperCase() + token.slice(1)
        : token;
      if (!unigramDisplay.has(folded)) unigramDisplay.set(folded, pretty);
      unigramCount.set(folded, (unigramCount.get(folded) ?? 0) + 1);
      if (i + 1 < tokens.length) {
        const next = tokens[i + 1];
        const nextFolded = foldText(next);
        if (nextFolded.length < 3 || /^\d+$/.test(nextFolded)) continue;
        if (nextFolded === folded) continue;
        const key = `${folded} ${nextFolded}`;
        const prettyBigram = `${pretty} ${/^[a-z]/.test(next) ? next : next}`;
        if (!bigramDisplay.has(key)) bigramDisplay.set(key, prettyBigram);
        bigramCount.set(key, (bigramCount.get(key) ?? 0) + 1);
      }
    }
  }

  const scored: Array<{ key: string; display: string; score: number }> = [];
  for (const [key, count] of unigramCount) {
    const wordCount = key.split(" ").length;
    scored.push({
      key,
      display: unigramDisplay.get(key) ?? key,
      score:
        count * (1 + Math.min(key.length, 14) / 20) + (wordCount > 1 ? 1 : 0),
    });
  }
  for (const [key, count] of bigramCount) {
    scored.push({
      key,
      display: bigramDisplay.get(key) ?? key,
      score: count * 2.2 + Math.min(key.length, 26) / 12,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .filter((item, index, list) => {
      // حذف عبارت‌های تکراری/زیرمجموعهٔ دقیقِ موارد بالاتر
      return (
        list.findIndex((other) => other.key === item.key) === index &&
        item.display.length >= 3 &&
        item.display.length <= 48
      );
    })
    .slice(0, limit)
    .map((item) => item.display);
}

/** دستیار جست‌وجو: تحلیل سریع + بازیابی نتایج واقعی + رتبه‌بندی معنایی مفاهیم مرتبط */
export async function assistQuery(rawQuery: string): Promise<AssistResponse> {
  const started = Date.now();
  const insight = analyzeQuery(rawQuery);
  const cacheKey = foldText(insight.cleaned).slice(0, 160);
  const cache = caches().assist;
  const cached = cacheKey ? cache.get(cacheKey) : undefined;

  const baseModel = {
    id: AI_MODEL_ID,
    source: "model" as "model" | "fallback",
    dim: 384,
  };

  if (!insight.cleaned || insight.cleaned.length < 2) {
    return {
      ...insight,
      suggestions: [],
      corpusCount: 0,
      degraded: false,
      model: baseModel,
      tookMs: Date.now() - started,
    };
  }

  if (cached && Date.now() - cached.at < ASSIST_TTL_MS) {
    return { ...cached.data, tookMs: Date.now() - started };
  }

  const cleanSuggestion = (): AssistSuggestion[] =>
    foldText(insight.cleaned) !== foldText(insight.original)
      ? [
          {
            label: insight.cleaned,
            query: insight.cleaned,
            reason: "clean",
          },
        ]
      : [];

  const result = await searchQuiet(insight.cleaned, ASSIST_TIMEOUT_MS);
  const items = result?.items ?? [];
  const titles = items.map((item) => item.title).filter(Boolean);
  // فقط از نتایج واقعی همین جست‌وجو استفاده می‌شود؛ افزودن عنوان‌های نامرتبط فید
  // باعث پیشنهاد مفاهیم بی‌ربط (مثلاً روسی/ترکی) می‌شد.
  // با نتایج بسیار کم (مثلاً ۱-۲ کتاب) استخراج مفهوم مرتبط کیفیت ندارد؛ فقط پاک‌سازی می‌ماند
  const phrases = items.length >= 5 ? candidatePhrases(titles, 38) : [];

  const suggestions: AssistSuggestion[] = cleanSuggestion();
  let source: "model" | "fallback" = "model";
  let dim = 384;

  if (phrases.length) {
    const embedded = await semanticEmbed([insight.cleaned, ...phrases]);
    source = embedded.source;
    dim = embedded.dim;
    const seed = embedded.vectors[0];
    const cleanedFolded = foldText(insight.cleaned);
    const queryTokens = new Set(
      tokenize(insight.cleaned).map((token) => foldText(token)),
    );
    const minScore = embedded.source === "model" ? 0.38 : 0.3;
    const scored = phrases
      .map((phrase, index) => ({
        phrase,
        score: cosine(seed, embedded.vectors[index + 1]),
      }))
      .filter(({ phrase, score }) => {
        const folded = foldText(phrase);
        if (folded === cleanedFolded || folded.length < 3) return false;
        if (score < minScore) return false;
        // پیشنهادهایی که فقط تکرار واژه‌های خود جست‌وجو هستند حذف می‌شوند
        const tokens = folded.split(/\s+/);
        if (tokens.some((token) => queryTokens.has(token))) return false;
        if (folded.includes(cleanedFolded) || cleanedFolded.includes(folded))
          return false;
        return true;
      })
      .sort((a, b) => b.score - a.score);

    const used = new Set<string>([cleanedFolded]);
    const usedTokenSets = new Set<string>();
    for (const { phrase, score } of scored) {
      const folded = foldText(phrase);
      const tokenSignature = [...new Set(folded.split(/\s+/))].sort().join(" ");
      if (used.has(folded) || usedTokenSets.has(tokenSignature)) continue;
      used.add(folded);
      usedTokenSets.add(tokenSignature);
      suggestions.push({
        label: phrase,
        query: phrase,
        reason: "related",
        score: Number(score.toFixed(3)),
      });
      if (suggestions.length >= 6) break;
    }
  }

  const data: AssistResponse = {
    ...insight,
    keywords:
      insight.keywords.length > 0 ? insight.keywords : [insight.cleaned],
    suggestions,
    corpusCount: items.length,
    degraded: items.length === 0,
    model: { id: AI_MODEL_ID, source, dim },
    tookMs: Date.now() - started,
  };
  putCache(cache, cacheKey, data);
  return data;
}

/* ------------------------------------------------------------------ */
/* پیشنهاد کتاب: مدل چندزبانه + فیلتر خط/زبان + کاندید از API واقعی     */
/* ------------------------------------------------------------------ */

export interface RecommendBody {
  seedText?: string;
  queries?: string[];
  language?: string;
  excludeIds?: string[];
  limit?: number;
  mode?: "personal" | "similar";
}

export interface RecommendItem {
  item: ResultItem;
  similarity: number;
  percent: number;
  /** عبارتی از ورودی کاربر که این کتاب به آن نزدیک‌تر است */
  matchedQuery?: string;
}

export interface RecommendResponse {
  model: {
    id: string;
    source: "model" | "fallback";
    dim: number;
    loadMs: number | null;
  };
  tookMs: number;
  embedMs: number;
  candidateCount: number;
  filteredCount: number;
  filteredByLanguage: boolean;
  queriesUsed: string[];
  items: RecommendItem[];
}

const MAX_LIMIT = 24;
const MAX_QUERIES = 3;
const SIMILARITY_THRESHOLD = 0.3;
const MAX_CANDIDATES = 110;

function scriptOfLanguage(lang?: string): TextScript | null {
  const norm = normalizeLanguage(lang);
  if (!norm) return null;
  if (["persian", "arabic", "urdu", "pashto", "kurdish"].includes(norm))
    return "arabic";
  if (["chinese", "japanese", "korean"].includes(norm)) return "cjk";
  if (
    ["russian", "ukrainian", "bulgarian", "belarusian", "kazakh"].includes(norm)
  )
    return "cyrillic";
  if (norm === "hebrew") return "other";
  return "latin";
}

function titleScript(item: ResultItem): TextScript {
  return detectScript(`${item.title} ${item.authors ?? ""}`);
}

const UNKNOWN_LANGUAGES = new Set([
  "unknown",
  "other",
  "none",
  "not specified",
]);

/**
 * سیاست خط/زبان بر اساس متن ورودی کاربر:
 * - ورودی فارسی/عربی → کتاب‌های فارسی/عربی + انگلیسی (کاتالوگ اصلی لایبجن)
 * - ورودی لاتین (مثلاً انگلیسی) → فقط انگلیسی + زبان ترجیحی کاربر اگر همان خط باشد
 * - ورودی چینی/ژاپنی/کره‌ای → همان خط‌ها + انگلیسی
 * - ورودی سیریلیک → روسی/اوکراینی + انگلیسی
 * بنابراین کتاب‌های چینی/ترکی/اسپانیاییِ بی‌ربط وقتی کاربر فارسی یا انگلیسی می‌نویسد
 * هرگز وارد فهرست پیشنهادها نمی‌شوند.
 */
function languagePolicyFor(text: string, preferredLanguage?: string) {
  const seedScript = detectScript(text);
  const allowedScripts = new Set<TextScript>(["latin"]);
  const allowedLanguages = new Set<string>(["english"]);

  if (
    seedScript === "arabic" ||
    seedScript === "none" ||
    seedScript === "other"
  ) {
    allowedScripts.add("arabic");
    allowedLanguages.add("persian");
    allowedLanguages.add("arabic");
  }
  if (seedScript === "cjk") {
    allowedScripts.add("cjk");
    for (const lang of ["chinese", "japanese", "korean"])
      allowedLanguages.add(lang);
  }
  if (seedScript === "cyrillic") {
    allowedScripts.add("cyrillic");
    for (const lang of ["russian", "ukrainian"]) allowedLanguages.add(lang);
  }
  if (preferredLanguage) {
    const script = scriptOfLanguage(preferredLanguage);
    if (script && allowedScripts.has(script)) {
      allowedLanguages.add(preferredLanguage);
    }
  }
  return { allowedScripts, allowedLanguages, seedScript };
}

/** عنوان‌های شبیه شمارهٔ مجله/بولتن/شناسه که برای پیشنهاد کتاب ارزشی ندارند */
function isNoiseTitle(rawTitle: string): boolean {
  const title = rawTitle.trim();
  if (title.length < 4) return true;
  if (/^#\d+/.test(title)) return true;
  if (/\b(vol\.?|iss\.?|issue|no\.?)\s*\d+/i.test(title)) return true;
  if (
    /^\d{4}[-/ ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(title)
  )
    return true;
  if (/^\d+(-\d+)?$/.test(title)) return true;
  return false;
}

async function buildPool(queries: string[]): Promise<ResultItem[]> {
  const pool = new Map<string, ResultItem>();

  const push = (item: ResultItem) => {
    const key = item.fileId ?? item.id;
    if (!key || !item.title || isNoiseTitle(item.title)) return;
    if (!pool.has(key)) pool.set(key, item);
  };

  if (queries.length) {
    const results = await Promise.all(
      queries.map((query) => searchQuiet(query, 7000)),
    );
    for (const result of results) {
      for (const item of result?.items ?? []) push(item);
    }
  }

  // اگر نتایج جست‌وجو کم بود، از فید تازه‌ها هم کاندید اضافه کن (با همان فیلترهای سخت‌گیرانه)
  if (pool.size < 16) {
    const latest = await safe(getLatestBooks(1, 50), [] as RssBook[]);
    for (const book of latest) push(rssToItem(book));
  }

  return [...pool.values()].slice(0, MAX_CANDIDATES);
}

export async function recommendBooks(
  body: RecommendBody,
): Promise<RecommendResponse> {
  const started = Date.now();
  const seedText = (body.seedText ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 800);
  const queries = (Array.isArray(body.queries) ? body.queries : [])
    .map((q) => String(q).replace(/\s+/g, " ").trim().slice(0, 120))
    .filter((q) => q.length >= 2)
    .filter(
      (q, index, list) =>
        list.findIndex((x) => foldText(x) === foldText(q)) === index,
    )
    .slice(0, MAX_QUERIES);
  const excludeIds = new Set(
    (Array.isArray(body.excludeIds) ? body.excludeIds : [])
      .map(String)
      .filter((id) => /^\d+$/.test(id))
      .slice(0, 40),
  );
  const limit = Math.min(MAX_LIMIT, Math.max(1, Number(body.limit) || 12));
  const mode = body.mode === "similar" ? "similar" : "personal";
  const preferredLanguage = normalizeLanguage(body.language);

  const fallbackQueries =
    queries.length > 0 ? queries : extractKeywords(seedText, 3).slice(0, 2);
  const queriesUsed = fallbackQueries.length
    ? fallbackQueries
    : [seedText.slice(0, 80)];
  const fullSeed = [seedText, ...queries]
    .filter(Boolean)
    .join(" | ")
    .slice(0, 1000);

  const cacheKey = JSON.stringify([
    fullSeed,
    excludeIds.size ? [...excludeIds].sort() : [],
    limit,
    mode,
    preferredLanguage ?? "",
  ]);
  const cache = caches().recommend;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < RECOMMEND_TTL_MS) {
    return { ...cached.data, tookMs: Date.now() - started };
  }

  if (fullSeed.length < 2) {
    return {
      model: { id: AI_MODEL_ID, source: "model", dim: 384, loadMs: null },
      tookMs: Date.now() - started,
      embedMs: 0,
      candidateCount: 0,
      filteredCount: 0,
      filteredByLanguage: false,
      queriesUsed,
      items: [],
    };
  }

  const pool = (await buildPool(queriesUsed)).filter(
    (item) => !excludeIds.has(item.fileId ?? item.id),
  );
  const policy = languagePolicyFor(fullSeed, preferredLanguage);

  let filteredCount = 0;
  const candidates: ResultItem[] = [];
  const languageFiltered: ResultItem[] = [];
  for (const item of pool) {
    const lang = normalizeLanguage(item.language);
    const knownLanguage = Boolean(lang && !UNKNOWN_LANGUAGES.has(lang));
    const langScript = knownLanguage ? scriptOfLanguage(lang) : null;
    const tScript = titleScript(item);
    const langOk =
      !knownLanguage ||
      (policy.allowedLanguages.has(lang as string) &&
        (!langScript || policy.allowedScripts.has(langScript)));
    const titleOk =
      tScript === "none" ||
      policy.allowedScripts.has(tScript) ||
      (tScript === "other" && policy.allowedScripts.has("arabic"));
    if (!langOk || !titleOk) {
      filteredCount += 1;
      continue;
    }
    if (preferredLanguage && lang === preferredLanguage && knownLanguage) {
      languageFiltered.push(item);
    } else {
      candidates.push(item);
    }
  }

  // اگر به‌اندازهٔ کافی کتاب هم‌زبان داریم، اولویت را به آن‌ها بده (مثلاً کاربر فارسی‌زبان)
  const preferredEnough =
    preferredLanguage &&
    preferredLanguage !== "english" &&
    languageFiltered.length >= Math.min(limit, 4);
  const finalCandidates = (
    preferredEnough ? languageFiltered : [...languageFiltered, ...candidates]
  ).slice(0, MAX_CANDIDATES);

  if (!finalCandidates.length) {
    const empty: RecommendResponse = {
      model: { id: AI_MODEL_ID, source: "model", dim: 384, loadMs: null },
      tookMs: Date.now() - started,
      embedMs: 0,
      candidateCount: 0,
      filteredCount,
      filteredByLanguage: true,
      queriesUsed,
      items: [],
    };
    putCache(cache, cacheKey, empty);
    return empty;
  }

  const candidateTexts = finalCandidates.map((item) =>
    [item.title, item.authors, item.series, item.publisher]
      .filter(Boolean)
      .join(" "),
  );
  const { vectors, source, dim, embedMs, modelLoadMs } = await semanticEmbed([
    fullSeed,
    ...candidateTexts,
  ]);
  const seedVector = vectors[0];
  // بردار هر عبارت ورودی برای اینکه «دلیل» هر پیشنهاد به نزدیک‌ترین علاقه اشاره کند
  const queryVectors =
    queriesUsed.length > 1
      ? (await semanticEmbed(queriesUsed)).vectors
      : [seedVector];

  const scoredRaw: RecommendItem[] = finalCandidates
    .map((item, index): RecommendItem => {
      const candidateVector = vectors[index + 1];
      const raw = cosine(seedVector, candidateVector);
      const languageBoost =
        preferredLanguage &&
        normalizeLanguage(item.language) === preferredLanguage
          ? 0.02
          : 0;
      const similarity = Math.max(0, raw) + languageBoost;
      let matchedQuery = queriesUsed[0];
      let bestQueryScore = Number.NEGATIVE_INFINITY;
      queryVectors.forEach((queryVector, queryIndex) => {
        const score = cosine(queryVector, candidateVector);
        if (score > bestQueryScore) {
          bestQueryScore = score;
          matchedQuery = queriesUsed[queryIndex] ?? matchedQuery;
        }
      });
      return {
        item,
        similarity: Number(similarity.toFixed(3)),
        percent: Math.max(
          1,
          Math.min(99, Math.round(Math.min(1, similarity) * 100)),
        ),
        matchedQuery,
      };
    })
    .filter((entry) => entry.similarity >= SIMILARITY_THRESHOLD)
    .sort((a, b) => b.similarity - a.similarity);

  // حذف نسخه‌های تقریباً تکراری (عنوان یکسان) تا فهرست پیشنهادها تمیز بماند
  const seenTitles = new Set<string>();
  const scored: RecommendItem[] = [];
  for (const entry of scoredRaw) {
    const titleKey = foldText(
      entry.item.title.replace(/\s+\d+(\s+\d+)*$/, ""),
    ).slice(0, 55);
    if (seenTitles.has(titleKey)) continue;
    seenTitles.add(titleKey);
    scored.push(entry);
    if (scored.length >= limit) break;
  }

  const data: RecommendResponse = {
    model: { id: AI_MODEL_ID, source, dim, loadMs: modelLoadMs },
    tookMs: Date.now() - started,
    embedMs,
    candidateCount: finalCandidates.length,
    filteredCount,
    filteredByLanguage: true,
    queriesUsed,
    items: scored,
  };
  putCache(cache, cacheKey, data);
  return data;
}

/** خلاصهٔ سبک از یک کتاب برای تحلیل صفحهٔ جزئیات (کلیدواژه + متن معنایی) */
export function bookKeywords(
  title: string,
  extra?: string,
  limit = 8,
): string[] {
  return extractKeywords(`${title} ${extra ?? ""}`, limit);
}

/** صادرات برای تست‌های داخلی/مسیرهای دیگر */
export { candidatePhrases, rssToItem, searchQuiet };
