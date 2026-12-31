import "server-only";

/**
 * فهرست دامنه‌های در دسترس: از سرویس پایش libgen.help خوانده می‌شود (کش کوتاه ۶۰ ثانیه‌ای،
 * بدون کشِ Next.js تا هیچ‌وقت دادهٔ کهنه سرو نشود)، در صورت خرابی سرویس پایش یا خالی‌بودن
 * دامنه‌های زنده، به فهرست ایستا و بررسی زندهٔ خودمان تکیه می‌کند.
 */

const STATUS_URL =
  process.env.MIRROR_STATUS_URL || "https://libgen.help/api/mirror-status";
const CONFIGURED_BASE = (
  process.env.LIBGEN_BASE_URL || "https://libgen.la"
).replace(/\/$/, "");
const STATUS_TTL_MS = 60 * 1000;
const STATUS_FAILURE_TTL_MS = 15 * 1000;
const STATUS_TIMEOUT_MS = 6000;
const FAILURE_COOLDOWN_MS = 3 * 60 * 1000;
const PROBE_TTL_MS = 20 * 1000;
const PROBE_TIMEOUT_MS = 4500;

/** دامنه‌های پیش‌فرض برای زمانی که سرویس وضعیت در دسترس نیست */
const STATIC_FALLBACK = [
  "https://libgen.la",
  "https://libgen.gl",
  "https://libgen.vg",
  "https://libgen.bz",
  "https://libgen.li",
  "https://libgen.rs",
  "https://libgen.is",
  "https://libgen.st",
];

export interface MirrorInfo {
  base: string;
  host: string;
  status: "live" | "down" | "protected" | "unknown";
  responseTime: number | null;
  isFallback: boolean;
  checkedAt: string | null;
  failures: number;
  cooldownUntil: number;
}

interface StatusPayload {
  checked_at?: string;
  results?: Array<{
    mirror?: string;
    status?: string;
    response_time?: number;
    is_fallback?: boolean;
    live_at?: string;
  }>;
}

interface MirrorsSnapshot {
  mirrors: MirrorInfo[];
  fetchedAt: number;
  sourceOk: boolean;
  sourceError: string | null;
  checkedAt: string | null;
}

