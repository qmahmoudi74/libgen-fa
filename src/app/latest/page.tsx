import Link from "next/link";
import { Suspense } from "react";
import { InlineLoader } from "@/components/Controls";
import { Icon, type IconName } from "@/components/Icon";
import { Pagination } from "@/components/Pagination";
import { ResultsList } from "@/components/ResultsList";
import { TabsNav } from "@/components/TabsNav";
import { PageHeader, SectionTitle, StateCard } from "@/components/ui";
import {
  isObject,
  OBJECT_LABELS,
  type ObjectKey,
  type OrderMode,
} from "@/lib/constants";
import { formatDate, formatNumber } from "@/lib/format";
import { fetchJsonApi } from "@/lib/json-api";
import { parseSearchOptions } from "@/lib/parse-search";
import { getLatestBooks } from "@/lib/rss";
import { search } from "@/lib/search";
import type {
  JsonResponse,
  ResultItem,
  RssBook,
  SearchResult,
} from "@/lib/types";
import { safe } from "@/lib/upstream";

export const metadata = { title: "تازه‌ها و تغییرات" };
export const dynamic = "force-dynamic";

type ViewKey = "rss" | "library" | "modified";
type RawParams = Record<string, string | string[] | undefined>;

const VIEWS: Array<{
  key: ViewKey;
  label: string;
  desc: string;
  icon: IconName;
  tone: string;
  activeTone: string;
}> = [
  {
    key: "rss",
    label: "فید تازه‌ها",
    desc: "آخرین فایل‌های اضافه‌شده در فید RSS رسمی همراه با جلد",
    icon: "rss",
    tone: "icon-tile-emerald",
    activeTone: "border-emerald/50",
  },
  {
    key: "library",
    label: "آخرین ورودی‌های کتابخانه",
    desc: "تازه‌ترین فایل‌ها و رکوردها از جست‌وجوی زندهٔ index.php",
    icon: "stack",
    tone: "icon-tile-brand",
    activeTone: "border-brand/55",
  },
  {
    key: "modified",
    label: "آخرین ویرایش‌ها",
    desc: "رکوردهایی که به‌تازگی اصلاح شده‌اند (json.php)",
    icon: "pencilLine",
    tone: "icon-tile-gold",
    activeTone: "border-gold/55",
  },
];

function rssToItem(book: RssBook): ResultItem {
  return {
    type: "f",
    id: book.id,
    title: book.title,
    authors: book.authors,
    series: book.series,
    publisher: book.publisher,
    year: book.year,
    language: book.language,
    size: book.size,
    extension: book.extension,
    md5: book.md5,
    cover: book.cover,
    mirrors: [],
    href: `/book/${book.id}`,
  };
}

function paramsFromRaw(raw: RawParams): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    } else if (value !== undefined) {
      params.set(key, value);
    }
  }
  return params;
}

function isoDay(offset: number) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

export default async function LatestPage({
  searchParams,
}: {
  searchParams: Promise<RawParams>;
}) {
  const params = paramsFromRaw(await searchParams);
  const requestedView = params.get("view");
  const view: ViewKey =
    requestedView === "library" || requestedView === "modified"
      ? requestedView
      : "rss";
  const page = Math.min(80, Math.max(1, Number(params.get("page")) || 1));

  return (
    <div className="container-page py-8">
      <PageHeader
        eyebrow="به‌روزرسانی زنده"
        icon={<Icon name="history" size={21} />}
        title="تازه‌ها و تغییرات"
        description="همهٔ ورودی‌های تازه در یک صفحه: فید رسمی RSS برای تازه‌های همراه با جلد، جست‌وجوی زندهٔ آخرین ورودی‌های کتابخانه و گزارش آخرین ویرایش‌های ثبت‌شده."
        action={
          <Link href="/status" className="btn btn-sm btn-outline">
            <Icon name="clock" size={14} /> وضعیت به‌روزرسانی
          </Link>
        }
      />

      <nav className="mb-6 grid gap-3 sm:grid-cols-3" aria-label="نوع نمایش">
        {VIEWS.map((meta) => {
          const active = view === meta.key;
          const href =
            meta.key === "library"
              ? "/latest?view=library"
              : meta.key === "modified"
                ? "/latest?view=modified"
                : "/latest";
          return (
            <Link
              key={meta.key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`card-flat hover-lift group flex items-start gap-3 p-4 no-underline ${
                active ? `${meta.activeTone} ring-2 ring-brand/10` : ""
              }`}
            >
              <span className={`icon-tile size-10 rounded-xl ${meta.tone}`}>
                <Icon name={meta.icon} size={19} />
              </span>
              <span className="min-w-0">
                <span
                  className={`block text-sm font-bold ${active ? "text-ink" : "group-hover:text-brand"}`}
                >
                  {meta.label}
                </span>
                <span className="mt-0.5 block text-[11px] leading-5 muted">
                  {meta.desc}
                </span>
              </span>
            </Link>
          );
        })}
      </nav>

      <Suspense
        key={`${view}-${page}-${params.get("curtab") ?? ""}-${params.get("timefirst") ?? ""}-${params.get("timelast") ?? ""}`}
        fallback={
          <div
            className="card flex min-h-[320px] items-center justify-center p-8"
            role="status"
            aria-live="polite"
          >
            <InlineLoader
              label={
                view === "modified"
                  ? "در حال دریافت آخرین ویرایش‌ها از json.php…"
                  : view === "library"
                    ? "در حال دریافت آخرین ورودی‌های کتابخانه…"
                    : "در حال دریافت فید تازه‌ها…"
              }
            />
          </div>
        }
      >
        {view === "rss" && <RssView page={page} />}
        {view === "library" && <LibraryView params={params} page={page} />}
        {view === "modified" && (
          <ModifiedView
            timefirst={params.get("timefirst") || isoDay(-7)}
            timelast={params.get("timelast") || isoDay(1)}
          />
        )}
      </Suspense>
    </div>
  );
}

