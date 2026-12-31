import "server-only";
import { coverPath } from "./format";
import { fetchJsonApi } from "./json-api";
import { parseSearchHtml, toUpstreamParams } from "./parse-search";
import { applyPopularitySort } from "./popularity";
import type { SearchOptions, SearchResult } from "./types";
import { safe, UpstreamError, upstreamText, upstreamUrl } from "./upstream";

/**
 * تکمیل نتایج تب «نسخه‌ها» با API رسمی JSON:
 * نسخه → فایل‌ها (md5) → فیلد libgen_id برای ساخت آدرس کاور.
 */
async function enrichEditionCovers(result: SearchResult) {
  const ids = result.items.map((i) => i.id).filter(Boolean);
  if (!ids.length) return;
  const editions = await safe(
    fetchJsonApi({ object: "e", ids: ids.join(","), fields: "e_id" }),
    {},
  );
  const fileByEdition = new Map<string, { f_id: string; md5: string }>();
  for (const [editionId, record] of Object.entries(editions)) {
    const files = (record.files ?? {}) as Record<
      string,
      { f_id?: string; md5?: string }
    >;
    const first = Object.values(files)[0];
    if (first?.f_id && first?.md5)
      fileByEdition.set(editionId, { f_id: first.f_id, md5: first.md5 });
  }
  if (!fileByEdition.size) return;
  const fileIds = [...new Set([...fileByEdition.values()].map((f) => f.f_id))];
  const files = (await safe(
    fetchJsonApi({
      object: "f",
      ids: fileIds.join(","),
      fields: "md5,libgen_id,f_id",
    }),
    {},
  )) as Record<string, { libgen_id?: string; md5?: string }>;

  for (const item of result.items) {
    const link = fileByEdition.get(item.id);
    if (!link) continue;
    const record = files[link.f_id];
    item.fileId = link.f_id;
    item.md5 = link.md5;
    item.cover = coverPath(link.md5, record?.libgen_id, {
      title: item.title,
      author: item.authors,
      isbn: item.isbn,
    });
    item.href = `/book/${link.f_id}`;
  }
}

export async function search(options: SearchOptions): Promise<SearchResult> {
  const req = options.req.trim();
  if (!req) throw new UpstreamError("عبارت جست‌وجو نمی‌تواند خالی باشد", 400);
  if (req.length > 300)
    throw new UpstreamError("عبارت جست‌وجو بیش از حد طولانی است", 400);

  // فیلترهای زبان/فرمت/سال/حجم/نویسنده/ناشر با همان قواعد حالت گوگل
  // (Google mode) خود لایبجن به عبارت جست‌وجو اضافه می‌شوند تا شمارش کل و
  // صفحه‌بندی بالادست دقیق بماند.
  const qualifiers: string[] = [];
  if (options.lang && !/\blang:/i.test(req))
    qualifiers.push(`lang:${options.lang}`);
  if (options.curtab === "f" && options.ext && !/\bext:/i.test(req))
    qualifiers.push(`ext:${options.ext}`);
  if (options.year && !/\byear:/i.test(req))
    qualifiers.push(`year:${options.year}`);
  if (options.curtab === "f" && options.fsize && !/\bfsize[<>=]/i.test(req))
    qualifiers.push(`fsize${options.fsize}`);
  if (options.author && !/\bauthor:/i.test(req))
    qualifiers.push(`author:"${options.author}"`);
  if (options.publisher && !/\bpublisher:/i.test(req))
    qualifiers.push(`publisher:"${options.publisher}"`);
  const upstreamReq = qualifiers.length
    ? `${req} ${qualifiers.join(" ")}`
    : req;
  const gmode = Boolean(options.gmode) || qualifiers.length > 0;

  // «محبوب‌ترین» پارامتر لایبجن نیست؛ نتایج بر اساس همان جست‌وجوی پیش‌فرض گرفته
  // و سپس با دادهٔ واقعی Open Library API مرتب می‌شوند.
  const popular = options.order === "popular";
  const upstreamOptions = popular
    ? {
        ...options,
        req: upstreamReq,
        gmode,
        order: undefined,
        ordermode: undefined,
      }
    : { ...options, req: upstreamReq, gmode };
  const html = await upstreamText(
    upstreamUrl("index.php", toUpstreamParams(upstreamOptions)),
  );
  const result = parseSearchHtml(html, { ...options, req });
  if (options.curtab === "e") await enrichEditionCovers(result);
  if (popular) {
    result.items = await applyPopularitySort(
      result.items,
      options.ordermode === "asc" ? "asc" : "desc",
    );
  }
  return result;
}
