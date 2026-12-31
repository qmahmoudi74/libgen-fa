import "server-only";
import { getMirrorCandidates, noteFailure, noteSuccess } from "./mirrors";
import { baseUrl, safe, upstreamFetch } from "./upstream";

/** منابع کاور: فایل /covers لایبجن + کاور Open Library */
export interface CoverMeta {
  title?: string;
  author?: string;
  isbn?: string;
}

export interface CoverResult {
  bytes: ArrayBuffer;
  type: string;
  source: "libgen" | "openlibrary";
}

const MIN_COVER_BYTES = 1000;
const FETCH_TIMEOUT_MS = 3800;
const POSITIVE_TTL_MS = 6 * 60 * 60 * 1000;
const NEGATIVE_TTL_MS = 2 * 60 * 60 * 1000;

/** جست‌وجوی کاور بومی روی چند آینه: تایم‌اوت کوتاه هر آینه + شروع پلکانی */
const COVER_MIRROR_LIMIT = Math.max(
  1,
  Number(process.env.COVER_MIRROR_LIMIT || 10),
);
const COVER_HEDGE_DELAY_MS = Math.max(
  0,
  Number(process.env.COVER_HEDGE_DELAY_MS || 150),
);
const COVER_MIRROR_TIMEOUT_MS = Math.max(
  500,
  Number(process.env.COVER_MIRROR_TIMEOUT_MS || 4200),
);
const COVER_OVERALL_TIMEOUT_MS = Math.max(
  1000,
  Number(process.env.COVER_OVERALL_TIMEOUT_MS || 4800),
);

/** آدرس کاور خارجی حل‌شده (یا null) برای جلوگیری از تکرار جست‌وجو */
const resolved = new Map<
  string,
  { url: string | null; at: number; type: string }
>();

/** تشخیص نوع واقعی تصویر از روی امضای بایت‌ها (پاسخ HTML/خطا پذیرفته نمی‌شود) */
export function sniffImage(buffer: ArrayBuffer): string | null {
  if (buffer.byteLength < MIN_COVER_BYTES) return null;
  const b = new Uint8Array(buffer, 0, Math.min(12, buffer.byteLength));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return "image/png";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57
  )
    return "image/webp";
  return null;
}

function isbnsFrom(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/[;,]/)
    .map((v) => v.replace(/[^0-9Xx]/g, ""))
    .filter((v) => v.length === 10 || v.length === 13)
    .slice(0, 2);
}

/** کش بایتی کاورها در حافظه (کلید md5) تا درخواست‌های تکراری به منابع بیرونی نروند */
const coverBytesCache = new Map<string, { result: CoverResult; at: number }>();
const COVER_BYTES_LIMIT = 240;

function rememberCover(md5: string, result: CoverResult) {
  if (coverBytesCache.has(md5)) coverBytesCache.delete(md5);
  else if (coverBytesCache.size >= COVER_BYTES_LIMIT) {
    const oldest = coverBytesCache.keys().next().value;
    if (oldest) coverBytesCache.delete(oldest);
  }
  coverBytesCache.set(md5, { result, at: Date.now() });
}

function cachedCover(md5: string): CoverResult | null {
  const hit = coverBytesCache.get(md5);
  if (!hit) return null;
  if (Date.now() - hit.at > POSITIVE_TTL_MS) {
    coverBytesCache.delete(md5);
    return null;
  }
  return hit.result;
}

async function fetchImage(url: string): Promise<CoverResult | null> {
  const res = await safe(
    fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; libgen-fa/1.0)",
        Accept: "image/avif,image/webp,image/*,*/*",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    }),
    null,
  );
  if (!res?.ok) return null;
  const bytes = await res.arrayBuffer();
  const type = sniffImage(bytes);
  if (!type) return null;
  return { bytes, type, source: "openlibrary" };
}

/** اولین نتیجهٔ موفق بین چند وعده (بدون معطل شدن روی کندترین منبع) */
async function firstSuccess<T>(
  tasks: Array<Promise<T | null>>,
): Promise<T | null> {
  if (!tasks.length) return null;
  try {
    return await Promise.any(
      tasks.map((task) =>
        task.then((value) =>
          value ? value : Promise.reject(new Error("empty")),
        ),
      ),
    );
  } catch {
    return null;
  }
}

/** نتیجهٔ منفی کاور بومی برای مدتی کش می‌شود تا به آینه‌ها فشار نیاید */
const nativeMiss = new Map<string, number>();
const NATIVE_MISS_TTL_MS = 6 * 60 * 60 * 1000;
/** قطع‌کنندهٔ مدار: اگر آینه‌ها پشت‌سرهم تایم‌اوت دادند، مدتی سراغ کاور بومی نمی‌رویم */
let nativeFailStreak = 0;
let nativeCircuitOpenUntil = 0;

function delayWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Error("aborted"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

interface MirrorCoverAttempt {
  result: CoverResult | null;
  networkError: boolean;
}

async function fetchCoverFromMirror(
  mirror: string,
  bucket: number,
  md5: string,
  overallSignal: AbortSignal,
): Promise<MirrorCoverAttempt> {
  // تایم‌اوت مستقل هر آینه تا با تایم‌اوت کلی اشتباه نشود
  const signal = AbortSignal.any([
    overallSignal,
    AbortSignal.timeout(COVER_MIRROR_TIMEOUT_MS),
  ]);
  try {
    const res = await fetch(`${mirror}/covers/${bucket}/${md5}.jpg`, {
      headers: {
        "User-Agent":
          process.env.UPSTREAM_USER_AGENT ||
          "Mozilla/5.0 (compatible; libgen-fa/1.0)",
        Accept: "image/avif,image/webp,image/*,*/*",
        Referer: `${mirror}/`,
      },
      signal,
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status === 404) noteSuccess(mirror);
      else if (!overallSignal.aborted) noteFailure(mirror);
      await res.body?.cancel().catch(() => {});
      return {
        result: null,
        networkError: res.status >= 500 || res.status === 429,
      };
    }
    const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
    // بعضی آینه‌ها به‌جای تصویر صفحهٔ HTML یا متن خطا برمی‌گردانند
    if (contentType && !contentType.startsWith("image/")) {
      await res.body?.cancel().catch(() => {});
      return { result: null, networkError: false };
    }
    const bytes = await res.arrayBuffer();
    const type = sniffImage(bytes);
    if (!type) return { result: null, networkError: false };
    noteSuccess(mirror);
    return { result: { bytes, type, source: "libgen" }, networkError: false };
  } catch {
    // اگر به‌خاطر برنده‌شدن آینهٔ دیگر لغو شده‌ایم، خطای شبکه ثبت نکن
    const networkError = !overallSignal.aborted;
    if (networkError) noteFailure(mirror);
    return { result: null, networkError };
  }
}

/**
 * کاور بومی لایبجن: آینه‌ها به‌صورت پلکانی (hedged) امتحان می‌شوند و اولین
 * تصویر معتبر برنده است؛ اگر آینهٔ اول ۴۰۴/HTML/تایم‌اوت بدهد بقیه هم امتحان
 * می‌شوند. کل تلاش با یک سقف زمانی محدود می‌ماند تا صفحهٔ نتایج معطل نشود.
 */
async function fetchLibgenCoverFromMirrors(
  md5: string,
  bucket: number,
): Promise<{ result: CoverResult | null; networkFailures: number }> {
  const mirrors = (await getMirrorCandidates()).slice(0, COVER_MIRROR_LIMIT);
  if (!mirrors.length) return { result: null, networkFailures: 0 };

  const overall = new AbortController();
  let timedOut = false;
  const overallTimer = setTimeout(() => {
    timedOut = true;
    overall.abort();
  }, COVER_OVERALL_TIMEOUT_MS);

  try {
    const attempts = mirrors.map(async (mirror, index) => {
      if (index > 0) {
        await delayWithSignal(index * COVER_HEDGE_DELAY_MS, overall.signal);
      }
      if (overall.signal.aborted) throw new Error("aborted");
      const attempt = await fetchCoverFromMirror(
        mirror,
        bucket,
        md5,
        overall.signal,
      );
      if (attempt.result) return attempt;
      throw Object.assign(new Error(`cover miss on ${mirror}`), {
        networkError: attempt.networkError,
      });
    });
    const winner = await Promise.any(attempts);
    return { result: winner.result, networkFailures: 0 };
  } catch (error) {
    const errors = error instanceof AggregateError ? error.errors : [];
    const networkFailures =
      errors.filter((reason: unknown) =>
        Boolean(
          reason &&
            typeof reason === "object" &&
            "networkError" in reason &&
            (reason as { networkError?: boolean }).networkError,
        ),
      ).length + (timedOut ? 1 : 0);
    return { result: null, networkFailures };
  } finally {
    clearTimeout(overallTimer);
    overall.abort();
  }
}

export async function libgenCover(
  md5: string,
  bucket: number,
): Promise<CoverResult | null> {
  if (!bucket) return null;
  const cached = cachedCover(md5);
  if (cached?.source === "libgen") return cached;
  if (Date.now() < nativeCircuitOpenUntil) return null;
  const missAt = nativeMiss.get(md5);
  if (missAt && Date.now() - missAt < NATIVE_MISS_TTL_MS) return null;

  const { result, networkFailures } = await fetchLibgenCoverFromMirrors(
    md5,
    bucket,
  );
  if (result) {
    nativeFailStreak = 0;
    rememberCover(md5, result);
    return result;
  }
  if (networkFailures > 0) {
    nativeFailStreak++;
    if (nativeFailStreak >= 3) nativeCircuitOpenUntil = Date.now() + 120_000;
  }
  nativeMiss.set(md5, Date.now());
  return null;
}

/** جست‌وجوی عنوان در Open Library (فقط اگر شابک جواب نداد) */
async function openLibraryByTitle(
  title: string,
): Promise<{ result: CoverResult; url: string } | null> {
  const searchUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(title)}&limit=1&fields=title,cover_i`;
  const res = await safe(
    fetch(searchUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; libgen-fa/1.0)" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    }),
    null,
  );
  if (!res?.ok) return null;
  const data = (await safe(res.json(), { docs: [] })) as {
    docs?: Array<{ cover_i?: number }>;
  };
  const coverId = data.docs?.[0]?.cover_i;
  if (!coverId) return null;
  const url = `https://covers.openlibrary.org/b/id/${coverId}-M.jpg?default=false`;
  const result = await fetchImage(url);
  return result ? { result, url } : null;
}

