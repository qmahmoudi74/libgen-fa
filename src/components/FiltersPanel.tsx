"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  COLUMN_LABELS,
  COLUMNS,
  DEFAULT_COLUMNS,
  DEFAULT_OBJECTS,
  DEFAULT_TOPICS,
  EXT_FILTERS,
  FILESUNS,
  FSIZE_FILTERS,
  LANG_FILTERS,
  OBJECT_LABELS,
  OBJECTS,
  TOPIC_LABELS,
  TOPICS,
} from "@/lib/constants";
import { toLatinDigits } from "@/lib/format";
import { ButtonSpinner, Switch } from "./Controls";
import { Icon, type IconName } from "./Icon";
import { Select } from "./Select";
import { Tooltip } from "./Tooltip";

const GROUPS: Array<{
  key: string;
  title: string;
  icon: IconName;
  tone: string;
  items: readonly string[];
  labels: Record<string, string>;
  defaults: readonly string[];
}> = [
  {
    key: "columns",
    title: "جست‌وجو در فیلدها",
    icon: "search",
    tone: "chip-on",
    items: COLUMNS,
    labels: COLUMN_LABELS,
    defaults: DEFAULT_COLUMNS,
  },
  {
    key: "objects",
    title: "جست‌وجو در اشیا",
    icon: "stack",
    tone: "chip-on-violet",
    items: OBJECTS,
    labels: OBJECT_LABELS,
    defaults: DEFAULT_OBJECTS,
  },
  {
    key: "topics",
    title: "مخزن‌ها",
    icon: "books",
    tone: "chip-on-emerald",
    items: TOPICS,
    labels: TOPIC_LABELS,
    defaults: DEFAULT_TOPICS,
  },
];

const FILESUN_LABELS: Record<string, string> = {
  all: "همهٔ فایل‌ها",
  sort: "دسته‌بندی‌شده",
  unsort: "دسته‌بندی‌نشده",
};

const TOGGLES: Array<{
  key: string;
  label: string;
  hint: string;
  icon: IconName;
  tone: string;
}> = [
  {
    key: "gmode",
    label: "جست‌وجوی پیشرفته (حالت گوگل)",
    hint: "عبارت‌های دقیق، حذف کلمه و فیلترهایی مثل lang:fas یا ext:pdf",
    icon: "magicWand",
    tone: "text-violet",
  },
  {
    key: "covers",
    label: "کاور جلد کتاب‌ها",
    hint: "پیش‌فرض روشن است؛ خاموش‌کردن آن نمایش کاور را از نتایج حذف می‌کند",
    icon: "image",
    tone: "text-brand",
  },
  {
    key: "showch",
    label: "نمایش فصل‌ها",
    hint: "نمایش فصل‌بندی فایل‌های اسکن‌شده",
    icon: "treeStructure",
    tone: "text-emerald",
  },
];

