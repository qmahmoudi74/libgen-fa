import "server-only";
import { getActiveMirrors, noteFailure, noteSuccess } from "./mirrors";

const CONFIGURED_BASE = (
  process.env.LIBGEN_BASE_URL || "https://libgen.la"
).replace(/\/$/, "");
const TIMEOUT = Number(process.env.UPSTREAM_TIMEOUT_MS || 12000);
const TTL = Number(process.env.CACHE_TTL_SECONDS || 300);
const UA =
  process.env.UPSTREAM_USER_AGENT || "Mozilla/5.0 (compatible; libgen-fa/1.0)";
const MAX_CONCURRENCY = Math.max(
  1,
  Number(process.env.UPSTREAM_MAX_CONCURRENCY || 4),
);
/** فاصلهٔ شروع تلاش روی دامنهٔ بعدی وقتی دامنهٔ اول کند است (میلی‌ثانیه) */
const HEDGE_DELAY_MS = Number(process.env.UPSTREAM_HEDGE_DELAY_MS || 1800);
/** حداکثر دامنه‌هایی که هم‌زمان برای یک درخواست امتحان می‌شوند */
const HEDGE_MAX = 4;

export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: string,
  ) {
    super(message);
    this.name = "UpstreamError";
  }
}

/** محدودکننده‌ی ساده‌ی هم‌زمانی تا به سرور بالادستی فشار نیاید */
let active = 0;
const queue: Array<() => void> = [];

async function acquire() {
  if (active < MAX_CONCURRENCY) {
    active++;
    return;
  }
  await new Promise<void>((resolve) => queue.push(resolve));
  active++;
}

function release() {
  active--;
  const next = queue.shift();
  if (next) next();
}

export function baseUrl() {
  return CONFIGURED_BASE;
}

function isAllowedHost(host: string) {
  return /^libgen\.[a-z]{2,}$/i.test(host);
}

