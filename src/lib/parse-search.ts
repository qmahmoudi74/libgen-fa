import "server-only";
import { load } from "cheerio";
import {
  type ColumnKey,
  DEFAULT_COLUMNS,
  DEFAULT_OBJECTS,
  DEFAULT_TOPICS,
  isColumn,
  isExtFilter,
  isFsizeFilter,
  isLangFilter,
  isObject,
  isTopic,
  MAX_RESULTS,
  type ObjectKey,
  type OrderMode,
  PER_PAGE,
  YEAR_FILTER_MIN,
} from "./constants";
import { clean, coverPath, validYear } from "./format";
import type { Mirror, ResultItem, SearchOptions, SearchResult } from "./types";

type CheerioApi = ReturnType<typeof load>;

function linkId(href: string | undefined, file: string): string | undefined {
  if (!href) return undefined;
  const match = href.match(new RegExp(`${file}\\.php\\?id=(\\d+)`, "i"));
  return match?.[1];
}

function md5From(href: string | undefined): string | undefined {
  return href?.match(/ads\.php\?md5=([a-f0-9]{32})/i)?.[1];
}

function collectMirrors($: CheerioApi, el: unknown): Mirror[] {
  return $(el as never)
    .find("a")
    .toArray()
    .map((a) => ({
      label: clean($(a).text()) || ($(a).attr("title") ?? "آینه"),
      href: $(a).attr("href") ?? "",
    }))
    .filter((m) => m.href && !m.href.startsWith("/ads.php"));
}

function firstCellMeta($: CheerioApi, el: unknown) {
  const $cell = $(el as never);
  const mainLink = $cell.find('a[href*="edition.php?id="]').first();
  const tooltip =
    mainLink.attr("title") ??
    $cell.find('a[data-toggle="tooltip"]').first().attr("title") ??
    "";
  const tooltipId = tooltip.match(/ID:\s*(\d+)/)?.[1];
  const badges = $cell
    .find(".badge")
    .toArray()
    .map((b) => clean($(b).text()));
  const secondary = badges.find((b) => /^[lcmaf rs]\s*\d+/i.test(b));
  const libgenId = secondary?.match(/(\d{3,})/)?.[1];
  return {
    title: clean(mainLink.text()),
    series: clean($cell.find("b").first().text()) || undefined,
    isbn: clean($cell.find('font[color="green"]').first().text()) || undefined,
    editionId: linkId(mainLink.attr("href"), "edition"),
    tooltipId,
    badges,
    topic: secondary?.split(/\s+/)[0] || undefined,
    libgenId,
    kind: badges.find((b) => b.length <= 4 && /^[a-z]+$/i.test(b)) || undefined,
  };
}