/** فیلتر متنی (نویسنده/ناشر/سال) با اعمال از طریق Enter یا دکمهٔ تیک */
function TextFilter({
  id,
  label,
  icon,
  placeholder,
  ariaLabel,
  initialValue,
  numeric = false,
  onApply,
}: {
  id: string;
  label: string;
  icon: IconName;
  placeholder: string;
  ariaLabel: string;
  initialValue: string;
  numeric?: boolean;
  onApply: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  return (
    <div>
      <label htmlFor={id} className="field-label flex items-center gap-1">
        <Icon name={icon} size={11} /> {label}
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(event) => {
            const raw = event.target.value;
            setValue(
              numeric ? toLatinDigits(raw).replace(/\D/g, "").slice(0, 4) : raw,
            );
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onApply(value.trim());
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          inputMode={numeric ? "numeric" : "text"}
          minLength={numeric ? undefined : 2}
          maxLength={numeric ? 4 : 60}
          className="input input-sm min-w-0 flex-1"
          dir="rtl"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => onApply(value.trim())}
          className="btn btn-sm btn-icon"
          aria-label={`اعمال ${label}`}
          disabled={value.trim() === initialValue}
        >
          <Icon name="check" size={13} />
        </button>
      </div>
    </div>
  );
}

export function FiltersPanel({
  preserve,
  tab = "f",
}: {
  preserve: string;
  tab?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const idPrefix = useId();
  const params = new URLSearchParams(preserve);
  const req = params.get("req") ?? "";
  const lang = params.get("lang") ?? "";
  const ext = tab === "f" ? (params.get("ext") ?? "") : "";
  const year = params.get("year") ?? "";
  const fsize = tab === "f" ? (params.get("fsize") ?? "") : "";
  const author = params.get("author") ?? "";
  const publisher = params.get("publisher") ?? "";
  const hasBookFilters = Boolean(
    lang || ext || year || fsize || author || publisher,
  );

  function push(next: URLSearchParams) {
    next.delete("page");
    window.dispatchEvent(new Event("libgen:nav-start"));
    startTransition(() => {
      router.push(`/search?${next.toString()}`);
    });
  }

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(preserve);
    if (value) next.set(key, value);
    else next.delete(key);
    push(next);
  }

  function toggleMulti(
    key: string,
    value: string,
    defaults: readonly string[],
  ) {
    const next = new URLSearchParams(preserve);
    const current = [...next.getAll(key), ...next.getAll(`${key}[]`)];
    const set = new Set(current.length ? current : defaults);
    if (set.has(value)) set.delete(value);
    else set.add(value);
    next.delete(key);
    next.delete(`${key}[]`);
    if (set.size !== defaults.length)
      for (const item of set) next.append(`${key}[]`, item);
    push(next);
  }

  function activeMulti(key: string, defaults: readonly string[]) {
    const values = [...params.getAll(key), ...params.getAll(`${key}[]`)];
    return new Set(values.length ? values : defaults);
  }

  const activeFilters =
    [lang, ext, year, fsize, author, publisher].filter(Boolean).length +
    (params.get("covers") === "off" ? 1 : 0) +
    GROUPS.reduce((count, group) => {
      const active = activeMulti(group.key, group.defaults);
      return count + Math.max(0, group.defaults.length - active.size);
    }, 0);
  const resetHref = req ? `/search?req=${encodeURIComponent(req)}` : "/search";

  return (
    <div className="card overflow-visible" data-pending={isPending}>
      <div className="flex items-center justify-between rounded-t-2xl border-b divider bg-surface2/40 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <span className="icon-tile icon-tile-brand size-7 rounded-lg">
            <Icon name="sliders" size={14} />
          </span>
          فیلترها
          {activeFilters > 0 && (
            <span className="badge badge-brand num">{activeFilters}</span>
          )}
          {isPending && <ButtonSpinner size={13} />}
        </h2>
        <Tooltip content="حذف همهٔ فیلترها و بازگشت به جست‌وجوی ساده">
          <button
            type="button"
            onClick={() => {
              window.dispatchEvent(new Event("libgen:nav-start"));
              startTransition(() => {
                router.push(resetHref);
              });
            }}
            className="btn btn-ghost btn-xs"
          >
            <Icon name="arrowCounterClockwise" size={12} /> بازنشانی
          </button>
        </Tooltip>
      </div>

      <div className="divide-y divide-line">
        <fieldset className="space-y-2.5 px-4 py-3.5">
          <legend className="sr-only">
            زبان، نوع فایل، سال، حجم، نویسنده و ناشر
          </legend>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold muted">
              <Icon name="sliders" size={13} /> فیلترهای اصلی
            </span>
            {hasBookFilters && (
              <span className="badge badge-sm badge-emerald">فیلتر فعال</span>
            )}
          </div>
          <div>
            <label htmlFor={`${idPrefix}-lang`} className="field-label">
              زبان
            </label>
            <Select
              id={`${idPrefix}-lang`}
              value={lang}
              options={LANG_FILTERS}
              onChange={(value) => setParam("lang", value)}
              ariaLabel="فیلتر زبان"
              size="sm"
              columns={3}
              className="w-full"
            />
          </div>
          {tab === "f" && (
            <div>
              <label
                htmlFor={`${idPrefix}-ext`}
                className="field-label flex items-center gap-1"
              >
                <Icon name="file" size={11} /> نوع فایل
              </label>
              <Select
                id={`${idPrefix}-ext`}
                value={ext}
                options={EXT_FILTERS}
                onChange={(value) => setParam("ext", value)}
                ariaLabel="فیلتر نوع فایل"
                size="sm"
                columns={3}
                className="w-full"
              />
            </div>
          )}
          <TextFilter
            key={`year-${year}`}
            id={`${idPrefix}-year`}
            label="سال انتشار (میلادی)"
            icon="calendar"
            placeholder="مثلاً 2020"
            ariaLabel="فیلتر سال انتشار (میلادی)"
            initialValue={year}
            numeric
            onApply={(value) => setParam("year", value)}
          />
          {tab === "f" && (
            <div>
              <label
                htmlFor={`${idPrefix}-fsize`}
                className="field-label flex items-center gap-1"
              >
                <Icon name="hardDrive" size={11} /> حجم فایل
              </label>
              <Select
                id={`${idPrefix}-fsize`}
                value={fsize}
                options={FSIZE_FILTERS}
                onChange={(value) => setParam("fsize", value)}
                ariaLabel="فیلتر حجم فایل"
                size="sm"
                className="w-full"
              />
            </div>
          )}
          <TextFilter
            key={`author-${author}`}
            id={`${idPrefix}-author`}
            label="نویسنده"
            icon="user"
            placeholder="مثلاً rowling"
            ariaLabel="فیلتر نویسنده"
            initialValue={author}
            onApply={(value) => setParam("author", value)}
          />
          <TextFilter
            key={`publisher-${publisher}`}
            id={`${idPrefix}-publisher`}
            label="ناشر"
            icon="buildings"
            placeholder="مثلاً springer"
            ariaLabel="فیلتر ناشر"
            initialValue={publisher}
            onApply={(value) => setParam("publisher", value)}
          />
          {hasBookFilters && (
            <p className="text-[10.5px] leading-5 muted">
              این فیلترها با حالت گوگل خود لایبجن اعمال می‌شوند.
            </p>
          )}
        </fieldset>

        {GROUPS.map((group) => {
          const active = activeMulti(group.key, group.defaults);
          const labels = group.labels;
          const allOn = active.size === group.defaults.length;
          return (
            <fieldset key={group.key} className="px-4 py-4">
              <legend className="sr-only">{group.title}</legend>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold muted">
                  <Icon name={group.icon} size={13} /> {group.title}
                </span>
                {!allOn && (
                  <span className="num text-[10px] muted">
                    {active.size} از {group.defaults.length}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {group.items.map((item) => {
                  const on = active.has(item);
                  return (
                    <label
                      key={item}
                      className={`chip filter-chip ${on ? group.tone : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="peer sr-only"
                        checked={on}
                        onChange={() =>
                          toggleMulti(group.key, item, group.defaults)
                        }
                      />
                      {on ? (
                        <Icon name="check" size={11} />
                      ) : (
                        <span className="size-2 rounded-full border border-current opacity-40" />
                      )}
                      {labels[item]}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          );
        })}

        <fieldset className="px-4 py-4">
          <legend className="sr-only">نوع فایل</legend>
          <span className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold muted">
            <Icon name="files" size={13} /> نوع فایل‌ها
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(FILESUNS as readonly string[]).map((value) => {
              const current = params.get("filesuns") ?? "all";
              const on = current === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() =>
                    setParam("filesuns", value === "all" ? "" : value)
                  }
                  className={`chip filter-chip ${on ? "chip-on-gold" : ""}`}
                >
                  {on && <Icon name="check" size={11} />}
                  {FILESUN_LABELS[value]}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-3 px-4 py-4">
          <legend className="sr-only">گزینه‌های نمایش</legend>
          <span className="flex items-center gap-1.5 text-xs font-semibold muted">
            <Icon name="sparkle" size={13} /> گزینه‌ها
          </span>
          {TOGGLES.map(({ key, label, hint, icon, tone }) => {
            const isCovers = key === "covers";
            const checked = isCovers
              ? params.get("covers") !== "off"
              : params.get(key) === "true";
            return (
              <Switch
                key={key}
                checked={checked}
                onChange={(on) =>
                  setParam(key, isCovers ? (on ? "" : "off") : on ? "true" : "")
                }
                label={
                  <span className="flex items-center gap-1.5">
                    <Icon name={icon} size={12} className={tone} /> {label}
                  </span>
                }
                hint={hint}
              />
            );
          })}
        </fieldset>
      </div>

      <p className="rounded-b-2xl border-t divider bg-surface2/50 px-4 py-3 text-[11px] leading-6 muted">
        در حالت پیشرفته می‌توانی بنویسی:{" "}
        <span dir="ltr" className="font-mono text-ink">
          &quot;exact phrase&quot; lang:fas ext:pdf
        </span>
      </p>
    </div>
  );
}