/** ساخت URL بالادستی با پشتیبانی از پارامترهای آرایه‌ای (name[]=a&name[]=b) */
export function upstreamUrl(
  path: string,
  params: Record<
    string,
    string | number | boolean | readonly string[] | undefined | null
  > = {},
  base = CONFIGURED_BASE,
) {
  const url = new URL(path.startsWith("/") ? path : `/${path}`, base);
  for (const [key, value] of Object.entries(params)) {
    if (
      value === undefined ||
      value === null ||
      value === "" ||
      value === false
    )
      continue;
    if (Array.isArray(value)) {
      for (const item of value) url.searchParams.append(key, String(item));
    } else if (value === true) {
      url.searchParams.set(key, "on");
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** مسیر نسبی (همراه query) برای اینکه بتواند روی هر آینه‌ای اجرا شود */
function toRelative(path: string): string {
  if (!path.startsWith("http")) return path.startsWith("/") ? path : `/${path}`;
  const url = new URL(path);
  if (!isAllowedHost(url.hostname)) {
    throw new UpstreamError("مقصد درخواست مجاز نیست", 400);
  }
  return `${url.pathname}${url.search}`;
}

interface UpstreamOptions {
  /** ثانیه کش (false = بدون کش) */
  revalidate?: number | false;
  method?: "GET" | "POST";
  body?: URLSearchParams | string;
  contentType?: string;
  /** تلاش مجدد روی خطاهای موقت (فقط وقتی روی یک دامنه پین شده باشد) */
  retries?: number;
  /** حداکثر تعداد دامنه‌هایی که برای این درخواست امتحان می‌شوند */
  maxMirrors?: number;
  /** پین کردن درخواست روی یک دامنهٔ مشخص (مثلاً برای تست کاور روی آینه‌ها) */
  pinBase?: string;
  signal?: AbortSignal;
}

async function attemptMirror(
  base: string,
  relative: string,
  method: "GET" | "POST",
  options: UpstreamOptions & { signal: AbortSignal },
): Promise<Response> {
  await acquire();
  try {
    const res = await fetch(new URL(relative, base).toString(), {
      method,
      headers: {
        "User-Agent": UA,
        Accept:
          method === "GET"
            ? "text/html,application/json,application/xml,*/*"
            : "*/*",
        "Accept-Encoding": "identity",
        "Accept-Language": "en-US,en;q=0.9",
        ...(options.contentType ? { "Content-Type": options.contentType } : {}),
      },
      body: method === "POST" ? options.body : undefined,
      signal: options.signal,
      // کش پاسخ‌های موفق را خودمان در حافظه نگه می‌داریم (upstreamText) تا
      // خطاهای «Failed to set fetch cache / terminated» کش داخلی Next رخ ندهد.
      cache: "no-store",
    });
    if (!res.ok) {
      if (res.status === 404) {
        noteSuccess(base);
        throw new UpstreamError("صفحهٔ درخواستی در بالادستی یافت نشد", 404);
      }
      throw new UpstreamError(`پاسخ ناموفق (${res.status})`, 502);
    }
    noteSuccess(base);
    return res;
  } finally {
    release();
  }
}

function describeError(error: unknown) {
  if (error instanceof UpstreamError) return error.message;
  if (error instanceof Error) return error.name || error.message;
  return "خطای ناشناخته";
}

/** یک دامنهٔ مشخص با تایم‌اوت و تلاش مجدد (برای POST یا pinBase) */
async function fetchSingleMirror(
  base: string,
  relative: string,
  method: "GET" | "POST",
  options: UpstreamOptions,
): Promise<Response> {
  const host = new URL(base).hostname;
  const errors: string[] = [];
  for (let attempt = 0; attempt <= (options.retries ?? 0); attempt++) {
    const timeout = AbortSignal.timeout(TIMEOUT);
    const signal = options.signal
      ? AbortSignal.any([options.signal, timeout])
      : timeout;
    try {
      return await attemptMirror(base, relative, method, {
        ...options,
        signal,
      });
    } catch (error) {
      if (error instanceof UpstreamError && error.status === 404) throw error;
      noteFailure(base);
      errors.push(`${host}: ${describeError(error)}`);
    }
  }
  throw new UpstreamError(
    "ارتباط با دامنهٔ لایبجن برقرار نشد",
    502,
    errors.slice(0, 4).join(" | "),
  );
}

/**
 * درخواست GET با «تلاش هم‌پوشان» (hedged):
 * دامنهٔ اول شروع می‌شود و اگر تا HEDGE_DELAY_MS پاسخ ندهد (یا خطا بدهد)، دامنهٔ بعدی
 * هم‌زمان شروع می‌شود؛ اولین پاسخ موفق برنده است و بقیه لغو می‌شوند.
 */
async function fetchHedged(
  mirrors: string[],
  relative: string,
  options: UpstreamOptions,
): Promise<Response> {
  const candidates = mirrors.slice(0, HEDGE_MAX);
  const overall = AbortSignal.timeout(TIMEOUT);
  const baseSignal = options.signal
    ? AbortSignal.any([options.signal, overall])
    : overall;

  const errors: string[] = [];
  let settled = false;
  let nextIndex = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const resolvers: Array<(res: Response) => void> = [];
  const rejecters: Array<(err: unknown) => void> = [];
  const controllers: Array<AbortController | undefined> = [];
  const tasks = candidates.map(
    () =>
      new Promise<Response>((resolve, reject) => {
        resolvers.push(resolve);
        rejecters.push(reject);
      }),
  );

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  // فقط تلاش‌های بازنده لغو می‌شوند؛ سیگنال برنده دست‌نخورده می‌ماند تا بدنهٔ پاسخ سالم بماند.
  const abortExcept = (winnerIndex: number) => {
    controllers.forEach((controller, index) => {
      if (controller && index !== winnerIndex) controller.abort();
    });
  };

  const launch = () => {
    clearTimer();
    if (settled || nextIndex >= candidates.length) return;
    const index = nextIndex++;
    const base = candidates[index];
    const host = new URL(base).hostname;
    const controller = new AbortController();
    controllers[index] = controller;
    const signal = AbortSignal.any([baseSignal, controller.signal]);

    attemptMirror(base, relative, "GET", { ...options, signal })
      .then((res) => {
        if (settled) {
          res.body?.cancel().catch(() => {});
          return;
        }
        settled = true;
        clearTimer();
        abortExcept(index);
        resolvers[index](res);
      })
      .catch((error) => {
        if (settled) return;
        if (error instanceof UpstreamError && error.status === 404) {
          settled = true;
          clearTimer();
          abortExcept(-1);
          for (const reject of rejecters) reject(error);
          return;
        }
        noteFailure(base);
        errors.push(`${host}: ${describeError(error)}`);
        rejecters[index](error);
        launch();
      });

    if (!settled && nextIndex < candidates.length) {
      timer = setTimeout(launch, HEDGE_DELAY_MS);
    }
  };

  launch();
  try {
    return await Promise.any(tasks);
  } catch (error) {
    const list = error instanceof AggregateError ? error.errors : [error];
    const notFound = list.find(
      (item) => item instanceof UpstreamError && item.status === 404,
    );
    if (notFound) throw notFound;
    throw new UpstreamError(
      "همهٔ دامنه‌های لایبجن در دسترس نبودند",
      502,
      errors.slice(0, 8).join(" | "),
    );
  }
}

/** درخواست به لایبجن با تعویض خودکار دامنه در صورت خطا */
export async function upstreamFetch(
  path: string,
  options: UpstreamOptions = {},
): Promise<Response> {
  const { method = "GET", maxMirrors, pinBase, retries = 0 } = options;
  if (pinBase && !/^https?:\/\/libgen\.[a-z]{2,}$/i.test(pinBase)) {
    throw new UpstreamError("مقصد درخواست مجاز نیست", 400);
  }
  if (pinBase) {
    return fetchSingleMirror(pinBase, toRelative(path), method, {
      ...options,
      retries,
    });
  }
  if (method !== "GET") {
    return fetchSingleMirror(
      CONFIGURED_BASE,
      toRelative(path),
      method,
      options,
    );
  }

  const allMirrors = await getActiveMirrors();
  const mirrors = maxMirrors ? allMirrors.slice(0, maxMirrors) : allMirrors;
  if (!mirrors.length) {
    throw new UpstreamError("هیچ دامنهٔ سالمی در دسترس نیست", 502);
  }
  if (mirrors.length === 1) {
    return fetchSingleMirror(mirrors[0], toRelative(path), "GET", {
      ...options,
      retries,
    });
  }
  return fetchHedged(mirrors, toRelative(path), options);
}

interface TextCacheEntry {
  text: string;
  at: number;
}
const textCacheHolder = globalThis as typeof globalThis & {
  __libgenFaTextCache?: Map<string, TextCacheEntry>;
};
const TEXT_CACHE_LIMIT = 300;

function textCache(): Map<string, TextCacheEntry> {
  if (!textCacheHolder.__libgenFaTextCache) {
    textCacheHolder.__libgenFaTextCache = new Map();
  }
  return textCacheHolder.__libgenFaTextCache;
}

export async function upstreamText(path: string, options?: UpstreamOptions) {
  const ttlSeconds =
    options?.revalidate === false ? 0 : (options?.revalidate ?? TTL);
  const cacheKey = options?.method === "POST" ? null : toRelative(path);
  const now = Date.now();
  if (cacheKey && ttlSeconds > 0) {
    const hit = textCache().get(cacheKey);
    if (hit && now - hit.at < ttlSeconds * 1000) return hit.text;
  }
  const res = await upstreamFetch(path, options);
  const text = await res.text();
  if (cacheKey && ttlSeconds > 0) {
    const cache = textCache();
    if (cache.has(cacheKey)) cache.delete(cacheKey);
    else if (cache.size >= TEXT_CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(cacheKey, { text, at: Date.now() });
  }
  return text;
}

export async function upstreamJson<T>(
  path: string,
  options?: UpstreamOptions,
): Promise<T> {
  const text = await upstreamText(path, options);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new UpstreamError(
      "پاسخ JSON نامعتبر از بالادستی",
      502,
      text.slice(0, 200),
    );
  }
}

/** درخواست بدون شکستن صفحه (برای داده‌های تکمیلی/اختیاری) */
export async function safe<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch {
    return fallback;
  }
}