function parseRow(
  $: CheerioApi,
  row: unknown,
  tab: ObjectKey,
): ResultItem | null {
  const $row = $(row as never);
  // سلول‌های وضعیت ابتدای ردیف (مثل ستون رنگی خالی در تب نسخه‌ها) حذف می‌شوند
  // اما سلول‌های خالیِ میانی (مثل ناشر یا زبان خالی) باید سر جای خود بمانند تا ستون‌ها جابه‌جا نشوند.
  const cells = $row.find("td").toArray();
  while (
    cells.length > 0 &&
    clean($(cells[0]).text()) === "" &&
    $(cells[0]).find("a, img").length === 0
  ) {
    cells.shift();
  }
  const text = (i: number) => (cells[i] ? clean($(cells[i]).text()) : "");
  const cell = (i: number) => cells[i];

  if (tab === "f" || tab === "e") {
    const meta = firstCellMeta($, cell(0));
    const sizeCell = tab === "f" ? cell(6) : undefined;
    const sizeLink = sizeCell
      ? $(sizeCell).find('a[href*="file.php?id="]').first()
      : undefined;
    const fileId = sizeLink?.length
      ? linkId(sizeLink.attr("href"), "file")
      : meta.tooltipId;
    const mirrorCell = tab === "f" ? cell(8) : undefined;
    const md5 = mirrorCell
      ? $(mirrorCell)
          .find("a")
          .toArray()
          .map((a) => md5From($(a).attr("href")))
          .find(Boolean)
      : undefined;
    const mirrors = mirrorCell ? collectMirrors($, mirrorCell) : [];
    const editionId = meta.editionId;
    const id =
      (tab === "f" ? fileId : editionId) ??
      fileId ??
      editionId ??
      meta.tooltipId ??
      "";
    if (!id) return null;
    return {
      type: tab,
      id,
      title: meta.title || "بدون عنوان",
      series: meta.series,
      isbn: meta.isbn,
      authors: tab === "f" ? text(1) || undefined : text(1) || undefined,
      publisher: text(2) || undefined,
      year: validYear(text(3)),
      language: (tab === "f" ? text(4) : text(5)) || undefined,
      pages: (tab === "f" ? text(5) : text(4)) || undefined,
      size: sizeLink?.length ? clean(sizeLink.text()) : undefined,
      extension: tab === "f" ? text(7) || undefined : undefined,
      fileId,
      editionId,
      md5,
      topic: meta.topic,
      kind: meta.kind,
      mirrors,
      href:
        tab === "f" && fileId
          ? `/book/${fileId}`
          : `/edition/${editionId ?? id}`,
      cover: md5
        ? coverPath(md5, meta.libgenId, {
            title: meta.title,
            author: text(1) || undefined,
            isbn: meta.isbn,
          })
        : undefined,
    };
  }

  // اشیای دیگر: author / series / publisher / work
  const first = cell(0);
  if (!first) return null;
  const anchors = $(first).find("a").toArray();
  const mainAnchor = anchors.find((a) =>
    /\b(author|series|publisher|work)\.php\?id=\d+/i.test(
      $(a).attr("href") ?? "",
    ),
  );
  const href = $(mainAnchor ?? anchors[0]).attr("href") ?? "";
  const type: ObjectKey =
    (["a", "s", "p", "w"] as const).find((t) =>
      new RegExp(
        `${t === "a" ? "author" : t === "s" ? "series" : t === "p" ? "publisher" : "work"}\\.php`,
        "i",
      ).test(href),
    ) ?? tab;
  const file =
    type === "a"
      ? "author"
      : type === "s"
        ? "series"
        : type === "p"
          ? "publisher"
          : "work";
  const id = linkId(href, file) ?? "";
  if (!id) return null;
  const title = clean($(mainAnchor ?? anchors[0]).text()) || text(0);

  const base: ResultItem = {
    type,
    id,
    title,
    mirrors: [],
    href: `/entity/${type}/${id}`,
  };

  if (type === "a") return { ...base, subtitle: text(1) || undefined };
  if (type === "s") {
    return {
      ...base,
      subtitle: text(1) || undefined,
      publisher: text(2) || undefined,
      language: text(3) || undefined,
      kind: clean($(first).find(".badge").first().text()) || undefined,
    };
  }
  if (type === "p") return base;
  return {
    ...base,
    authors: text(1) || undefined,
    series: text(2) || undefined,
    year: validYear(text(3)),
    language: text(4) || undefined,
    kind: clean($(first).find(".badge").first().text()) || undefined,
  };
}

