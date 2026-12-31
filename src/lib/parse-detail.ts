import "server-only";
import { load } from "cheerio";
import { clean, coverPath } from "./format";
import type { DownloadInfo, Mirror } from "./types";
import { baseUrl } from "./upstream";

/** صفحه ads.php: لینک GET، اطلاعات کتابشناختی، BibTeX و کاور */
export function parseAdsHtml(html: string, md5: string): DownloadInfo {
  const $ = load(html);
  const getHref = $("a[href^='get.php?md5=']").first().attr("href") ?? null;
  const bibtex =
    $("textarea#bibtext, textarea[name='bibtext']").first().text().trim() ||
    undefined;

  const meta: Record<string, string> = {};
  const cell = $("#main td, td")
    .filter(
      (_, el) => $(el).text().includes("Title:") && $(el).find("br").length > 1,
    )
    .first();
  const lines = (cell.html() ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map((line) => clean(line.replace(/&nbsp;/g, " ")))
    .filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^([A-Za-z()/ ]+):\s*(.*)$/);
    if (match) meta[match[1].trim().toLowerCase()] = match[2].trim();
  }

  const coverSrc = $("img[src*='/covers/']").first().attr("src") ?? "";
  const bucket = coverSrc.match(/\/covers\/(\d+)\//)?.[1];
  return {
    md5,
    getHref,
    downloadUrl: getHref ? `${baseUrl()}/${getHref}` : null,
    title: meta.title,
    series: meta.series,
    authors: meta["author(s)"],
    publisher: meta.publisher,
    year: meta.year,
    isbn: meta.isbn,
    bibtex,
    cover: coverPath(md5, bucket ? Number(bucket) : undefined, {
      title: meta.title,
      author: meta["author(s)"],
      isbn: meta.isbn,
    }),
  };
}

/** صفحه file.php: آینه‌ها و برچسب‌های اطلاعات فایل */
export function parseFilePageHtml(html: string): {
  mirrors: Mirror[];
  fields: Array<[string, string]>;
} {
  const $ = load(html);
  const mirrors = $("a")
    .filter((_, a) => $(a).find("span.badge").length > 0)
    .toArray()
    .map((a) => ({
      label: clean($(a).find("span.badge").first().text()),
      href: $(a).attr("href") ?? "",
    }))
    .filter((m) => m.href && !m.href.startsWith("/ads.php"));

  const fields: Array<[string, string]> = [];
  const text =
    $("body")
      .html()
      ?.replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|h4|strong)>/gi, "\n")
      .replace(/<[^>]+>/g, "") ?? "";
  for (const raw of text.split("\n")) {
    const line = clean(raw);
    const match = line.match(/^([A-Za-z0-9()/ ]{3,40}):\s*(.+)$/);
    if (match && !/^(http|https|magnet|ed2k)/i.test(match[2])) {
      fields.push([match[1].trim(), match[2].trim()]);
    }
  }
  return { mirrors, fields };
}
