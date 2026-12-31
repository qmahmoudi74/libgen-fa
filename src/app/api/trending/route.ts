import { NextResponse } from "next/server";
import { detectScript, extractKeywords, foldText } from "@/lib/ai";
import { normalizeLanguage } from "@/lib/format";
import { getLatestBooks } from "@/lib/rss";
import type { RssBook } from "@/lib/types";
import { safe } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TrendingKeyword {
  keyword: string;
  count: number;
  score: number;
}

interface TrendingPayload {
  updatedAt: string;
  source: "openlibrary" | "rss" | "mixed";
  sourceCount: number;
  keywords: TrendingKeyword[];
}

interface TrendingCache {
  data: TrendingPayload;
  at: number;
}

const holder = globalThis as typeof globalThis & {
  __libgenFaTrending?: TrendingCache;
};
const TTL_MS = 5 * 60 * 1000;

const USEFUL_LANGUAGES = ["english", "persian", "arabic"];

interface OlTrendingWork {
  title?: string;
  author_name?: string[];
}

function cleanTrendTitle(title: string): string {
  let t = title.replace(/\s+/g, " ").trim();
  // زیرعنوان‌های طولانی بعد از دونقطه حذف می‌شوند تا چیپ‌ها کوتاه بمانند
  const colon = t.indexOf(":");
  if (colon > 6) t = t.slice(0, colon).trim();
  t = t
    .replace(/\([^)]*\)/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length > 42) t = `${t.slice(0, 40).replace(/\s+\S*$/, "")}…`;
  return t;
}

function isUsefulTitle(title: string): boolean {
  if (title.length < 3 || title.length > 70) return false;
  if (/original english|translation|summary|study guide|unknown/i.test(title))
    return false;
  const script = detectScript(title);
  return script === "latin" || script === "arabic";
}

/**
 * کلیدواژه‌های داغ واقعی:
 * ۱) فهرست «ترندی روز» Open Library API (کتاب‌های پرطرفدار واقعی، بدون داده ساختگی)
 * ۲) اگر آن در دسترس نبود، استخراج آماری از عنوان‌های انگلیسی/فارسی فید RSS
 * هیچ فهرست دستی جایگزینی وجود ندارد؛ در صورت خطا آرایهٔ خالی برمی‌گردد.
 */
export async function GET() {
  const cached = holder.__libgenFaTrending;
  if (cached && Date.now() - cached.at < TTL_MS) {
    return NextResponse.json(cached.data, {
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  }

  let keywords: TrendingKeyword[] = [];
  let source: TrendingPayload["source"] = "openlibrary";
  let sourceCount = 0;

  const trending = await safe(
    fetch("https://openlibrary.org/trending/daily.json?limit=40", {
      headers: { Accept: "application/json", "User-Agent": "libgen-fa/1.0" },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    })
      .then(async (res) =>
        res.ok
          ? ((await res.json()) as { works?: OlTrendingWork[] })
          : { works: [] },
      )
      .catch(() => ({ works: [] as OlTrendingWork[] })),
    { works: [] as OlTrendingWork[] },
  );

  const words = new Map<string, TrendingKeyword>();
  for (const work of trending.works ?? []) {
    const raw = work.title?.trim();
    if (!raw || !isUsefulTitle(raw)) continue;
    sourceCount += 1;
    const keyword = cleanTrendTitle(raw);
    const folded = foldText(keyword);
    if (folded.length < 3 || words.has(folded)) continue;
    words.set(folded, {
      keyword,
      count: Math.max(1, Math.round(50 - words.size)),
      score: 100 - words.size,
    });
    if (words.size >= 12) break;
  }
  keywords = [...words.values()];

  if (keywords.length < 4) {
    // جایگزین: کلیدواژه‌های معنادار از سه صفحهٔ اول فید RSS (فقط زبان‌های مفید)
    const pages = await Promise.all(
      [1, 2, 3].map((page) => safe(getLatestBooks(page, 50), [] as RssBook[])),
    );
    const rssWords = new Map<string, { keyword: string; count: number }>();
    let rssTitles = 0;
    for (const book of pages.flat()) {
      if (!book.title || book.title === "بدون عنوان") continue;
      const lang = normalizeLanguage(book.language);
      if (lang && !USEFUL_LANGUAGES.some((allowed) => lang.includes(allowed)))
        continue;
      rssTitles += 1;
      const seen = new Set<string>();
      for (const word of extractKeywords(book.title, 8)) {
        const folded = foldText(word);
        if (folded.length < 4 || seen.has(folded)) continue;
        seen.add(folded);
        const current = rssWords.get(folded);
        if (current) current.count += 1;
        else rssWords.set(folded, { keyword: word, count: 1 });
      }
    }
    const rssList = [...rssWords.values()]
      .map((entry) => ({
        ...entry,
        score: entry.count * 10 + Math.min(foldText(entry.keyword).length, 14),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    if (rssList.length) {
      keywords = rssList;
      source = keywords.length ? "mixed" : "rss";
      sourceCount = rssTitles;
    }
  }

  const data: TrendingPayload = {
    updatedAt: new Date().toISOString(),
    source,
    sourceCount,
    keywords,
  };
  if (keywords.length || sourceCount > 0) {
    holder.__libgenFaTrending = { data, at: Date.now() };
  }
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
