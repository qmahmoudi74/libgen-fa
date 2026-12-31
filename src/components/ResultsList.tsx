import Link from "next/link";
import { formatNumber, truncate } from "@/lib/format";
import type { ResultItem } from "@/lib/types";
import { CoverImage } from "./CoverImage";
import { type BookmarkItem, FavoriteButton } from "./FavoriteButton";
import { Icon, type IconName } from "./Icon";

function bookmarkOf(item: ResultItem): BookmarkItem {
  return {
    id: item.fileId ?? item.id,
    title: item.title,
    href: item.href,
    cover: item.cover,
    md5: item.md5,
    authors: item.authors,
    language: item.language,
  };
}

function MetaChips({ item }: { item: ResultItem }) {
  const pageCount = item.pages?.split("/")[0].trim();
  const hasPages = Boolean(pageCount && pageCount !== "0");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {item.year && (
        <span className="badge badge-outline" title="سال انتشار">
          <Icon name="calendar" size={11} /> {item.year}
        </span>
      )}
      {item.language && (
        <span className="badge badge-emerald" title="زبان">
          <Icon name="translate" size={11} /> {item.language}
        </span>
      )}
      {hasPages && (
        <span className="badge" title="تعداد صفحات">
          <Icon name="fileText" size={11} />
          <span className="num">{pageCount}</span> صفحه
        </span>
      )}
      {item.size && (
        <span className="badge" title="حجم فایل">
          <Icon name="hardDrive" size={11} /> {item.size}
        </span>
      )}
      {item.extension && (
        <span className="badge badge-gold uppercase" dir="ltr">
          {item.extension}
        </span>
      )}
      {item.popularity && (
        <span
          className="badge badge-violet"
          title="محبوبیت از Open Library API (تعداد خوانندگان و امتیازها)"
        >
          <Icon name="flame" size={11} />
          <span className="num">
            {formatNumber(
              item.popularity.wantToRead + item.popularity.alreadyRead,
            )}
          </span>{" "}
          خواننده در Open Library
        </span>
      )}
    </div>
  );
}

