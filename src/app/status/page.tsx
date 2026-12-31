import { Suspense } from "react";
import { InlineLoader } from "@/components/Controls";
import { Icon } from "@/components/Icon";
import { StatusRefreshButton } from "@/components/StatusRefreshButton";
import { PageHeader, SectionTitle } from "@/components/ui";
import { getAiModelStatus } from "@/lib/ai-server";
import { formatDate, formatNumber } from "@/lib/format";
import { mirrorDiagnostics, probeUpstream } from "@/lib/mirrors";
import { getTranslationModelStatus } from "@/lib/translate-server";
import { summarizeVitals, type VitalName } from "@/lib/vitals";

export const metadata = { title: "وضعیت سامانه" };
export const dynamic = "force-dynamic";

function friendlyProbeError(error?: string | null) {
  if (!error) return "—";
  if (
    error === "AbortError" ||
    error === "TimeoutError" ||
    /abort|timeout/i.test(error)
  )
    return "مهلت تمام شد";
  if (/ECONNRESET|fetch failed|socket|TLS|handshake/i.test(error))
    return "اتصال برقرار نشد";
  return error;
}

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
  live: { label: "در دسترس", className: "badge-emerald" },
  down: { label: "خارج از دسترس", className: "badge-rose" },
  protected: { label: "محافظت‌شده", className: "badge-gold" },
  unknown: { label: "نامشخص", className: "" },
};

const AI_STATE_LABEL: Record<string, { label: string; className: string }> = {
  ready: { label: "آماده", className: "badge-emerald" },
  loading: { label: "در حال بارگذاری", className: "badge-gold" },
  idle: { label: "در حال آماده‌سازی", className: "badge-gold" },
  error: { label: "خطا (موتور جایگزین فعال)", className: "badge-rose" },
};

const VITAL_LABELS: Record<VitalName, string> = {
  TTFB: "پاسخ اول سرور (TTFB)",
  FCP: "اولین رنگ‌آمیزی (FCP)",
  LCP: "بزرگ‌ترین محتوای دیدنی (LCP)",
  CLS: "جابه‌جایی چیدمان (CLS)",
  INP: "تأخیر تعامل (INP)",
};

const VITAL_RATING: Record<string, { label: string; className: string }> = {
  good: { label: "خوب", className: "badge-emerald" },
  "needs-improvement": { label: "نیاز به بهبود", className: "badge-gold" },
  poor: { label: "ضعیف", className: "badge-rose" },
  unknown: { label: "بدون داده", className: "" },
};

function formatVital(name: VitalName, value: number) {
  if (name === "CLS") return value.toFixed(3);
  return `${formatNumber(Math.round(value))} ms`;
}

