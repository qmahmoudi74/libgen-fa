import type { NextRequest } from "next/server";
import {
  type CoverMeta,
  type CoverResult,
  externalCover,
  libgenCover,
  resolveCoverMeta,
} from "@/lib/covers";
import { buildPlaceholderCover } from "@/lib/placeholder-cover";

export const runtime = "nodejs";

/** جلد جایگزین (نقش‌مایهٔ هندسی مدرن با پالت و چیدمان قطعی بر اساس md5) */
function placeholder(meta: CoverMeta, seed: string) {
  const svg = buildPlaceholderCover({
    title: meta.title,
    author: meta.author,
    seed,
  });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=1800, s-maxage=1800",
      "X-Cover-Source": "placeholder",
    },
  });
}

function image(result: CoverResult) {
  return new Response(result.bytes, {
    headers: {
      "Content-Type": result.type,
      "Cache-Control": "public, max-age=86400, s-maxage=86400, immutable",
      "X-Cover-Source": result.source,
    },
  });
}

/**
 * زنجیرهٔ کاور:
 * 1) فایل /covers لایبجن از چند آینهٔ فعال (بسیاری از فایل‌ها صفر بایت‌اند)
 * 2) کاور Open Library: ابتدا با شابک، سپس جست‌وجوی عنوان
 * 3) جلد جایگزین هنری با عنوان و نویسندهٔ واقعی کتاب
 */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const md5 = p.get("md5");
  if (!md5 || !/^[a-f0-9]{32}$/i.test(md5)) return placeholder({}, "invalid");

  const meta: CoverMeta = {
    title: p.get("title") || undefined,
    author: p.get("author") || undefined,
    isbn: p.get("isbn") || undefined,
  };
  // درخواست فوری جلد هنری (بدون تماس با منابع بیرونی) برای جلوگیری از معطل‌ماندن کاربر
  if (p.get("placeholder") === "1") return placeholder(meta, md5);
  let bucket = Number(p.get("bucket")) || 0;

  try {
    if (!bucket) {
      const resolved = await resolveCoverMeta(md5);
      bucket = resolved.bucket;
      meta.title ??= resolved.title;
      meta.author ??= resolved.author;
      meta.isbn ??= resolved.isbn;
    }
    const native = await libgenCover(md5, bucket);
    if (native) return image(native);
    const external = await externalCover(md5, meta);
    if (external) return image(external);
  } catch (error) {
    console.warn("[covers] fallback failed for", md5, error);
  }
  return placeholder(meta, md5);
}
