import Link from "next/link";
import { Suspense } from "react";
import { BookAnalysis } from "@/components/BookAnalysis";
import { InlineLoader } from "@/components/Controls";
import { CopyButton } from "@/components/CopyButton";
import { CoverImage } from "@/components/CoverImage";
import { DescriptionCard } from "@/components/DescriptionCard";
import { DownloadButton } from "@/components/DownloadButton";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Icon, type IconName } from "@/components/Icon";
import { RecordView } from "@/components/RecordActivity";
import { RelatedBooks } from "@/components/RelatedBooks";
import {
  Breadcrumbs,
  MetadataGrid,
  type MetaEntry,
  SectionTitle,
  StateCard,
} from "@/components/ui";
import { bookKeywords } from "@/lib/ai-service";
import { TOPIC_LABELS, type TopicKey } from "@/lib/constants";
import { getBookDetail } from "@/lib/detail";
import { formatBytes, formatDate, formatNumber, truncate } from "@/lib/format";
import type { BookDetail } from "@/lib/types";

export const metadata = { title: "جزئیات کتاب" };

const MIRROR_SAFE = (href: string) => /^(https?:|magnet:|ed2k:)/i.test(href);

function Fact({
  icon,
  label,
  value,
  tone = "icon-tile-brand",
}: {
  icon: IconName;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="soft hover-lift flex items-center gap-3 p-3">
      <span className={`icon-tile size-9 rounded-xl ${tone}`}>
        <Icon name={icon} size={17} />
      </span>
      <span className="min-w-0">
        <span className="block text-[10.5px] muted">{label}</span>
        <span className="block truncate text-[13px] font-bold">{value}</span>
      </span>
    </div>
  );
}