async function StatusContent({ force }: { force: boolean }) {
  const [data, probe] = await Promise.all([
    mirrorDiagnostics(force),
    probeUpstream(force),
  ]);
  const ai = getAiModelStatus();
  const translation = getTranslationModelStatus();
  const vitals = summarizeVitals();

  const health = probe.reachable
    ? "ok"
    : data.liveCount > 0
      ? "degraded"
      : "down";
  const live = data.mirrors.filter((m) => m.status === "live");
  const fastest = [...live].sort(
    (a, b) => (a.responseTime ?? 9999) - (b.responseTime ?? 9999),
  )[0];
  const probeByHost = new Map(probe.attempts.map((a) => [a.host, a]));

  const healthMeta = {
    ok: {
      label: "در دسترس",
      hint: probe.host
        ? `${probe.host} · ${formatNumber(probe.latencyMs)} میلی‌ثانیه`
        : "بالادست پاسخ می‌دهد",
      className: "text-emerald",
      tile: "icon-tile-emerald",
      icon: "wifi" as const,
    },
    degraded: {
      label: "ناپایدار",
      hint: "پایش زنده است ولی از این سرور پاسخی نیامد",
      className: "text-gold",
      tile: "icon-tile-gold",
      icon: "warning" as const,
    },
    down: {
      label: "قطع",
      hint: "هیچ دامنه‌ای در حال حاضر پاسخ نمی‌دهد",
      className: "text-rose",
      tile: "icon-tile-rose",
      icon: "wifiOff" as const,
    },
  }[health];

  const aiMeta = AI_STATE_LABEL[ai.state] ?? AI_STATE_LABEL.idle;
  // درخواست‌های hedged حداکثر ۴ دامنه را پلکانی شروع می‌کنند؛ نمایش ۶ مورد اول برای شفافیت کافی است
  const flow = data.active.slice(0, 6);

  return (
    <>
      {!data.sourceOk && (
        <div className="alert alert-warning mb-5">
          <Icon name="warning" size={18} className="mt-1 shrink-0 text-gold" />
          <div>
            <p className="text-xs font-bold">
              سرویس پایش libgen.help در دسترس نیست
            </p>
            <p className="text-[11.5px] leading-6 muted">
              فهرست آینه‌ها از لیست ایستای داخلی خوانده شد
              {data.sourceError ? ` (${data.sourceError})` : ""}. بررسی زندهٔ زیر
              مستقل از آن انجام شده است.
            </p>
          </div>
        </div>
      )}

      <div className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-4">
          <div className="flex items-center gap-2 text-[11px] muted">
            <span className={`icon-tile size-7 rounded-lg ${healthMeta.tile}`}>
              <Icon name={healthMeta.icon} size={14} />
            </span>
            وضعیت بالادست (بررسی زنده)
          </div>
          <p className={`mt-2 text-2xl font-bold ${healthMeta.className}`}>
            {healthMeta.label}
          </p>
          <p
            className="mt-1 truncate text-[10.5px] muted"
            title={healthMeta.hint}
          >
            {healthMeta.hint}
          </p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-[11px] muted">
            <span className="icon-tile icon-tile-brand size-7 rounded-lg">
              <Icon name="shieldCheck" size={14} />
            </span>
            دامنه‌های زندهٔ پایش
          </div>
          <p className="num mt-2 text-2xl font-bold">
            {formatNumber(data.liveCount)}
            <span className="text-sm font-medium muted">
              {" "}
              از {formatNumber(data.totalCount)}
            </span>
          </p>
          <p className="mt-1 text-[10.5px] muted">
            {data.sourceOk
              ? "بر اساس آخرین بررسی libgen.help"
              : "سرویس پایش در دسترس نیست"}
          </p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-[11px] muted">
            <span className="icon-tile icon-tile-gold size-7 rounded-lg">
              <Icon name="gauge" size={14} />
            </span>
            سریع‌ترین دامنه (پایش)
          </div>
          <p
            className="mt-2 text-right font-mono text-lg font-bold leading-8"
            dir="ltr"
          >
            {fastest?.host ?? "—"}
          </p>
          <p className="num mt-1 text-[10.5px] muted">
            {fastest?.responseTime != null
              ? `${formatNumber(fastest.responseTime)} میلی‌ثانیه`
              : "—"}
          </p>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 text-[11px] muted">
            <span className="icon-tile icon-tile-violet size-7 rounded-lg">
              <Icon name="clock" size={14} />
            </span>
            زمان بررسی‌ها
          </div>
          <p className="mt-2 text-sm font-bold">
            {formatDate(probe.probedAt, true)}
          </p>
          <p className="mt-1 text-[10.5px] leading-5 muted">
            پایش: {data.checkedAt ? formatDate(data.checkedAt, true) : "—"}
            {" · "}بررسی زنده کش 20 ثانیه‌ای دارد
          </p>
        </div>
      </div>

      <section className="mb-8">
        <SectionTitle
          icon={<Icon name="wifi" size={18} />}
          title="بررسی زنده از این سرور"
          subtitle="هم‌زمان چند کاندید با یک درخواست کوچک واقعی به json.php آزموده می‌شوند؛ سریع‌ترین پاسخ موفق انتخاب می‌شود"
        />
        <div className="card-flat divide-y divide-line overflow-hidden">
          {probe.attempts.map((attempt, index) => (
            <div
              key={attempt.base}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
            >
              <span className="num inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-surface2 text-[10.5px] font-semibold muted">
                {formatNumber(index + 1)}
              </span>
              {attempt.ok ? (
                <Icon
                  name="checkCircle"
                  size={18}
                  className="shrink-0 text-emerald"
                />
              ) : (
                <Icon
                  name="xCircle"
                  size={18}
                  className="shrink-0 muted opacity-55"
                />
              )}
              <span className="font-mono text-sm font-bold" dir="ltr">
                {attempt.host}
              </span>
              <span
                className={`badge ${attempt.ok ? "badge-emerald" : "badge-outline"}`}
              >
                {attempt.ok ? "پاسخ داد" : "پاسخ نداد"}
              </span>
              {attempt.base === probe.base && (
                <span className="badge badge-gold">
                  انتخاب‌شده برای این بررسی
                </span>
              )}
              <span className="flex-1" />
              <span className="font-mono text-[11px] muted" dir="ltr">
                {attempt.ok
                  ? `${formatNumber(attempt.latencyMs)} ms`
                  : friendlyProbeError(attempt.error)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-8">
        <SectionTitle
          icon={<Icon name="path" size={18} />}
          title="ترتیب تلاش خودکار"
          subtitle="ترتیب واقعی fallback از راست به چپ؛ درخواست‌ها ابتدا با دامنهٔ ۱ شروع می‌شوند و حداکثر ۴ دامنه به‌صورت پلکانی (هر ۱٫۸ ثانیه) امتحان می‌شوند"
        />
        <div className="card p-4">
          <div className="flex flex-wrap items-center gap-y-3">
            {flow.map((base, index) => (
              <div key={base} className="flex items-center">
                <div className="flex items-center gap-2 rounded-xl border border-line bg-surface2/70 py-2 pl-3 pr-2">
                  <span
                    className={`num inline-flex size-6 items-center justify-center rounded-lg text-[11px] font-bold ${
                      index === 0
                        ? "bg-brand text-white"
                        : index < 4
                          ? "bg-brandsoft text-brand"
                          : "bg-surface text-muted"
                    }`}
                  >
                    {formatNumber(index + 1)}
                  </span>
                  <span className="min-w-0">
                    <span
                      className="block font-mono text-xs font-bold"
                      dir="ltr"
                    >
                      {new URL(base).hostname}
                    </span>
                    <span className="block text-[10px] muted">
                      {index === 0
                        ? "اولویت اول"
                        : index < 4
                          ? "پشتیبان پلکانی"
                          : "پشتیبان رزرو"}
                    </span>
                  </span>
                </div>
                {index < flow.length - 1 && (
                  <Icon
                    name="caretLeft"
                    size={16}
                    className="mx-1 shrink-0 text-brand/70"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 border-t divider pt-3 text-[11px] leading-6 muted">
            اگر دامنه‌ای خطا بدهد یا از ۱٫۸ ثانیه کندتر باشد، دامنهٔ بعدی هم‌زمان
            شروع می‌شود و اولین پاسخ موفق برنده است؛ دامنه‌های خطادار ۳ دقیقه در
            حالت خنکی می‌مانند.
          </p>
        </div>
      </section>

      <section className="mb-8 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <span className="icon-tile icon-tile-violet size-8 rounded-lg">
                <Icon name="brain" size={16} />
              </span>
              مدل هوش مصنوعی سرور
            </h2>
            <span className={`badge ${aiMeta.className}`}>{aiMeta.label}</span>
          </div>
          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3 border-b divider pb-2">
              <dt className="flex items-center gap-1.5 muted">
                <Icon name="cpu" size={12} /> مدل
              </dt>
              <dd className="truncate font-mono text-[11px]" dir="ltr">
                {ai.model}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b divider pb-2">
              <dt className="muted">ابعاد بردار / دقت</dt>
              <dd className="num font-medium">
                {ai.dim} بعد · {ai.dtype}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b divider pb-2">
              <dt className="muted">زمان بارگذاری</dt>
              <dd className="num font-medium">
                {ai.loadMs != null
                  ? `${formatNumber((ai.loadMs / 1000).toFixed(1))} ثانیه`
                  : "—"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 border-b divider pb-2">
              <dt className="muted">بردارهای کش‌شده</dt>
              <dd className="num font-medium">
                {formatNumber(ai.cachedEmbeddings)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="flex items-center gap-1.5 muted">
                <Icon name="translate" size={12} /> مدل ترجمه
              </dt>
              <dd className="truncate font-mono text-[11px]" dir="ltr">
                {translation.model}
              </dd>
            </div>
          </dl>
          {ai.error && (
            <p className="mt-3 rounded-lg bg-goldsoft/50 px-3 py-2 text-[11px] leading-5 text-gold">
              {ai.error}
            </p>
          )}
          <p className="mt-3 text-[11px] leading-6 muted">
            مدل روی همین سرور و فقط در APIهای پیشنهاد/دستیار استفاده می‌شود؛ اگر
            بارگذاری نشود، موتور برداری جایگزین بدون قطع سرویس کار می‌کند.
          </p>
        </div>

        <div className="card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <span className="icon-tile icon-tile-emerald size-8 rounded-lg">
                <Icon name="timer" size={16} />
              </span>
              Web Vitals بازدیدکنندگان
            </h2>
            <span className="badge badge-outline">p75 · همین سرور</span>
          </div>
          <div className="space-y-2">
            {vitals.map((vital) => {
              const rating = VITAL_RATING[vital.rating] ?? VITAL_RATING.unknown;
              return (
                <div
                  key={vital.name}
                  className="flex items-center justify-between gap-3 rounded-lg bg-surface2/50 px-3 py-2 text-xs"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">
                      {VITAL_LABELS[vital.name]}
                    </span>
                    <span className="block text-[10.5px] muted">
                      {vital.samples
                        ? `${formatNumber(vital.samples)} نمونه`
                        : "هنوز داده‌ای ثبت نشده"}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="num font-mono text-[11.5px] font-semibold">
                      {vital.p75 != null
                        ? formatVital(vital.name, vital.p75)
                        : "—"}
                    </span>
                    <span className={`badge ${rating.className}`}>
                      {rating.label}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] leading-6 muted">
            مرورگر بازدیدکنندگان فقط نام متریک، مقدار و مسیر صفحه را به{" "}
            <span dir="ltr" className="font-mono">
              /api/vitals
            </span>{" "}
            می‌فرستد؛ هیچ شناسه یا داده شخصی ذخیره نمی‌شود.
          </p>
        </div>
      </section>

      <section>
        <SectionTitle
          icon={<Icon name="globe" size={18} />}
          title="همهٔ دامنه‌ها"
          subtitle="وضعیت اعلام‌شده توسط سرویس پایش به‌همراه نتیجهٔ بررسی زندهٔ این سرور"
        />
        <div className="card-flat divide-y divide-line overflow-hidden">
          {data.mirrors.map((m) => {
            const statusMeta = STATUS_LABEL[m.status] ?? STATUS_LABEL.unknown;
            const attempt = probeByHost.get(m.host);
            return (
              <div
                key={m.base}
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3.5"
              >
                <span className="font-mono text-sm font-bold" dir="ltr">
                  {m.host}
                </span>
                <span className={`badge ${statusMeta.className}`}>
                  {statusMeta.label}
                </span>
                {m.isFallback && (
                  <span className="badge badge-outline">پشتیبان</span>
                )}
                {attempt && (
                  <span
                    className={`badge ${attempt.ok ? "badge-emerald" : "badge-gold"}`}
                    title="نتیجهٔ بررسی زنده از این سرور"
                  >
                    {attempt.ok
                      ? `زنده از این سرور · ${formatNumber(attempt.latencyMs)} ms`
                      : "از این سرور پاسخ نداد"}
                  </span>
                )}
                <span className="flex-1" />
                {m.failures > 0 && (
                  <span className="badge badge-gold num">
                    {formatNumber(m.failures)} خطای اخیر
                  </span>
                )}
                <span className="font-mono text-[11px] muted" dir="ltr">
                  {m.responseTime !== null
                    ? `${formatNumber(m.responseTime)} ms`
                    : "—"}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] muted">
        <span>
          JSON سلامت:{" "}
          <a
            href="/api/health"
            target="_blank"
            rel="noreferrer"
            className="link font-mono"
            dir="ltr"
          >
            /api/health
          </a>
        </span>
        <span>·</span>
        <span>
          وضعیت آینه‌ها:{" "}
          <a
            href="/api/mirrors"
            target="_blank"
            rel="noreferrer"
            className="link font-mono"
            dir="ltr"
          >
            /api/mirrors
          </a>
        </span>
        <span>·</span>
        <span>
          Web Vitals:{" "}
          <a
            href="/api/vitals"
            target="_blank"
            rel="noreferrer"
            className="link font-mono"
            dir="ltr"
          >
            /api/vitals
          </a>
        </span>
        <span>·</span>
        <span>
          منبع پایش:{" "}
          <a
            href={data.source}
            target="_blank"
            rel="noreferrer"
            className="link font-mono"
            dir="ltr"
          >
            libgen.help/api/mirror-status
          </a>
        </span>
      </p>
    </>
  );
}

export default async function StatusPage({
  searchParams,
}: {
  searchParams: Promise<{ refresh?: string }>;
}) {
  const { refresh } = await searchParams;
  const force = refresh === "1";
  return (
    <div className="container-page py-8">
      <PageHeader
        eyebrow="پایش زنده"
        icon={<Icon name="pulse" size={20} />}
        title="وضعیت سامانه"
        description={
          <>
            این صفحه هم وضعیت اعلام‌شده توسط{" "}
            <span dir="ltr" className="font-mono text-ink">
              libgen.help
            </span>{" "}
            را نشان می‌دهد و هم یک <b>بررسی زندهٔ واقعی</b> از همین سرور به
            بالادست انجام می‌دهد؛ اگر دامنه‌ای پاسخ ندهد، درخواست‌ها خودکار به
            دامنهٔ بعدی می‌روند.
          </>
        }
        action={<StatusRefreshButton href="/status?refresh=1" />}
      />

      <Suspense
        key={force ? "status-force" : "status-normal"}
        fallback={
          <div
            className="card flex min-h-[300px] items-center justify-center p-8"
            role="status"
            aria-live="polite"
          >
            <InlineLoader label="در حال بررسی زندهٔ وضعیت سامانه…" />
          </div>
        }
      >
        <StatusContent force={force} />
      </Suspense>
    </div>
  );
}
