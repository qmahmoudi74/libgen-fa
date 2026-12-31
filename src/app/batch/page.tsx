"use client";

import Link from "next/link";
import { useState } from "react";
import { Checkbox, InlineLoader } from "@/components/Controls";
import { Icon } from "@/components/Icon";
import { Select } from "@/components/Select";
import { useToast } from "@/components/Toast";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { MAX_BATCH_VALUE } from "@/lib/config";
import type { BatchRow } from "@/lib/types";

const SEARCHIN_OPTIONS = [
  { value: "auto", label: "خودکار (همهٔ فیلدها)" },
  { value: "isbn", label: "شابک (نسخه‌ها)" },
  { value: "md5", label: "MD5 (فایل‌ها)" },
  { value: "edonkey", label: "eDonkey (فایل‌ها)" },
  { value: "doi", label: "DOI (نسخه‌ها)" },
];

const OBJECT_OPTIONS = [
  { value: "e", label: "نسخه‌ها (Edition)" },
  { value: "f", label: "فایل‌ها (File)" },
  { value: "s", label: "مجموعه‌ها (Series)" },
  { value: "a", label: "نویسندگان (Author)" },
  { value: "p", label: "ناشران (Publisher)" },
  { value: "w", label: "آثار (Work)" },
];

export default function BatchPage() {
  const [strings, setStrings] = useState("");
  const [objects, setObjects] = useState("e");
  const [searchin, setSearchin] = useState("auto");
  const [removeExtension, setRemoveExtension] = useState(false);
  const [removeBrackets, setRemoveBrackets] = useState(false);
  const [removeWords, setRemoveWords] = useState("");
  const [wordLen, setWordLen] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<BatchRow[] | null>(null);
  const toast = useToast();

  const lines = strings.split(/\r?\n/).filter((line) => line.trim());
  const tooMany = lines.length > MAX_BATCH_VALUE;
  const tab =
    searchin === "md5" || searchin === "edonkey"
      ? "f"
      : searchin === "isbn" || searchin === "doi"
        ? "e"
        : objects;
  const idHref = (id: string) =>
    tab === "f"
      ? `/book/${id}`
      : tab === "e"
        ? `/edition/${id}`
        : `/entity/${tab}/${id}`;

  async function run() {
    setLoading(true);
    setError("");
    setRows(null);
    try {
      const res = await fetch("/api/batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strings,
          objects,
          searchin,
          removeExtension,
          removeBrackets,
          removeWords,
          wordLen,
        }),
      });
      const data = (await res.json()) as { items?: BatchRow[]; error?: string };
      if (!res.ok) throw new Error(data.error || "خطا در اجرای جست‌وجو");
      const items = data.items ?? [];
      setRows(items);
      const found = items.filter((row) => row.found).length;
      toast({
        kind: found > 0 ? "success" : "info",
        title: "جست‌وجوی دسته‌ای تمام شد",
        description: `${found} از ${items.length} عبارت نتیجه داشت.`,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "خطای ناشناخته";
      setError(message);
      toast({
        kind: "error",
        title: "اجرای جست‌وجو ناموفق بود",
        description: message,
      });
    } finally {
      setLoading(false);
    }
  }

  const foundCount = rows?.filter((row) => row.found).length ?? 0;

  return (
    <div className="container-page max-w-5xl py-8">
      <Breadcrumbs
        items={[{ label: "کتابخانه", href: "/" }, { label: "جست‌وجوی دسته‌ای" }]}
      />
      <PageHeader
        eyebrow="پردازش گروهی"
        icon={<Icon name="listChecks" size={20} />}
        title="جست‌وجوی دسته‌ای"
        description={
          <>
            فهرستی از عنوان‌ها، شابک‌ها یا MD5ها را وارد کن؛ هر خط یک جست‌وجوی
            جداگانه است و نتیجه به‌صورت گزارش مرتب نمایش داده می‌شود. حداکثر{" "}
            <span className="num font-semibold text-ink">
              {MAX_BATCH_VALUE}
            </span>{" "}
            خط در هر نوبت.
          </>
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_310px]">
        <div className="card p-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="batch-strings"
              className="flex items-center gap-1.5 text-xs font-bold"
            >
              <Icon name="search" size={14} className="text-brand" /> عبارت‌ها
              (هر خط یک عبارت)
            </label>
            <span
              className={`badge num ${tooMany ? "badge-rose" : lines.length ? "badge-brand" : ""}`}
            >
              {lines.length} خط
            </span>
          </div>
          <textarea
            id="batch-strings"
            dir="rtl"
            className="textarea textarea-sm search-input"
            value={strings}
            onChange={(e) => setStrings(e.target.value)}
            placeholder={
              "Python Crash Course\n9780596513986\n56be2a6f3f21391fcc03c6cb452e208f"
            }
            spellCheck={false}
          />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={run}
              disabled={loading || !lines.length || tooMany}
              className="btn btn-primary btn-lg"
            >
              {loading ? (
                <span className="inline-block size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <Icon name="play" size={17} />
              )}
              {loading ? "در حال جست‌وجو…" : "اجرای جست‌وجو"}
            </button>
            {tooMany && (
              <span className="badge badge-rose">
                تعداد خطوط بیش از حد مجاز ({MAX_BATCH_VALUE}) است.
              </span>
            )}
            {loading && <InlineLoader label="در حال پردازش خطوط…" />}
            {rows && !tooMany && !loading && (
              <span className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="badge badge-emerald num">
                  {foundCount} از {rows.length} پیدا شد
                </span>
                {foundCount < rows.length && (
                  <span className="badge num">
                    {rows.length - foundCount} بدون نتیجه
                  </span>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="card space-y-4 p-5 text-xs">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <span className="icon-tile icon-tile-violet size-8 rounded-lg">
              <Icon name="gear" size={15} />
            </span>
            تنظیمات جست‌وجو
          </h2>
          <div>
            <label htmlFor="batch-objects" className="field-label">
              جست‌وجو در شیء
            </label>
            <Select
              id="batch-objects"
              value={objects}
              options={OBJECT_OPTIONS}
              onChange={setObjects}
              ariaLabel="نوع شیء"
              size="sm"
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="batch-searchin" className="field-label">
              جست‌وجو بر اساس
            </label>
            <Select
              id="batch-searchin"
              value={searchin}
              options={SEARCHIN_OPTIONS}
              onChange={setSearchin}
              ariaLabel="مبنای جست‌وجو"
              size="sm"
              className="w-full"
            />
          </div>
          <div className="space-y-3 border-t divider pt-3">
            <Checkbox
              checked={removeExtension}
              onChange={setRemoveExtension}
              label="حذف پسوند فایل از عبارت"
            />
            <Checkbox
              checked={removeBrackets}
              onChange={setRemoveBrackets}
              label="حذف عبارات داخل پرانتز"
            />
          </div>
          <div>
            <label htmlFor="batch-remwords" className="field-label">
              حذف کلمه‌های مشخص (با کاما)
            </label>
            <input
              id="batch-remwords"
              dir="rtl"
              className="input input-sm search-input"
              value={removeWords}
              onChange={(e) => setRemoveWords(e.target.value)}
              placeholder="the, and, edition"
            />
          </div>
          <div>
            <label htmlFor="batch-wordlen" className="field-label">
              حذف کلمات کوتاه‌تر از N حرف
            </label>
            <input
              id="batch-wordlen"
              type="number"
              min={0}
              max={20}
              className="input input-sm num text-center"
              value={wordLen}
              onChange={(e) => setWordLen(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger mt-5 text-xs" role="alert">
          <Icon
            name="xCircle"
            size={18}
            className="mt-0.5 shrink-0 text-rose"
          />
          <div>
            <p className="font-bold">اجرای جست‌وجو ناموفق بود</p>
            <p className="mt-0.5 leading-6 muted">{error}</p>
          </div>
        </div>
      )}

      {loading && !rows && (
        <div className="card mt-6 flex min-h-[120px] items-center justify-center p-6">
          <InlineLoader label="در حال جست‌وجوی هم‌زمان و ساخت گزارش…" />
        </div>
      )}

      {rows && (
        <section className="mt-8 rise">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="section-title flex items-center gap-2">
              <Icon name="sparkle" size={18} className="text-violet" /> گزارش
              نتایج
            </h2>
            <span className="badge badge-outline">
              جست‌وجو در:{" "}
              {OBJECT_OPTIONS.find((o) => o.value === tab)?.label ?? tab}
            </span>
          </div>
          <div className="card-flat divide-y divide-line overflow-hidden">
            {rows.map((row) => (
              <div
                key={row.query}
                className="flex flex-wrap items-center gap-3 px-4 py-3.5"
              >
                <span
                  className={`icon-tile size-8 rounded-lg ${
                    row.found ? "icon-tile-emerald" : "icon-tile-rose"
                  }`}
                >
                  {row.found ? (
                    <Icon name="checkCircle" size={16} />
                  ) : (
                    <Icon name="xCircle" size={16} />
                  )}
                </span>
                <span className="text-bidi min-w-0 flex-1 break-words text-[13px] font-medium">
                  {row.query}
                </span>
                <span
                  className={`badge num ${row.found ? "badge-emerald" : "badge-rose"}`}
                >
                  {row.count} نتیجه
                </span>
                <div className="flex flex-wrap gap-1">
                  {row.ids.map((id) => (
                    <Link
                      key={id}
                      href={idHref(id)}
                      className="badge badge-brand font-mono transition-colors hover:brightness-110"
                      dir="ltr"
                      title="باز کردن رکورد"
                    >
                      {id}
                    </Link>
                  ))}
                  {!row.found && <span className="badge">بدون نتیجه</span>}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Link href="/search" className="btn btn-sm btn-soft">
              رفتن به جست‌وجوی معمولی <Icon name="arrowLeft" size={14} />
            </Link>
            <button
              type="button"
              onClick={run}
              disabled={loading || tooMany}
              className="btn btn-sm"
            >
              {loading ? "در حال اجرا…" : "اجرای دوباره"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
