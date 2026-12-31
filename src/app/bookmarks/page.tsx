"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CoverImage } from "@/components/CoverImage";
import { Icon } from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { Tooltip } from "@/components/Tooltip";
import { PageHeader, StateCard } from "@/components/ui";
import {
  parseBookmarks,
  readBookmarks,
  useBookmarksRaw,
  writeBookmarks,
} from "@/lib/client-store";

export default function BookmarksPage() {
  const raw = useBookmarksRaw();
  const items = useMemo(() => parseBookmarks(raw), [raw]);
  const toast = useToast();

  function remove(id: string) {
    const next = readBookmarks().filter((item) => item.id !== id);
    writeBookmarks(next);
    toast({ kind: "info", title: "نشانک حذف شد" });
  }

  function clearAll() {
    writeBookmarks([]);
    toast({ kind: "info", title: "همهٔ نشانک‌ها پاک شدند" });
  }

  return (
    <div className="container-page py-8">
      <PageHeader
        eyebrow="ذخیره‌شده در همین مرورگر"
        icon={<Icon name="bookmark" size={21} />}
        title="نشانک‌های من"
        description="کتاب‌هایی که با دکمهٔ نشانک ذخیره کرده‌ای؛ این فهرست فقط روی همین دستگاه نگه داشته می‌شود و به پروفایل پیشنهادهای تو هم کمک می‌کند."
        action={
          items.length > 0 ? (
            <Tooltip content="حذف همهٔ کتاب‌های ذخیره‌شده">
              <button
                type="button"
                onClick={clearAll}
                className="btn btn-sm btn-danger"
              >
                <Icon name="trash" size={14} /> پاک کردن همه
              </button>
            </Tooltip>
          ) : undefined
        }
      />

      {!items.length ? (
        <StateCard
          kind="empty"
          title="هنوز نشانکی نداری"
          message="از دکمهٔ نشانک کنار نتایج جست‌وجو یا صفحهٔ جزئیات کتاب استفاده کن تا کتاب‌ها این‌جا ظاهر شوند."
          action={
            <Link href="/search" className="btn btn-primary btn-sm">
              <Icon name="search" size={14} /> رفتن به جست‌وجو
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="badge badge-gold num">
              {items.length} کتاب ذخیره‌شده
            </span>
            <span className="badge badge-outline">
              فقط در حافظهٔ محلی مرورگر
            </span>
          </div>
          <div className="grid grid-cols-2 items-stretch gap-4 md:grid-cols-3 xl:grid-cols-4 rise">
            {items.map((item) => (
              <article
                key={item.id}
                className="group card-flat hover-lift flex h-full flex-col overflow-hidden hover:border-gold/45"
              >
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
                  <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                    <Icon name="bookmark" size={10} className="text-gold" />{" "}
                    نشانک
                  </span>
                </Link>
                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <Link
                    href={item.href}
                    className="text-bidi line-clamp-2 min-h-[3rem] text-[13px] font-bold leading-6 no-underline transition-colors hover:text-brand"
                    title={item.title}
                  >
                    {item.title}
                  </Link>
                  <div className="mt-auto flex items-center justify-between gap-2 border-t divider pt-2.5">
                    <span className="font-mono text-[10px] muted" dir="ltr">
                      #{item.id}
                    </span>
                    <Tooltip content="حذف از نشانک‌ها">
                      <button
                        type="button"
                        onClick={() => remove(item.id)}
                        className="btn btn-ghost btn-sm text-rose"
                      >
                        <Icon name="trash" size={13} /> حذف
                      </button>
                    </Tooltip>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      <div className="mt-8 flex flex-wrap gap-2">
        <Link href="/search" className="btn btn-sm">
          <Icon name="arrowLeft" size={14} /> بازگشت به جست‌وجو
        </Link>
        <Link href="/for-you" className="btn btn-sm btn-violet">
          دیدن پیشنهادهای هوشمند
        </Link>
      </div>
    </div>
  );
}
