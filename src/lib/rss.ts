import "server-only";
import { load } from "cheerio";
import { coverPath, formatBytes, validYear } from "./format";
import type { RssBook } from "./types";
import { upstreamText, upstreamUrl } from "./upstream";

function parseDescription(
  html: string,
): Record<string, string> & { coverSrc?: string } {
  const $ = load(html);
  const meta: Record<string, string> & { coverSrc?: string } = {};
  $("tr").each((_, tr) => {
    const tds = $(tr).find("td");
    if (tds.length >= 2) {
      const key = ($(tds[0]).text() ?? "").replace(/:$/, "").trim();
      const value = ($(tds[1]).text() ?? "").trim();
      if (key && value) meta[key.toLowerCase()] = value;
    }
  });
  meta.coverSrc = $("img").first().attr("src");
  return meta;
}

const PAGE_SIZE = 50;
const FRESH_MS = 60_000;
/** کش حافظه‌ای با امکان استفاده از دادهٔ کهنه وقتی فید بالادست در دسترس نیست */
const cache = new Map<number, { items: RssBook[]; at: number }>();

async function fetchFeedPage(page: number): Promise<RssBook[]> {
  // فید RSS گاهی بسیار کند است: تایم‌اوت کوتاه و حداکثر ۲ دامنه تا صفحه معطل نشود.
  const xml = await upstreamText(upstreamUrl("rss.php", { page }), {
    revalidate: 60,
    maxMirrors: 2,
    signal: AbortSignal.timeout(5000),
  });
  const $ = load(xml, { xmlMode: true });
  const items: RssBook[] = [];
  $("item").each((_, item) => {
    const $item = $(item);
    const description = $item.find("description").text();
    const meta = parseDescription(description);
    const md5 =
      $item.find("guid").text().trim() ||
      meta.coverSrc?.match(/([a-f0-9]{32})\.jpg/i)?.[1] ||
      "";
    const id =
      $item
        .find("link")
        .text()
        .match(/id=(\d+)/)?.[1] ?? "";
    const size = meta.size?.match(/^([\d]+)\s*\[([^\]]+)\]/);
    const rawSize = size?.[1];
    const humanSize = rawSize
      ? /^\d+$/.test(rawSize)
        ? formatBytes(Number(rawSize))
        : rawSize
      : undefined;
    const bucket = meta.coverSrc?.match(/\/covers\/(\d+)\//)?.[1];
    const title =
      $item.find("title").text().trim() || meta.title || "بدون عنوان";
    items.push({
      id,
      md5,
      title,
      authors: meta.author,
      series: meta.series,
      language: meta.language,
      publisher: meta.publisher,
      year: validYear(meta.year),
      isbn: meta.isbn,
      size: humanSize,
      extension: size?.[2],
      dateAdded: meta["date added"],
      cover: coverPath(md5, bucket ? Number(bucket) : undefined, {
        title,
        author: meta.author,
        isbn: meta.isbn,
      }),
    });
  });
  return items.slice(0, PAGE_SIZE);
}

export async function getLatestBooks(page = 1, limit = 24): Promise<RssBook[]> {
  const cached = cache.get(page);
  if (cached && Date.now() - cached.at < FRESH_MS) {
    return cached.items.slice(0, limit);
  }
  try {
    const items = await fetchFeedPage(page);
    if (items.length) cache.set(page, { items, at: Date.now() });
    return items.slice(0, limit);
  } catch (error) {
    if (cached) return cached.items.slice(0, limit);
    throw error;
  }
}