function DetailView({ book }: { book: BookDetail }) {
  const topicLabel =
    book.topic && TOPIC_LABELS[book.topic as TopicKey]
      ? TOPIC_LABELS[book.topic as TopicKey]
      : book.topic;

  const entries: MetaEntry[] = [
    {
      label: "نویسنده(ها)",
      value: book.authors,
      icon: <Icon name="user" size={13} />,
    },
    {
      label: "مجموعه",
      value: book.series,
      icon: <Icon name="books" size={13} />,
    },
    {
      label: "ناشر",
      value: book.publisher,
      icon: <Icon name="buildings" size={13} />,
    },
    {
      label: "سال انتشار",
      value: book.year,
      icon: <Icon name="calendar" size={13} />,
    },
    {
      label: "زبان",
      value: book.language,
      icon: <Icon name="translate" size={13} />,
    },
    {
      label: "شابک",
      value: book.isbn,
      dir: "ltr",
      icon: <Icon name="barcode" size={13} />,
    },
    {
      label: "صفحات",
      value: book.pages,
      format: "number",
      icon: <Icon name="fileText" size={13} />,
    },
    {
      label: "حجم فایل",
      value: book.size,
      format: "bytes",
      icon: <Icon name="hardDrive" size={13} />,
    },
    {
      label: "فرمت",
      value: book.extension,
      dir: "ltr",
      icon: <Icon name="file" size={13} />,
    },
    {
      label: "مخزن",
      value: topicLabel,
      icon: <Icon name="database" size={13} />,
    },
    {
      label: "تاریخ افزودن",
      value: book.timeAdded,
      format: "date",
      dir: "ltr",
      icon: <Icon name="calendar" size={13} />,
    },
    {
      label: "آخرین ویرایش",
      value: book.timeModified,
      format: "date",
      dir: "ltr",
      icon: <Icon name="clock" size={13} />,
    },
    {
      label: "شناسهٔ فایل",
      value: book.id,
      format: "number",
      dir: "ltr",
      icon: <Icon name="fingerprint" size={13} />,
    },
    {
      label: "شناسهٔ لایبجن",
      value: book.libgenId,
      format: "number",
      dir: "ltr",
      icon: <Icon name="fingerprint" size={13} />,
    },
    {
      label: "MD5",
      value: book.md5,
      dir: "ltr",
      icon: <Icon name="hash" size={13} />,
    },
    {
      label: "نام فایل",
      value: book.fileName,
      dir: "ltr",
      icon: <Icon name="fileText" size={13} />,
    },
  ];

  const aiKeywords = bookKeywords(
    book.title,
    [book.series, book.publisher, book.description, book.tags, book.notes]
      .filter(Boolean)
      .join(" "),
    8,
  );

  return (
    <>
      <RecordView
        title={book.title}
        author={book.authors}
        lang={book.language}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[290px_1fr]">
        <aside className="card space-y-3.5 p-5 lg:sticky lg:top-6">
          <div className="cover-stage">
            <CoverImage
              src={book.cover}
              alt={book.title}
              priority
              className="book-frame aspect-[2/3] w-full"
            />
          </div>
          {book.md5 && <DownloadButton md5={book.md5} />}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <FavoriteButton
              item={{
                id: book.id,
                title: book.title,
                href: `/book/${book.id}`,
                cover: book.cover,
                md5: book.md5,
                authors: book.authors,
                language: book.language,
              }}
            />
            {book.md5 && <CopyButton text={book.md5} label="کپی MD5" />}
          </div>
          {book.editionId && (
            <Link
              href={`/edition/${book.editionId}`}
              className="btn btn-soft btn-sm w-full"
            >
              <Icon name="bookOpen" size={14} /> مشاهدهٔ نسخه
            </Link>
          )}
          <a
            href={`/api/detail/${book.id}`}
            target="_blank"
            rel="noreferrer"
            className="link flex items-center justify-center gap-1 text-xs"
          >
            <Icon name="arrowSquareOut" size={12} /> JSON این رکورد
          </a>
        </aside>

        <div className="min-w-0 space-y-5">
          <div className="card p-6 md:p-7">
            <div className="mb-3 flex flex-wrap gap-1.5">
              {book.extension && (
                <span className="badge badge-gold uppercase" dir="ltr">
                  {book.extension}
                </span>
              )}
              {book.language && (
                <span className="badge badge-emerald">{book.language}</span>
              )}
              {topicLabel && (
                <span className="badge badge-violet">{topicLabel}</span>
              )}
              <span className="badge badge-outline font-mono" dir="ltr">
                #{book.id}
              </span>
            </div>
            <h1 className="text-bidi mb-3 text-xl font-bold leading-9 md:text-2xl md:leading-[2.4rem]">
              {book.title}
            </h1>
            {(book.authors || book.series) && (
              <p className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm muted">
                {book.authors && (
                  <span className="flex items-center gap-1.5">
                    <Icon name="user" size={14} /> {book.authors}
                  </span>
                )}
                {book.series && (
                  <span className="flex items-center gap-1.5">
                    <Icon name="books" size={14} /> {book.series}
                  </span>
                )}
              </p>
            )}

            <div className="mb-6 grid grid-cols-2 gap-2.5 md:grid-cols-4">
              <Fact
                icon="fileText"
                label="صفحات"
                tone="icon-tile-brand"
                value={
                  book.pages && book.pages !== "0"
                    ? formatNumber(book.pages)
                    : "—"
                }
              />
              <Fact
                icon="hardDrive"
                label="حجم فایل"
                tone="icon-tile-violet"
                value={book.size ? formatBytes(book.size) : "—"}
              />
              <Fact
                icon="globe"
                label="زبان"
                tone="icon-tile-emerald"
                value={book.language || "—"}
              />
              <Fact
                icon="calendar"
                label="سال انتشار"
                tone="icon-tile-gold"
                value={book.year || "—"}
              />
            </div>

            <MetadataGrid entries={entries} />
          </div>

          <BookAnalysis
            title={book.title}
            author={book.authors}
            keywords={aiKeywords}
          />

          {book.description && (
            <DescriptionCard
              description={book.description}
              language={book.language}
            />
          )}

          {(book.tags || book.notes) && (
            <section className="card space-y-5 p-6">
              {book.tags && (
                <div>
                  <h3 className="mb-2.5 flex items-center gap-2 text-sm font-bold">
                    <Icon name="tag" size={15} className="text-brand" /> برچسب‌ها
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {book.tags
                      .split(/[,;]/)
                      .map((t) => t.trim())
                      .filter(Boolean)
                      .map((t) => (
                        <span key={t} className="badge">
                          {t}
                        </span>
                      ))}
                  </div>
                </div>
              )}
              {book.notes && (
                <div>
                  <h3 className="mb-2 text-sm font-bold">یادداشت‌ها</h3>
                  <p className="prose-fa muted">{truncate(book.notes, 2000)}</p>
                </div>
              )}
            </section>
          )}

          {book.toc && (
            <section className="card p-6">
              <SectionTitle
                title="فهرست مطالب"
                icon={<Icon name="treeStructure" size={18} />}
              />
              <div className="prose-fa muted scroll-thin max-h-80 overflow-y-auto pl-2">
                {truncate(book.toc, 6000)}
              </div>
            </section>
          )}

          {book.mirrors.length > 0 && (
            <section className="card p-6">
              <SectionTitle
                title="آینه‌ها و لینک‌ها"
                subtitle="لینک‌های ارائه‌شده توسط سایت اصلی"
                icon={<Icon name="link" size={18} />}
              />
              <div className="flex flex-wrap gap-2">
                {book.mirrors
                  .filter((m) => MIRROR_SAFE(m.href))
                  .map((m) => (
                    <a
                      key={m.href}
                      href={m.href}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-sm"
                      title={m.href}
                    >
                      <Icon name="stack" size={13} /> {m.label || "آینه"}
                    </a>
                  ))}
              </div>
            </section>
          )}

          <RelatedBooks
            currentId={book.id}
            title={book.title}
            author={book.authors}
            language={book.language}
          />

          {book.addFields.length > 0 && (
            <details className="card p-6">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold">
                <Icon name="bracketsCurly" size={15} className="text-brand" />{" "}
                فیلدهای توضیحی ({formatNumber(book.addFields.length)})
              </summary>
              <div className="table-wrap mt-4">
                <table className="data">
                  <thead>
                    <tr>
                      <th>کلید</th>
                      <th>نام فیلد</th>
                      <th>مقدار</th>
                    </tr>
                  </thead>
                  <tbody>
                    {book.addFields.map((a) => (
                      <tr key={`${a.key}-${a.value}`}>
                        <td className="text-right font-mono text-xs" dir="ltr">
                          {a.key}
                        </td>
                        <td className="text-xs">{a.name}</td>
                        <td className="break-words text-xs">{a.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          <details className="card p-6">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold">
              <Icon name="scroll" size={15} className="text-brand" /> دادهٔ خام
              API
              <span className="font-mono text-xs font-normal muted" dir="ltr">
                json.php
              </span>
            </summary>
            <pre
              className="scroll-thin mt-4 max-h-96 overflow-x-auto rounded-xl bg-surface2/70 p-4 text-[11px] leading-6"
              dir="ltr"
            >
              {JSON.stringify(book.raw, null, 2)}
            </pre>
            <div className="mt-3 flex items-center justify-between gap-2">
              <CopyButton
                text={JSON.stringify(book.raw, null, 2)}
                label="کپی JSON"
              />
              <a
                href={`/api/detail/${book.id}`}
                target="_blank"
                rel="noreferrer"
                className="badge badge-outline font-mono"
                dir="ltr"
              >
                <Icon name="fileCode" size={11} /> /api/detail/{book.id}
              </a>
            </div>
          </details>

          <div className="flex items-center justify-between text-[11px] muted">
            <span>آخرین به‌روزرسانی: {formatDate(book.timeModified, true)}</span>
            <Link href="/search" className="btn btn-sm">
              جست‌وجوی دیگر <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

async function BookDetailContent({ id }: { id: string }) {
  let book: BookDetail | null = null;
  let message = "خطای ناشناخته";
  try {
    book = await getBookDetail(id);
  } catch (error) {
    message = error instanceof Error ? error.message : message;
  }
  if (!book) {
    return (
      <StateCard
        kind="error"
        title="اطلاعات این فایل در دسترس نیست"
        message={message}
      />
    );
  }
  return <DetailView book={book} />;
}
export default async function BookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <div className="container-page py-8">
      <Breadcrumbs
        items={[
          { label: "خانه", href: "/" },
          { label: "جست‌وجو", href: "/search" },
          { label: `فایل ${formatNumber(id)}` },
        ]}
      />
      <Suspense
        fallback={
          <div
            className="card flex min-h-[320px] items-center justify-center p-8"
            role="status"
            aria-live="polite"
          >
            <InlineLoader label="در حال دریافت جزئیات کتاب…" />
          </div>
        }
      >
        <BookDetailContent id={id} />
      </Suspense>
    </div>
  );
}
