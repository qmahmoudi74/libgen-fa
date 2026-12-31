import Link from "next/link";
import { Suspense } from "react";
import { InlineLoader } from "@/components/Controls";
import { FiltersPanel } from "@/components/FiltersPanel";
import { Icon } from "@/components/Icon";
import { Pagination } from "@/components/Pagination";
import { QueryInsights } from "@/components/QueryInsights";
import { RecordSearch } from "@/components/RecordActivity";
import { ResultsList } from "@/components/ResultsList";
import { ResultsToolbar } from "@/components/ResultsToolbar";
import { SearchBox } from "@/components/SearchBox";
import { TabsNav } from "@/components/TabsNav";
import { Breadcrumbs, PageHeader, StateCard } from "@/components/ui";
import {
  extFilterLabel,
  fsizeFilterLabel,
  langFilterLabel,
  OBJECT_LABELS,
} from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import { parseSearchOptions } from "@/lib/parse-search";
import { search } from "@/lib/search";
import type { SearchOptions, SearchResult } from "@/lib/types";

export const metadata = { title: "جست‌وجو" };

type RawParams = Record<string, string | string[] | undefined>;

function toParams(raw: RawParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value))
      for (const item of value) params.append(key, item);
    else if (value !== undefined) params.set(key, value);
  }
  return params;
}

/** فیلترهای کنار صفحه در دسکتاپ (اسکرول مستقل) و کشوی فشرده در موبایل */
function FiltersColumn({
  preserve,
  tab,
  activeCount,
}: {
  preserve: string;
  tab: string;
  activeCount: number;
}) {
  return (
    <>
      <aside className="scroll-thin sticky top-6 hidden max-h-[calc(100vh-3rem)] overflow-y-auto overscroll-contain rounded-2xl lg:block">
        <FiltersPanel preserve={preserve} tab={tab} />
      </aside>
      <details className="mb-4 lg:hidden">
        <summary className="btn w-full !justify-between">
          <span className="flex items-center gap-2">
            <Icon name="sliders" size={15} className="text-brand" />
            فیلترها: زبان، فایل، سال، حجم، نویسنده، ناشر
            {activeCount > 0 && (
              <span className="badge badge-sm badge-brand num">
                {formatNumber(activeCount)}
              </span>
            )}
          </span>
          <Icon name="caretDown" size={15} className="muted" />
        </summary>
        <div className="mt-2.5">
          <FiltersPanel preserve={preserve} tab={tab} />
        </div>
      </details>
    </>
  );
}

function quickFilterCount(options: SearchOptions) {
  return [
    options.lang,
    options.ext,
    options.year,
    options.fsize,
    options.author,
    options.publisher,
  ].filter(Boolean).length;
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<RawParams>;
}) {
  const params = toParams(await searchParams);
  const preserve = params.toString();
  const options = parseSearchOptions(params);
  const view = params.get("view") === "grid" ? "grid" : "list";
  const retryParams = new URLSearchParams(preserve);
  retryParams.delete("page");

  return (
    <div className="container-page py-8">
      <Breadcrumbs
        items={[{ label: "کتابخانه", href: "/" }, { label: "جست‌وجو" }]}
      />

      <PageHeader
        eyebrow="کاوش در آرشیو"
        icon={<Icon name="search" size={20} />}
        title="جست‌وجو در کتابخانه"
        description="در میلیون‌ها کتاب، مقاله، مجله و کمیک بگرد؛ نتایج مستقیم از موتور جست‌وجوی رسمی لایبجن می‌آید و فیلترها و مرتب‌سازی روی همان درخواست اعمال می‌شوند."
      />

      <section className="card relative mb-6 overflow-hidden p-4 md:p-5">
        <div
          className="hero-pattern pointer-events-none absolute inset-0 opacity-80"
          aria-hidden="true"
        />
        <div className="relative">
          <SearchBox
            initialValue={options.req}
            preserve={preserve}
            suggestions={false}
            compact
          />
          {options.req && (
            <QueryInsights query={options.req} preserve={preserve} />
          )}
        </div>
      </section>

      {!options.req ? (
        <div className="grid items-start gap-6 lg:grid-cols-[272px_1fr]">
          <FiltersColumn
            preserve={preserve}
            tab={options.curtab}
            activeCount={quickFilterCount(options)}
          />
          <div className="min-w-0">
            <StateCard
              kind="empty"
              title="آمادهٔ جست‌وجو"
              message="اول زبان، نوع فایل، سال انتشار (میلادی)، حجم، نویسنده یا ناشر را از فیلترها انتخاب کن و بعد عبارتت را در کادر بالا بنویس؛ فیلترها با همان موتور جست‌وجوی گوگل‌مود لایبجن اعمال می‌شوند. اگر عبارتت فارسی باشد، مدل معنایی مفاهیم مرتبط را هم پیشنهاد می‌دهد."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href="/latest" className="btn btn-soft btn-sm">
                    دیدن تازه‌ها
                  </Link>
                  <Link href="/for-you" className="btn btn-violet btn-sm">
                    پیشنهادهای من
                  </Link>
                </div>
              }
            />
          </div>
        </div>
      ) : (
        <Suspense
          key={`${preserve}|${view}`}
          fallback={
            <div className="grid items-start gap-6 lg:grid-cols-[272px_1fr]">
              <FiltersColumn
                preserve={preserve}
                tab={options.curtab}
                activeCount={
                  quickFilterCount(options) + (options.covers === false ? 1 : 0)
                }
              />
              <div
                className="card flex min-h-[360px] items-center justify-center p-8"
                role="status"
                aria-live="polite"
              >
                <InlineLoader label="در حال جست‌وجو در آرشیو لایبجن…" />
              </div>
            </div>
          }
        >
          <SearchResults
            options={options}
            preserve={preserve}
            view={view}
            retryQuery={retryParams.toString()}
          />
        </Suspense>
      )}
    </div>
  );
}