/** کارت کتاب برای نمایش شبکه‌ای؛ ارتفاع کارت‌ها در هر ردیف یکسان است */
export function BookCard({
  item,
  showCovers = true,
}: {
  item: ResultItem;
  showCovers?: boolean;
}) {
  const isFile = Boolean(item.fileId || item.md5 || item.extension);
  return (
    <article className="group card-flat hover-lift relative flex h-full flex-col overflow-hidden hover:border-brand/45">
      {showCovers && (
        <>
          <div className="bookmark-overlay absolute left-2 top-2 z-10">
            <FavoriteButton item={bookmarkOf(item)} />
          </div>
          <Link
            href={item.href}
            className="relative block aspect-[3/4] overflow-hidden bg-surface2"
            tabIndex={-1}
            aria-hidden="true"
          >
            <CoverImage
              src={item.cover}
              alt={item.title}
              className="book-frame h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <span className="absolute right-2 top-2 rounded-lg border border-white/10 bg-black/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-md">
              {item.extension || (isFile ? "فایل" : "رکورد")}
            </span>
            {item.popularity && (
              <span
                className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-violet/85 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md"
                title="محبوب در Open Library"
              >
                <Icon name="flame" size={10} />
                <span className="num">
                  {formatNumber(
                    item.popularity.wantToRead + item.popularity.alreadyRead,
                  )}
                </span>
              </span>
            )}
          </Link>
        </>
      )}
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <Link
          href={item.href}
          className="text-bidi line-clamp-2 min-h-[3rem] text-[13.5px] font-bold leading-6 no-underline transition-colors hover:text-brand"
          title={item.title}
        >
          {truncate(item.title, 130)}
        </Link>
        <p className="flex min-h-[1.15rem] items-center gap-1 text-[11.5px] muted line-clamp-1">
          <Icon name="user" size={12} className="shrink-0 opacity-80" />
          <span className="truncate">
            {item.authors || item.subtitle || "نویسنده نامشخص"}
          </span>
        </p>
        {item.series ? (
          <p className="line-clamp-1 text-[11px] muted">
            مجموعه: {item.series}
          </p>
        ) : (
          <p className="min-h-[1.1rem] text-[11px] muted opacity-0" aria-hidden>
            —
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-1.5 border-t divider pt-2.5">
          <div className="flex flex-wrap gap-1">
            {item.year && <span className="badge">{item.year}</span>}
            {item.language && (
              <span className="badge badge-emerald">{item.language}</span>
            )}
            {item.extension && (
              <span className="badge badge-gold" dir="ltr">
                {item.extension}
              </span>
            )}
          </div>
          {!showCovers && <FavoriteButton item={bookmarkOf(item)} />}
        </div>
      </div>
    </article>
  );
}

/** ردیف کتاب در نتایج: کاور واضح، عنوان و متادیتای آیکون‌دار */
function BookRow({
  item,
  showCovers = true,
}: {
  item: ResultItem;
  showCovers?: boolean;
}) {
  return (
    <article className="group relative flex gap-4 p-4 transition-colors hover:bg-brandsoft/35 sm:gap-5 sm:p-5">
      {showCovers && (
        <Link
          href={item.href}
          className="shrink-0 self-start"
          title={item.title}
          tabIndex={-1}
          aria-hidden="true"
        >
          <CoverImage
            src={item.cover}
            alt={item.title}
            className="book-frame h-[150px] w-[108px] sm:h-[184px] sm:w-[132px]"
          />
        </Link>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-w-0">
          <Link
            href={item.href}
            className="text-bidi line-clamp-2 text-[15px] font-bold leading-8 no-underline transition-colors group-hover:text-brand sm:text-base sm:leading-9"
            title={item.title}
          >
            {truncate(item.title, 170)}
          </Link>
          <p className="mt-1 flex min-h-[1.4rem] items-center gap-1.5 text-[12.5px] muted line-clamp-1">
            <Icon name="user" size={13} className="shrink-0 opacity-80" />
            <span className="truncate">{item.authors || "نویسنده نامشخص"}</span>
          </p>
        </div>

        {(item.publisher || item.series) && (
          <p className="mt-1 flex items-center gap-1.5 text-[11.5px] muted line-clamp-1">
            <Icon name="buildings" size={12} className="shrink-0" />
            {[item.publisher, item.series].filter(Boolean).join(" · ")}
          </p>
        )}

        <div className="mt-2.5">
          <MetaChips item={item} />
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-3">
          <span className="font-mono text-[11px] muted" dir="ltr">
            #{formatNumber(item.id)}
          </span>
          <div className="flex items-center gap-2">
            <FavoriteButton item={bookmarkOf(item)} />
            <Link href={item.href} className="btn btn-primary btn-sm">
              مشاهده و دانلود <Icon name="caretLeft" size={14} />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

const ENTITY_META: Record<string, { icon: IconName; tone: string }> = {
  a: { icon: "user", tone: "icon-tile-brand" },
  s: { icon: "bookBookmark", tone: "icon-tile-violet" },
  p: { icon: "buildings", tone: "icon-tile-gold" },
  w: { icon: "penNib", tone: "icon-tile-emerald" },
};

function EntityRow({ item }: { item: ResultItem }) {
  const meta = ENTITY_META[item.type] ?? {
    icon: "fileText" as const,
    tone: "icon-tile-brand",
  };
  return (
    <Link
      href={item.href}
      className="group flex items-center gap-4 p-4 no-underline transition-colors hover:bg-brandsoft/35"
    >
      <span className={`icon-tile size-11 shrink-0 rounded-xl ${meta.tone}`}>
        <Icon name={meta.icon} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-bidi line-clamp-1 text-[14px] font-bold leading-7 transition-colors group-hover:text-brand">
          {item.title}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] muted">
          {item.subtitle && <span>{item.subtitle}</span>}
          {item.publisher && <span>ناشر: {item.publisher}</span>}
          {item.language && <span>زبان: {item.language}</span>}
          {item.kind && <span className="badge badge-gold">{item.kind}</span>}
        </div>
      </div>
      <Icon
        name="caretLeft"
        size={18}
        className="shrink-0 muted transition-colors group-hover:text-brand"
      />
    </Link>
  );
}

export function ResultsList({
  items,
  tab,
  view = "list",
  showCovers = true,
}: {
  items: ResultItem[];
  tab: string;
  view?: string;
  showCovers?: boolean;
}) {
  if (!items.length) {
    return (
      <div className="card flex flex-col items-center justify-center p-12 text-center">
        <span className="icon-tile icon-tile-gold mb-3 size-12 rounded-2xl">
          <Icon name="fileText" size={22} />
        </span>
        <p className="mb-1 font-bold">نتیجه‌ای یافت نشد</p>
        <p className="text-sm muted">
          عبارت دیگری امتحان کن یا فیلترها را تغییر بده.
        </p>
      </div>
    );
  }

  const bookTab = tab === "f" || tab === "e";

  if (!bookTab) {
    return (
      <div className="card-flat divide-y divide-line overflow-hidden rise">
        {items.map((item) => (
          <EntityRow key={`${item.type}-${item.id}`} item={item} />
        ))}
      </div>
    );
  }

  if (view === "grid") {
    return (
      <div className="grid grid-cols-2 items-stretch gap-4 rise md:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => (
          <BookCard
            key={`${item.type}-${item.id}`}
            item={item}
            showCovers={showCovers}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="card-flat divide-y divide-line overflow-hidden rise">
      {items.map((item) => (
        <BookRow
          key={`${item.type}-${item.id}`}
          item={item}
          showCovers={showCovers}
        />
      ))}
    </div>
  );
}