async function RssView({ page }: { page: number }) {
  const books = await safe(getLatestBooks(page, 24), [] as RssBook[]);
  const items = books.map(rssToItem);
  return (
    <section>
      <SectionTitle
        icon={<Icon name="rss" size={18} />}
        eyebrow="فید RSS رسمی"
        title="تازه‌ترین کتاب‌ها"
        subtitle="آخرین فایل‌های اضافه‌شده به لایبجن، مستقیم از فید RSS رسمی؛ همراه با جلد کتاب‌ها."
        action={
          <a
            href="/api/latest?limit=50"
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm btn-soft font-mono"
            dir="ltr"
          >
            /api/latest
          </a>
        }
      />
      {items.length ? (
        <ResultsList items={items} tab="f" view="grid" />
      ) : (
        <StateCard
          kind="empty"
          title="فید در دسترس نیست"
          message="سرور لایبجن موقتاً پاسخ نمی‌دهد؛ کمی بعد دوباره سر بزن."
        />
      )}

      <div className="mt-8 flex items-center justify-center gap-3">
        {page > 1 ? (
          <Link
            href={page - 1 > 1 ? `/latest?page=${page - 1}` : "/latest"}
            className="btn btn-sm"
          >
            <Icon name="arrowRight" size={14} /> صفحهٔ قبل
          </Link>
        ) : (
          <span
            className="btn btn-sm pointer-events-none opacity-40"
            aria-disabled="true"
          >
            <Icon name="arrowRight" size={14} /> صفحهٔ قبل
          </span>
        )}
        <span className="num rounded-xl border border-line bg-surface2 px-4 py-1.5 text-xs font-bold">
          صفحه {formatNumber(page)}
        </span>
        {items.length > 0 ? (
          <Link href={`/latest?page=${page + 1}`} className="btn btn-sm">
            صفحهٔ بعد <Icon name="arrowLeft" size={14} />
          </Link>
        ) : (
          <span
            className="btn btn-sm pointer-events-none opacity-40"
            aria-disabled="true"
          >
            صفحهٔ بعد <Icon name="arrowLeft" size={14} />
          </span>
        )}
      </div>
    </section>
  );
}