async function SearchResults({
  options,
  preserve,
  view,
  retryQuery,
}: {
  options: SearchOptions;
  preserve: string;
  view: "grid" | "list";
  retryQuery: string;
}) {
  let result: SearchResult | null = null;
  let errorMessage = "";
  try {
    result = await search(options);
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "خطای ناشناخته";
  }

  if (errorMessage || !result) {
    return (
      <StateCard
        kind="error"
        title="خطا در دریافت نتایج"
        message={`${errorMessage || "خطای ناشناخته"} — ممکن است بالادست موقتاً کند یا در دسترس نباشد؛ وضعیت دامنه‌ها را ببین یا دوباره تلاش کن.`}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link
              href={`/search?${retryQuery}`}
              className="btn btn-primary btn-sm"
            >
              تلاش دوباره
            </Link>
            <Link href="/status" className="btn btn-sm">
              وضعیت سامانه
            </Link>
          </div>
        }
      />
    );
  }

  const activeChips = [
    options.lang
      ? {
          key: "lang",
          label: `زبان: ${langFilterLabel(options.lang) ?? options.lang}`,
        }
      : null,
    options.curtab === "f" && options.ext
      ? {
          key: "ext",
          label: `نوع فایل: ${extFilterLabel(options.ext) ?? options.ext}`,
        }
      : null,
    options.year ? { key: "year", label: `سال انتشار: ${options.year}` } : null,
    options.curtab === "f" && options.fsize
      ? {
          key: "fsize",
          label: `حجم: ${fsizeFilterLabel(options.fsize) ?? options.fsize}`,
        }
      : null,
    options.author
      ? { key: "author", label: `نویسنده: ${options.author}` }
      : null,
    options.publisher
      ? { key: "publisher", label: `ناشر: ${options.publisher}` }
      : null,
    options.covers === false
      ? { key: "covers", label: "نمایش کاور: خاموش" }
      : null,
  ].filter((chip): chip is { key: string; label: string } => chip !== null);
  const clearedParams = new URLSearchParams(preserve);
  clearedParams.delete("lang");
  clearedParams.delete("ext");
  clearedParams.delete("year");
  clearedParams.delete("fsize");
  clearedParams.delete("author");
  clearedParams.delete("publisher");
  clearedParams.delete("covers");
  clearedParams.delete("page");

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[272px_1fr]">
      <RecordSearch query={result.query} />
      <FiltersColumn
        preserve={preserve}
        tab={result.tab}
        activeCount={activeChips.length}
      />

      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] muted">نتایج جست‌وجو برای</p>
            <h2 className="text-bidi break-words text-xl font-bold leading-9">
              «{result.query}»
              <span className="mr-2 text-sm font-medium muted">
                در {OBJECT_LABELS[result.tab]}
              </span>
            </h2>
            {activeChips.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] muted">فیلترهای فعال:</span>
                {activeChips.map((chip) => {
                  const next = new URLSearchParams(preserve);
                  next.delete(chip.key);
                  next.delete("page");
                  return (
                    <Link
                      key={chip.key}
                      href={`/search?${next.toString()}`}
                      className="chip chip-xs chip-emerald"
                      title="حذف این فیلتر"
                    >
                      {chip.label}
                      <Icon name="x" size={10} />
                    </Link>
                  );
                })}
                <Link
                  href={
                    clearedParams.toString()
                      ? `/search?${clearedParams.toString()}`
                      : "/search"
                  }
                  className="link text-[11px]"
                >
                  حذف همهٔ فیلترها
                </Link>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="badge badge-brand">
              <Icon name="database" size={11} />
              <span className="num">{formatNumber(result.total)}</span> نتیجه
            </span>
            <span className="badge badge-emerald">
              <Icon name="eye" size={11} />
              <span className="num">{formatNumber(result.maxResults)}</span>{" "}
              قابل مشاهده
            </span>
            <span className="badge badge-violet">
              <Icon name="list" size={11} />
              <span className="num">{formatNumber(result.items.length)}</span>{" "}
              در این صفحه
            </span>
            <span className="badge">
              <Icon name="stack" size={11} />
              صفحه <span className="num">{formatNumber(result.page)}</span> از{" "}
              <span className="num">{formatNumber(result.pages)}</span>
            </span>
          </div>
        </div>

        <TabsNav
          active={result.tab}
          counts={result.counts}
          preserve={preserve}
        />

        <div className="mt-4">
          <ResultsToolbar preserve={preserve} tab={result.tab} view={view} />
          <ResultsList
            items={result.items}
            tab={result.tab}
            view={view}
            showCovers={options.covers !== false}
          />
          <Pagination
            page={result.page}
            pages={result.pages}
            preserve={preserve}
          />

          {result.jsonIds.length > 0 && (
            <div className="card-flat mt-7 flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
              <p className="flex items-center gap-2 leading-6 muted">
                <span className="icon-tile icon-tile-gold size-8 rounded-lg">
                  <Icon name="fileCode" size={15} />
                </span>
                <span>
                  <span className="num">
                    {formatNumber(result.jsonIds.length)}
                  </span>{" "}
                  شناسه برای دریافت اطلاعات ساختاریافته از API رسمی (
                  <span dir="ltr" className="font-mono">
                    json.php
                  </span>
                  ) آماده است.
                </span>
              </p>
              <Link
                href={`/api/json?object=${result.tab}&ids=${result.jsonIds.slice(0, 25).join(",")}&addkeys=101,996`}
                target="_blank"
                className="btn btn-sm btn-soft font-mono"
                dir="ltr"
              >
                JSON نمونه
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
