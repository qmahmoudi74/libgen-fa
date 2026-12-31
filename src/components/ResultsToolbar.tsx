"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ButtonSpinner } from "./Controls";
import { Icon } from "./Icon";
import { Select, type SelectOption } from "./Select";
import { Tooltip } from "./Tooltip";

const BASE_OPTIONS: Record<string, SelectOption[]> = {
  f: [
    { value: "", label: "پیش‌فرض (مرتبط‌ترین)" },
    {
      value: "popular",
      label: "محبوب‌ترین (Open Library)",
      hint: "بر اساس خوانندگان و امتیازهای Open Library API",
    },
    { value: "title", label: "عنوان" },
    { value: "author", label: "نویسنده" },
    { value: "publisher", label: "ناشر" },
    { value: "year", label: "سال انتشار" },
    { value: "time_added", label: "تاریخ افزودن" },
    { value: "filesize", label: "حجم فایل" },
    { value: "extension", label: "پسوند" },
    { value: "f_id", label: "شناسه فایل" },
  ],
  e: [
    { value: "", label: "پیش‌فرض (مرتبط‌ترین)" },
    {
      value: "popular",
      label: "محبوب‌ترین (Open Library)",
      hint: "بر اساس خوانندگان و امتیازهای Open Library API",
    },
    { value: "title", label: "عنوان" },
    { value: "author", label: "نویسنده" },
    { value: "publisher", label: "ناشر" },
    { value: "year", label: "سال انتشار" },
    { value: "time_added", label: "تاریخ افزودن" },
    { value: "e_id", label: "شناسه نسخه" },
  ],
  default: [
    { value: "", label: "پیش‌فرض (مرتبط‌ترین)" },
    { value: "title", label: "عنوان" },
    { value: "time_added", label: "تاریخ افزودن" },
  ],
};

export function ResultsToolbar({
  preserve,
  basePath = "/search",
  tab,
  view = "list",
}: {
  preserve: string;
  basePath?: string;
  tab: string;
  view?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const params = new URLSearchParams(preserve);
  const order = params.get("order") ?? "";
  const ordermode = params.get("ordermode") === "asc" ? "asc" : "desc";
  const options = BASE_OPTIONS[tab] ?? BASE_OPTIONS.default;
  const bookTab = tab === "f" || tab === "e";
  const isPopular = order === "popular";

  function push(next: URLSearchParams) {
    next.delete("page");
    window.dispatchEvent(new Event("libgen:nav-start"));
    startTransition(() => {
      router.push(`${basePath}?${next.toString()}`);
    });
  }

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(preserve);
    if (value) next.set(key, value);
    else next.delete(key);
    push(next);
  }

  function changeOrder(value: string) {
    const next = new URLSearchParams(preserve);
    if (value) {
      next.set("order", value);
      // محبوب‌ترین به‌صورت پیش‌فرض نزولی (بیشترین اول) است
      if (value === "popular") next.set("ordermode", "desc");
      else if (!next.get("ordermode")) next.set("ordermode", "asc");
    } else {
      next.delete("order");
      next.delete("ordermode");
    }
    push(next);
  }

  function toggleDirection() {
    update("ordermode", ordermode === "asc" ? "desc" : "asc");
  }

  const directionLabel = isPopular
    ? ordermode === "asc"
      ? "کم‌ترین اول"
      : "بیشترین اول"
    : ordermode === "asc"
      ? "صعودی"
      : "نزولی";

  return (
    <div className="mb-4">
      <div className="card-flat flex flex-wrap items-center gap-x-4 gap-y-3 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="flex items-center gap-1 text-[11px] font-medium muted">
            مرتب‌سازی
            {isPopular && (
              <Icon name="flame" size={12} className="text-violet" />
            )}
          </span>
          <Select
            value={order}
            options={options}
            onChange={changeOrder}
            ariaLabel="مرتب‌سازی بر اساس"
            size="sm"
            className="w-48"
          />
          <Tooltip
            content={
              order
                ? "تغییر جهت مرتب‌سازی"
                : "برای تغییر جهت، اول یک معیار مرتب‌سازی انتخاب کن"
            }
          >
            <button
              type="button"
              onClick={toggleDirection}
              disabled={!order || isPending}
              className="btn btn-sm"
              aria-label="تغییر جهت مرتب‌سازی"
            >
              {ordermode === "asc" ? (
                <Icon name="sortAscending" size={15} />
              ) : (
                <Icon name="sortDescending" size={15} />
              )}
              {directionLabel}
            </button>
          </Tooltip>
        </div>

        {bookTab && (
          <fieldset className="segmented" aria-label="حالت نمایش">
            <Tooltip content="نمایش فهرستی با جزئیات">
              <button
                type="button"
                onClick={() => update("view", "list")}
                className="segmented-item"
                data-active={view !== "grid" ? "true" : "false"}
                aria-pressed={view !== "grid"}
              >
                <Icon name="list" size={14} /> فهرست
              </button>
            </Tooltip>
            <Tooltip content="نمایش شبکه‌ای کارت‌ها">
              <button
                type="button"
                onClick={() => update("view", "grid")}
                className="segmented-item"
                data-active={view === "grid" ? "true" : "false"}
                aria-pressed={view === "grid"}
              >
                <Icon name="squaresFour" size={14} /> شبکه
              </button>
            </Tooltip>
          </fieldset>
        )}

        <div className="flex-1" />

        {isPending && (
          <span className="inline-flex items-center gap-1.5 text-[11px] muted">
            <ButtonSpinner size={13} /> در حال اعمال…
          </span>
        )}

        <Tooltip content="خروجی JSON شناسه‌های همین نتیجه (از API رسمی لایبجن)">
          <Link
            href={`/api/export?${preserve}`}
            className="btn btn-sm btn-soft"
          >
            <Icon name="fileCode" size={14} /> خروجی JSON
          </Link>
        </Tooltip>
      </div>

      {isPopular && (
        <p className="mt-2 flex items-start gap-1.5 px-1 text-[11px] leading-6 muted rise">
          <Icon name="info" size={13} className="mt-1 shrink-0 text-violet" />
          <span>
            API رسمی لایبجن فیلد محبوبیت ندارد؛ رتبه‌بندی این گزینه از{" "}
            <span className="font-medium text-ink">Open Library API</span>{" "}
            (تعداد خوانندگان و امتیازها بر اساس شابک) خوانده می‌شود و کتاب‌های
            بدون شابک/رکورد در انتها می‌مانند.
          </span>
        </p>
      )}
    </div>
  );
}