async function LibraryView({
  params,
  page,
}: {
  params: URLSearchParams;
  page: number;
}) {
  const requestedTab = params.get("curtab");
  const curtab: ObjectKey = isObject(requestedTab) ? requestedTab : "f";
  const req = curtab === "f" ? "fmode:last" : "mode:last";
  const baseOptions = parseSearchOptions(new URLSearchParams());
  const options = {
    ...baseOptions,
    req,
    curtab,
    page,
    order: undefined,
    ordermode: undefined as OrderMode | undefined,
  };

  let result: SearchResult | null = null;
  let message = "خطای ناشناخته";
  try {
    result = await search(options);
  } catch (error) {
    message = error instanceof Error ? error.message : message;
  }

  const tabPreserve = "view=library";
  const pagePreserve =
    curtab === "f" ? "view=library" : `view=library&curtab=${curtab}`;

  return (
    <section>
      <SectionTitle
        icon={<Icon name="stack" size={18} />}
        eyebrow="جست‌وجوی زنده"
        title="آخرین ورودی‌های کتابخانه"
        subtitle="خروجی مستقیم index.php با جست‌وجوی آخرین فایل‌ها (fmode:last) یا آخرین رکوردها (mode:last)."
      />

      <TabsNav
        active={result?.tab ?? curtab}
        counts={result?.counts ?? {}}
        preserve={tabPreserve}
        basePath="/latest"
      />

      {!result ? (
        <div className="mt-5">
          <StateCard
            kind="error"
            title="دریافت آخرین ورودی‌ها ناموفق بود"
            message={message}
          />
        </div>
      ) : (
        <div className="mt-5">
          <p className="mb-3 flex flex-wrap items-center gap-2 text-[11px] muted">
            <span className="badge badge-brand">
              <Icon name="bookOpen" size={11} /> {OBJECT_LABELS[result.tab]}
            </span>
            <span className="num">
              {formatNumber(result.total)} رکورد ·{" "}
              {formatNumber(result.items.length)} مورد در این صفحه
            </span>
          </p>
          <ResultsList items={result.items} tab={result.tab} view="list" />
          <Pagination
            page={result.page}
            pages={result.pages}
            preserve={pagePreserve}
            basePath="/latest"
          />
        </div>
      )}
    </section>
  );
}

async function ModifiedView({
  timefirst,
  timelast,
}: {
  timefirst: string;
  timelast: string;
}) {
  const data = await safe(
    fetchJsonApi({
      object: "e",
      mode: "modified",
      timefirst,
      timelast,
      fields: "title,time_last_modified",
      limit1: "100",
    }),
    {} as JsonResponse,
  );
  const rows = (
    Array.isArray(data)
      ? []
      : Object.entries(data).filter(([, record]) => typeof record === "object")
  ).sort(([, a], [, b]) => {
    const aDate = String(
      (a as Record<string, unknown>).time_last_modified ?? "",
    );
    const bDate = String(
      (b as Record<string, unknown>).time_last_modified ?? "",
    );
    return bDate.localeCompare(aDate);
  });

  return (
    <section>
      <SectionTitle
        icon={<Icon name="pencilLine" size={18} />}
        eyebrow="json.php · mode=modified"
        title="آخرین ویرایش‌ها"
        subtitle="رکوردهای نسخه (Edition) که در بازهٔ انتخابی اصلاح شده‌اند؛ ۱۰۰ مورد آخر از API رسمی."
      />

      <form
        method="get"
        action="/latest"
        className="card mb-6 flex flex-wrap items-end gap-4 p-4"
      >
        <input type="hidden" name="view" value="modified" />
        <label className="min-w-40 flex-1 text-xs">
          <span className="field-label">از تاریخ</span>
          <input
            type="date"
            name="timefirst"
            defaultValue={timefirst}
            className="input input-sm"
            dir="ltr"
          />
        </label>
        <label className="min-w-40 flex-1 text-xs">
          <span className="field-label">تا تاریخ</span>
          <input
            type="date"
            name="timelast"
            defaultValue={timelast}
            className="input input-sm"
            dir="ltr"
          />
        </label>
        <button type="submit" className="btn btn-primary btn-sm">
          <Icon name="calendar" size={14} /> اعمال بازهٔ زمانی
        </button>
      </form>

      {rows.length ? (
        <div className="card-flat divide-y divide-line overflow-hidden">
          {rows.map(([id, record]) => {
            const title = String(
              (record as Record<string, unknown>).title ||
                `نسخهٔ ${formatNumber(id)}`,
            );
            const date = String(
              (record as Record<string, unknown>).time_last_modified ?? "",
            );
            return (
              <div
                key={id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-brandsoft/35"
              >
                <Link
                  href={`/edition/${id}`}
                  className="group flex min-w-0 flex-1 items-center gap-3 no-underline"
                >
                  <span className="icon-tile icon-tile-gold size-8 rounded-lg">
                    <Icon name="bookOpen" size={15} />
                  </span>
                  <span className="min-w-0">
                    <span className="text-bidi block truncate text-[13px] font-semibold transition-colors group-hover:text-brand">
                      {title}
                    </span>
                    <span
                      className="num block font-mono text-[10px] muted"
                      dir="ltr"
                    >
                      #{id}
                    </span>
                  </span>
                </Link>
                <span className="badge badge-outline num">
                  {date ? formatDate(date, true) : "—"}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <StateCard
          kind="empty"
          title="رکوردی در این بازه یافت نشد"
          message="بازهٔ تاریخ را بزرگ‌تر کن یا از فید تازه‌ها و آخرین ورودی‌های کتابخانه استفاده کن."
        />
      )}
    </section>
  );
}