function openLibraryIsbnUrl(isbn: string) {
  return `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg?default=false`;
}

/** کاور جایگزین از Open Library (شابک، سپس عنوان)؛ نتیجهٔ مثبت/منفی کش می‌شود. */
export async function externalCover(
  md5: string,
  meta: CoverMeta,
): Promise<CoverResult | null> {
  const cachedBytes = cachedCover(md5);
  if (cachedBytes) return cachedBytes;
  const cached = resolved.get(md5);
  if (cached) {
    const fresh =
      Date.now() - cached.at < (cached.url ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS);
    if (fresh) {
      if (!cached.url) return null;
      // آدرس موفق قبلی دوباره از کش fetch می‌شود (سریع)
      const again = await fetchImage(cached.url);
      if (again) {
        rememberCover(md5, again);
        return again;
      }
    }
  }

  // ۱) شابک‌ها روی Open Library (موازی)
  const winner = await firstSuccess(
    isbnsFrom(meta.isbn).map(async (isbn) => {
      const url = openLibraryIsbnUrl(isbn);
      const result = await fetchImage(url);
      return result ? { result, url } : null;
    }),
  );
  if (winner) {
    resolved.set(md5, { url: winner.url, at: Date.now(), type: "openlibrary" });
    rememberCover(md5, winner.result);
    return winner.result;
  }

  // ۲) جست‌وجوی عنوان در Open Library
  if (meta.title && meta.title.length >= 4) {
    const byTitle = await safe(openLibraryByTitle(meta.title), null);
    if (byTitle) {
      resolved.set(md5, {
        url: byTitle.url,
        at: Date.now(),
        type: "openlibrary",
      });
      rememberCover(md5, byTitle.result);
      return byTitle.result;
    }
  }
  resolved.set(md5, { url: null, at: Date.now(), type: "" });
  return null;
}

/** حل شاخهٔ هزارتایی و اطلاعات کتاب از صفحهٔ ads.php (وقتی در URL کاور ارسال ن‌شده باشد) */
export async function resolveCoverMeta(
  md5: string,
): Promise<{ bucket: number } & CoverMeta> {
  const res = await safe(
    upstreamFetch(`${baseUrl()}/ads.php?md5=${md5}`, {
      revalidate: 86400,
      retries: 0,
      pinBase: baseUrl(),
    }),
    null,
  );
  if (!res) return { bucket: 0 };
  const html = await res.text();
  const bucket = Number(html.match(/\/covers\/(\d+)\//)?.[1] ?? 0);
  // اطلاعات کتاب‌شناختی در جدول ads.php به‌صورت «Title: ...» و «ISBN: ...» است
  const text = html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "");
  const title = text.match(/Title:\s*([^\n]{3,120})/)?.[1]?.trim();
  const author = text.match(/Author\(s\):\s*([^\n]{2,120})/)?.[1]?.trim();
  const isbn = text.match(/ISBN:\s*([^\n]{5,120})/)?.[1]?.trim();
  return { bucket, title, author, isbn };
}
