import Link from "next/link";
import { Suspense } from "react";
import { InlineLoader } from "@/components/Controls";
import { ForYouSection } from "@/components/ForYouSection";
import { Icon } from "@/components/Icon";
import { BookCard } from "@/components/ResultsList";
import { SearchBox } from "@/components/SearchBox";
import { SmartAssistant } from "@/components/SmartAssistant";
import { SectionTitle } from "@/components/ui";
import { getAiModelStatus } from "@/lib/ai-server";
import { formatNumber } from "@/lib/format";
import { mirrorDiagnostics } from "@/lib/mirrors";
import { getLatestBooks } from "@/lib/rss";
import type { ResultItem, RssBook } from "@/lib/types";
import { safe } from "@/lib/upstream";

// صفحهٔ خانه وابسته به فید زنده است؛ در بیلد پررندر نمی‌شود تا کندی بالادستی بیلد را قفل نکند.
export const dynamic = "force-dynamic";

function toItem(book: RssBook): ResultItem {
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

async function MirrorBadge() {
  const diagnostics = await safe(mirrorDiagnostics(), null);
  if (!diagnostics?.sourceOk) {
    return (
      <span className="badge badge-gold">
        <Icon name="globe" size={12} /> وضعیت دامنه‌ها نامشخص است
      </span>
    );
  }
  return (
    <span className="badge badge-emerald">
      <Icon name="globe" size={12} /> {formatNumber(diagnostics.liveCount)} از{" "}
      {formatNumber(diagnostics.totalCount)} دامنه آنلاین
    </span>
  );
}

async function LatestSection() {
  const latest = await safe(getLatestBooks(1, 8), [] as RssBook[]);
  if (!latest.length) {
    return (
      <div className="card p-10 text-center text-sm muted">
        فید تازه‌ها اکنون در دسترس نیست؛ کمی بعد دوباره سر بزن.
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 items-stretch gap-4 md:grid-cols-3 xl:grid-cols-4">
      {latest.map((book) => (
        <BookCard key={book.md5 || book.id} item={toItem(book)} />
      ))}
    </div>
  );
}

function LatestFallback() {
  return (
    <div
      className="card flex min-h-[300px] items-center justify-center p-8"
      role="status"
      aria-live="polite"
    >
      <InlineLoader label="در حال دریافت تازه‌ترین کتاب‌ها از فید رسمی…" />
    </div>
  );
}

/** صفحهٔ خانه: پوسته و بخش‌های هوشمند فوراً رندر می‌شوند و فید تازه‌ها به‌صورت استریم می‌آید */
export default function HomePage() {
  const ai = getAiModelStatus();
  const aiReady = ai.state === "ready";

  return (
    <div className="container-page space-y-8 py-8">
      {/* هدر صفحه */}
      <section className="flex flex-wrap items-end justify-between gap-6">
        <div className="max-w-2xl">
          <span className="eyebrow mb-3">
            <Icon name="sparkle" size={12} /> نسخهٔ فارسی Library Genesis
          </span>
          <h1 className="text-3xl font-bold leading-[1.6] tracking-tight md:text-[40px]">
            کتاب بعدی‌ات را{" "}
            <span className="mx-1 bg-gradient-to-l from-brand via-violet to-emerald bg-clip-text text-transparent">
              همین‌جا
            </span>{" "}
            پیدا کن
          </h1>
          <p className="mt-2 text-[13px] leading-8 muted">
            جست‌وجو در میلیون‌ها کتاب، مقاله، مجله و کمیک از داده‌های رسمی لایبجن؛
            سریع، تمیز، راست‌به‌چپ و همراه با پیشنهادهای هوشمند.
          </p>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <Suspense
              fallback={
                <span className="badge badge-outline">
                  <Icon name="globe" size={12} /> بررسی زندهٔ دامنه‌ها…
                </span>
              }
            >
              <MirrorBadge />
            </Suspense>
            <span
              className={`badge ${aiReady ? "badge-violet" : "badge-gold"}`}
              title={ai.model}
            >
              <Icon name="cpu" size={12} />
              {aiReady
                ? `مدل معنایی سرور آماده است (${ai.dim} بعد)`
                : "مدل معنایی در حال آماده‌سازی است"}
            </span>
            <span className="badge badge-outline">
              <Icon name="shieldCheck" size={12} /> بدون تبلیغ و ردیاب
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/search" className="btn btn-primary">
            <Icon name="search" size={15} /> جست‌وجوی پیشرفته
          </Link>
          <Link href="/for-you" className="btn btn-violet">
            <Icon name="brain" size={15} /> پیشنهادهای من
          </Link>
          <Link href="/latest" className="btn btn-outline">
            <Icon name="stack" size={15} /> تازه‌ها
          </Link>
        </div>
      </section>

      {/* کارت جست‌وجو: منوی فیلتر سریع باید بتواند از کادر بیرون بزند، پس برش فقط روی پس‌زمینه است */}
      <section className="card relative p-5 md:p-6">
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
          aria-hidden="true"
        >
          <div className="hero-pattern absolute inset-0" />
        </div>
        <div className="relative z-10">
          <SearchBox withFilters />
        </div>
      </section>

      {/* دستیار هوشمند + پیشنهاد شخصی */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <SmartAssistant />
        <ForYouSection variant="home" />
      </section>

      {/* تازه‌ترین کتاب‌ها */}
      <section>
        <SectionTitle
          icon={<Icon name="stack" size={19} />}
          eyebrow="تازه‌ها"
          title="تازه‌ترین کتاب‌ها"
          subtitle="آخرین فایل‌های اضافه‌شده در فید رسمی لایبجن"
          action={
            <Link href="/latest" className="btn btn-soft btn-sm">
              همهٔ تازه‌ها <Icon name="arrowLeft" size={14} />
            </Link>
          }
        />
        <Suspense fallback={<LatestFallback />}>
          <LatestSection />
        </Suspense>
      </section>
    </div>
  );
}