function normalizeBase(raw: string): string | null {
  try {
    const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    // فقط دامنه‌های libgen.* مجازند (جلوگیری از تزریق مقصد)
    if (!/^libgen\.[a-z]{2,}$/i.test(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

let cached: MirrorsSnapshot | null = null;
let inflight: Promise<MirrorsSnapshot> | null = null;
const failures = new Map<string, { count: number; until: number }>();

function applyFailures(mirror: MirrorInfo, now: number): MirrorInfo {
  const failure = failures.get(mirror.base);
  return {
    ...mirror,
    failures: failure?.count ?? 0,
    cooldownUntil: failure && failure.until > now ? failure.until : 0,
  };
}

function toMirror(base: string, extra: Partial<MirrorInfo> = {}): MirrorInfo {
  const failure = failures.get(base);
  return {
    base,
    host: new URL(base).hostname,
    status: "unknown",
    responseTime: null,
    isFallback: false,
    checkedAt: null,
    failures: failure?.count ?? 0,
    cooldownUntil: failure && failure.until > Date.now() ? failure.until : 0,
    ...extra,
  };
}

function staticMirrors(): MirrorInfo[] {
  return [...new Set([CONFIGURED_BASE, ...STATIC_FALLBACK])].map((b) =>
    toMirror(b),
  );
}

async function loadFromHelp(): Promise<{
  mirrors: MirrorInfo[];
  checkedAt: string | null;
}> {
  // عمداً بدون کش Next.js: دادهٔ کهنهٔ سرویس پایش باعث می‌شد دامنه‌های برگشته «down» بمانند.
  const res = await fetch(STATUS_URL, {
    headers: {
      "User-Agent": process.env.UPSTREAM_USER_AGENT || "libgen-fa/1.0",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`status ${res.status}`);
  const payload = (await res.json()) as StatusPayload;
  const mirrors = (payload.results ?? [])
    .map((r) => {
      const base = normalizeBase(r.mirror ?? "");
      if (!base) return null;
      return toMirror(base, {
        status: (["live", "down", "protected"].includes(r.status ?? "")
          ? r.status
          : "unknown") as MirrorInfo["status"],
        responseTime:
          typeof r.response_time === "number" ? r.response_time : null,
        isFallback: Boolean(r.is_fallback),
        checkedAt: payload.checked_at ?? null,
      });
    })
    .filter((m): m is MirrorInfo => m !== null);
  if (!mirrors.length) throw new Error("no mirrors in status payload");
  return { mirrors, checkedAt: payload.checked_at ?? null };
}

async function getSnapshot(forceRefresh = false): Promise<MirrorsSnapshot> {
  if (!forceRefresh && cached) {
    const ttl = cached.sourceOk ? STATUS_TTL_MS : STATUS_FAILURE_TTL_MS;
    if (Date.now() - cached.fetchedAt < ttl) return cached;
  }
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const { mirrors, checkedAt } = await loadFromHelp();
      cached = {
        mirrors,
        fetchedAt: Date.now(),
        sourceOk: true,
        sourceError: null,
        checkedAt,
      };
      return cached;
    } catch (error) {
      console.warn(
        "[libgen-fa] mirror status unavailable, using static list:",
        error,
      );
      const message = error instanceof Error ? error.message : "خطای ناشناخته";
      cached = {
        mirrors: staticMirrors(),
        fetchedAt: Date.now(),
        sourceOk: false,
        sourceError: message,
        checkedAt: null,
      };
      return cached;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export async function getMirrors(forceRefresh = false): Promise<MirrorInfo[]> {
  const snapshot = await getSnapshot(forceRefresh);
  const now = Date.now();
  return snapshot.mirrors.map((m) => applyFailures(m, now));
}

export function noteFailure(base: string) {
  const current = failures.get(base);
  const count = (current?.count ?? 0) + 1;
  failures.set(base, {
    count,
    until: Date.now() + Math.min(FAILURE_COOLDOWN_MS * count, 15 * 60 * 1000),
  });
}

export function noteSuccess(base: string) {
  failures.delete(base);
}

/**
 * ترتیب تلاش دامنه‌ها:
 * ۱) دامنه‌های «live» سرویس پایش به ترتیب سرعت (خارج از cooldown)
 * ۲) اگر همه down/cooldown بودند، بقیهٔ دامنه‌ها و فهرست ایستا (تا بازیابی سریع وقتی پایش کهنه است)
 * ۳) دامنهٔ پیکربندی‌شده همیشه در انتها
 */
function rankMirror(m: MirrorInfo) {
  const statusRank = m.status === "live" ? 0 : m.status === "unknown" ? 1 : 2;
  return (
    statusRank * 100000 +
    (m.failures > 0 ? 50000 : 0) +
    (m.responseTime ?? 9999)
  );
}

export async function getActiveMirrors(): Promise<string[]> {
  const snapshot = await getSnapshot();
  const now = Date.now();
  const enriched = snapshot.mirrors.map((m) => applyFailures(m, now));

  const liveUsable = enriched
    .filter((m) => m.status === "live" && m.cooldownUntil <= now)
    .sort((a, b) => rankMirror(a) - rankMirror(b))
    .map((m) => m.base);

  let list = liveUsable;
  if (!list.length) {
    // هیچ دامنهٔ زنده‌ای طبق پایش نداریم: همهٔ گزینه‌های خارج از cooldown را به ترتیب امتحان کن
    const all = [...enriched, ...staticMirrors()];
    const seen = new Set<string>();
    const unique = all.filter((m) => {
      if (seen.has(m.base)) return false;
      seen.add(m.base);
      return true;
    });
    const fresh = unique
      .filter((m) => m.cooldownUntil <= now)
      .sort((a, b) => rankMirror(a) - rankMirror(b))
      .map((m) => m.base);
    list = fresh.length ? fresh : unique.map((m) => m.base);
    if (!list.includes(CONFIGURED_BASE)) list.unshift(CONFIGURED_BASE);
  }
  if (!list.includes(CONFIGURED_BASE)) list.push(CONFIGURED_BASE);
  return list;
}

/**
 * همهٔ آینه‌های شناخته‌شده برای تلاش‌های تکمیلی (مثل کاور): اول آینه‌های فعال،
 * سپس بقیهٔ آینه‌های snapshot و در نهایت فهرست ایستا — بدون تکرار.
 */
export async function getMirrorCandidates(): Promise<string[]> {
  const snapshot = await getSnapshot();
  const now = Date.now();
  const ranked = snapshot.mirrors
    .map((m) => applyFailures(m, now))
    .sort((a, b) => rankMirror(a) - rankMirror(b))
    .map((m) => m.base);
  const seen = new Set<string>();
  const candidates: string[] = [];
  for (const base of [
    ...(await getActiveMirrors()),
    ...ranked,
    ...staticMirrors().map((m) => m.base),
  ]) {
    if (seen.has(base)) continue;
    seen.add(base);
    candidates.push(base);
  }
  return candidates;
}

export interface ProbeAttempt {
  base: string;
  host: string;
  ok: boolean;
  latencyMs: number | null;
  error: string | null;
}

export interface UpstreamProbe {
  reachable: boolean;
  base: string | null;
  host: string | null;
  latencyMs: number | null;
  probedAt: string;
  attempts: ProbeAttempt[];
}

let probeCache: { probe: UpstreamProbe; at: number } | null = null;
let probeInflight: Promise<UpstreamProbe> | null = null;

async function probeBase(
  base: string,
  signal: AbortSignal,
): Promise<ProbeAttempt> {
  const started = Date.now();
  const host = new URL(base).hostname;
  try {
    const res = await fetch(`${base}/json.php?object=e&ids=1&fields=title`, {
      headers: {
        "User-Agent": process.env.UPSTREAM_USER_AGENT || "libgen-fa/1.0",
        Accept: "application/json",
      },
      signal,
      cache: "no-store",
    });
    const text = await res.text();
    const ok = res.ok && text.trimStart().startsWith("{");
    return {
      base,
      host,
      ok,
      latencyMs: Date.now() - started,
      error: ok ? null : `HTTP ${res.status}`,
    };
  } catch (error) {
    return {
      base,
      host,
      ok: false,
      latencyMs: null,
      error: error instanceof Error ? error.name || error.message : "خطا",
    };
  }
}

/** بررسی زندهٔ بالادست: کوتاه‌ترین پاسخ موفق بین چند کاندید (کش ۲۰ ثانیه‌ای) */
export async function probeUpstream(force = false): Promise<UpstreamProbe> {
  if (!force && probeCache && Date.now() - probeCache.at < PROBE_TTL_MS) {
    return probeCache.probe;
  }
  if (probeInflight) return probeInflight;
  probeInflight = (async () => {
    const snapshot = await getSnapshot(force);
    const now = Date.now();
    const monitors = snapshot.mirrors.map((m) => applyFailures(m, now));
    const live = monitors
      .filter((m) => m.status === "live")
      .sort((a, b) => (a.responseTime ?? 9999) - (b.responseTime ?? 9999))
      .map((m) => m.base);
    const extra = [
      CONFIGURED_BASE,
      ...STATIC_FALLBACK,
      ...monitors.map((m) => m.base),
    ];
    const candidates = [...new Set([...live, ...extra])].slice(0, 4);

    const controller = new AbortController();
    const tasks = candidates.map((base) => probeBase(base, controller.signal));
    const allDone = Promise.all(tasks);
    // به‌محض اولین پاسخ موفق، فقط ۴۰۰ms به بقیه مهلت می‌دهیم و بعد لغوشان می‌کنیم
    // تا یک دامنهٔ کند کل بررسی سلامت را معطل نکند.
    const firstOk = Promise.any(
      tasks.map(async (task) => {
        const result = await task;
        if (!result.ok) throw new Error("unreachable");
        return result;
      }),
    ).catch(() => null);
    await Promise.race([
      firstOk.then(async (winner) => {
        if (winner) {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
        return winner;
      }),
      allDone,
      new Promise((resolve) => setTimeout(resolve, PROBE_TIMEOUT_MS)),
    ]);
    controller.abort();
    const attempts = await allDone;
    const success = attempts
      .filter((a) => a.ok)
      .sort((a, b) => (a.latencyMs ?? 9999) - (b.latencyMs ?? 9999))[0];
    if (success) noteSuccess(success.base);

    const probe: UpstreamProbe = {
      reachable: Boolean(success),
      base: success?.base ?? null,
      host: success?.host ?? null,
      latencyMs: success?.latencyMs ?? null,
      probedAt: new Date().toISOString(),
      attempts,
    };
    probeCache = { probe, at: Date.now() };
    return probe;
  })();
  try {
    return await probeInflight;
  } finally {
    probeInflight = null;
  }
}

export async function mirrorDiagnostics(forceRefresh = false) {
  const snapshot = await getSnapshot(forceRefresh);
  const now = Date.now();
  const live = snapshot.mirrors.map((m) => {
    const enriched = applyFailures(m, now);
    return {
      ...enriched,
      healthy: enriched.status === "live" && enriched.cooldownUntil <= now,
      cooldownRemaining: Math.max(0, enriched.cooldownUntil - now),
    };
  });
  const liveCount = live.filter((m) => m.status === "live").length;
  return {
    source: STATUS_URL,
    sourceOk: snapshot.sourceOk,
    sourceError: snapshot.sourceError,
    configuredBase: CONFIGURED_BASE,
    checkedAt: snapshot.checkedAt,
    cachedAt: new Date(snapshot.fetchedAt).toISOString(),
    cacheTtlSeconds: STATUS_TTL_MS / 1000,
    liveCount,
    downCount: live.filter((m) => m.status === "down").length,
    totalCount: live.length,
    active: await getActiveMirrors(),
    mirrors: live,
  };
}