export function parseSearchHtml(
  html: string,
  options: SearchOptions,
): SearchResult {
  const $ = load(html);
  const counts: Partial<Record<ObjectKey, number>> = {};
  $("ul.nav-tabs li a.nav-link").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    const tab = href.match(/curtab=([fespaw])/)?.[1] as ObjectKey | undefined;
    if (!tab || !href.includes("index.php")) return;
    const badge = clean($(a).find(".badge").first().text()).replace(
      /[^\d]/g,
      "",
    );
    if (badge) counts[tab] = Number(badge);
  });

  const jsonAnchor = $("a")
    .filter((_, a) => clean($(a).text()).toUpperCase() === "JSON")
    .first();
  const jsonHref = jsonAnchor.attr("href") ?? null;
  const jsonIds =
    jsonHref
      ?.match(/ids=([^&"]+)/)?.[1]
      ?.split(",")
      .filter(Boolean) ?? [];

  const paginator = html.match(
    /new Paginator\("[^"]+",\s*(\d+),\s*(\d+),\s*(\d+),\s*"([^"]*)"\s*\)/,
  );
  const pages = paginator ? Number(paginator[1]) : 1;
  const perPage = paginator ? Number(paginator[2]) : PER_PAGE;

  const items = $("#tablelibgen")
    .first()
    .find("tbody tr")
    .toArray()
    .map((row) => parseRow($, row, options.curtab))
    .filter((item): item is ResultItem => item !== null);

  const total = counts[options.curtab] ?? items.length;
  return {
    query: options.req,
    tab: options.curtab,
    page: options.page,
    perPage,
    total,
    maxResults: Math.min(total, MAX_RESULTS),
    pages,
    counts,
    items,
    jsonIds,
    jsonHref,
    fetchedAt: new Date().toISOString(),
  };
}

/** خواندن پارامتر‌های جست‌وجو از URLSearchParams (هم فرم و هم API) */
export function parseSearchOptions(params: URLSearchParams): SearchOptions {
  const list = <T extends string>(
    key: string,
    guard: (v: unknown) => v is T,
    fallback: T[],
  ): T[] => {
    const values = [
      ...params.getAll(key),
      ...params.getAll(`${key}[]`),
    ].flatMap((v) => v.split(","));
    const valid = values.filter(guard);
    return valid.length ? [...new Set(valid)] : fallback;
  };
  const page = Math.min(80, Math.max(1, Number(params.get("page")) || 1));
  const ordermode = params.get("ordermode");
  const curtab: ObjectKey = isObject(params.get("curtab"))
    ? (params.get("curtab") as ObjectKey)
    : "f";
  const rawLang = (params.get("lang") ?? "").trim().toLowerCase();
  const rawExt = (params.get("ext") ?? "").trim().toLowerCase();
  const rawYear = (params.get("year") ?? "").trim();
  const rawFsize = (params.get("fsize") ?? "").trim();
  const rawAuthor = clean(params.get("author") ?? "")
    .replace(/["“”]/g, "")
    .slice(0, 60);
  const rawPublisher = clean(params.get("publisher") ?? "")
    .replace(/["“”]/g, "")
    .slice(0, 60);
  const maxYear = new Date().getFullYear() + 1;
  const yearValid =
    /^\d{4}$/.test(rawYear) &&
    Number(rawYear) >= YEAR_FILTER_MIN &&
    Number(rawYear) <= maxYear;
  return {
    req: clean(params.get("req") ?? params.get("q") ?? ""),
    curtab,
    page,
    columns: list<ColumnKey>("columns", isColumn, DEFAULT_COLUMNS),
    objects: list("objects", isObject, DEFAULT_OBJECTS),
    topics: list("topics", isTopic, DEFAULT_TOPICS),
    order: params.get("order") || undefined,
    ordermode:
      ordermode === "asc" || ordermode === "desc"
        ? (ordermode as OrderMode)
        : undefined,
    // نمایش کاور به‌صورت پیش‌فرض روشن است؛ فقط با covers=off خاموش می‌شود
    covers: !["off", "false", "0", "no"].includes(
      (params.get("covers") ?? "").toLowerCase(),
    ),
    showch: params.get("showch") === "on" || params.get("showch") === "true",
    gmode: params.get("gmode") === "on" || params.get("gmode") === "true",
    filesuns: (["all", "sort", "unsort"] as const).includes(
      params.get("filesuns") as "all",
    )
      ? (params.get("filesuns") as "all" | "sort" | "unsort")
      : undefined,
    lang: rawLang && isLangFilter(rawLang) ? rawLang : undefined,
    // فیلتر نوع فایل فقط برای تب فایل‌ها معنا دارد
    ext: curtab === "f" && rawExt && isExtFilter(rawExt) ? rawExt : undefined,
    year: yearValid ? rawYear : undefined,
    fsize: rawFsize && isFsizeFilter(rawFsize) ? rawFsize : undefined,
    author: rawAuthor.length >= 2 ? rawAuthor : undefined,
    publisher: rawPublisher.length >= 2 ? rawPublisher : undefined,
  };
}

/** ساخت پارامتر‌های GET بالادستی از گزینه‌های جست‌وجو */
export function toUpstreamParams(
  o: SearchOptions,
): Record<string, string | number | boolean | readonly string[] | undefined> {
  return {
    req: o.req,
    curtab: o.curtab,
    page: o.page > 1 ? o.page : undefined,
    "columns[]": o.columns,
    "objects[]": o.objects,
    "topics[]": o.topics,
    order: o.order,
    ordermode: o.ordermode,
    // نمایش/عدم نمایش کاور یک تنظیم رابط کاربری است و به بالادست فرستاده نمی‌شود
    showch: o.showch,
    gmode: o.gmode,
    filesuns: o.filesuns,
  };
}
