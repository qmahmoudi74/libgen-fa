"use client";

import { useRouter } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { analyzeQuery } from "@/lib/ai";
import {
  EXT_FILTERS,
  FSIZE_FILTERS,
  LANG_FILTERS,
  YEAR_FILTER_MIN,
} from "@/lib/constants";
import { toLatinDigits } from "@/lib/format";
import {
  buildProfile,
  recordSearchActivity,
  useActivity,
} from "@/lib/personalize";
import { ButtonSpinner } from "./Controls";
import { FadeRow } from "./FadeRow";
import { Icon } from "./Icon";
import { Select } from "./Select";

interface AssistSuggestion {
  label: string;
  query: string;
  reason: "clean" | "related";
}

interface AssistResponse {
  original: string;
  cleaned: string;
  suggestions: AssistSuggestion[];
  degraded?: boolean;
}

export function SearchBox({
  initialValue = "",
  preserve = "",
  suggestions = true,
  compact = false,
  withFilters = false,
}: {
  initialValue?: string;
  preserve?: string;
  suggestions?: boolean;
  compact?: boolean;
  /** فیلتر سریع کامل (زبان، نوع فایل، سال، حجم، نویسنده و ناشر) برای جست‌وجوی خانه */
  withFilters?: boolean;
}) {
  const idPrefix = useId();
  const [value, setValue] = useState(initialValue);
  const [lang, setLang] = useState(
    () => new URLSearchParams(preserve).get("lang") ?? "",
  );
  const [ext, setExt] = useState(
    () => new URLSearchParams(preserve).get("ext") ?? "",
  );
  const [year, setYear] = useState(
    () => new URLSearchParams(preserve).get("year") ?? "",
  );
  const [fsize, setFsize] = useState(
    () => new URLSearchParams(preserve).get("fsize") ?? "",
  );
  const [author, setAuthor] = useState(
    () => new URLSearchParams(preserve).get("author") ?? "",
  );
  const [publisher, setPublisher] = useState(
    () => new URLSearchParams(preserve).get("publisher") ?? "",
  );
  const homeExtOptions = useMemo(
    () =>
      EXT_FILTERS.map((option) =>
        option.value === "" ? { ...option, label: "همهٔ فایل‌ها" } : option,
      ),
    [],
  );
  const homeFsizeOptions = useMemo(
    () =>
      FSIZE_FILTERS.map((option) =>
        option.value === "" ? { ...option, label: "همهٔ حجم‌ها" } : option,
      ),
    [],
  );
  const hasQuickFilters = Boolean(
    lang || ext || year || fsize || author.trim() || publisher.trim(),
  );
  const [trending, setTrending] = useState<string[]>([]);
  const [assistResult, setAssistResult] = useState<{
    key: string;
    data: AssistResponse | null;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const activity = useActivity();
  const profile = useMemo(() => buildProfile(activity), [activity]);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!suggestions) return;
    let active = true;
    fetch("/api/trending")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { keywords?: Array<{ keyword: string }> } | null) => {
        if (!active || !data?.keywords) return;
        setTrending(data.keywords.map((k) => k.keyword).slice(0, 8));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [suggestions]);

  // تحلیل معنایی سرور هنگام تایپ (با تأخیر کوتاه و لغو درخواست قبلی)
  useEffect(() => {
    if (!suggestions) return;
    const trimmed = value.trim();
    abortRef.current?.abort();
    if (trimmed.length < 2) return;
    const key = trimmed.toLowerCase();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = window.setTimeout(() => {
      fetch(`/api/assist?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: AssistResponse | null) => {
          if (controller.signal.aborted) return;
          setAssistResult({ key, data });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setAssistResult({ key, data: null });
          }
        });
    }, 380);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, suggestions]);

  function go(query: string) {
    const q = query.trim();
    if (!q) return;
    recordSearchActivity(q);
    const params = new URLSearchParams(preserve);
    params.set("req", q);
    params.delete("page");
    if (withFilters) {
      const cleanAuthor = author.trim();
      const cleanPublisher = publisher.trim();
      const maxYear = new Date().getFullYear() + 1;
      const validYear =
        /^\d{4}$/.test(year) &&
        Number(year) >= YEAR_FILTER_MIN &&
        Number(year) <= maxYear
          ? year
          : "";
      const quick: Array<[string, string]> = [
        ["lang", lang],
        ["ext", ext],
        ["year", validYear],
        ["fsize", fsize],
        ["author", cleanAuthor.length >= 2 ? cleanAuthor : ""],
        ["publisher", cleanPublisher.length >= 2 ? cleanPublisher : ""],
      ];
      for (const [key, val] of quick) {
        if (val) params.set(key, val);
        else params.delete(key);
      }
    }
    window.dispatchEvent(new Event("libgen:nav-start"));
    startTransition(() => {
      router.push(`/search?${params.toString()}`);
    });
  }

  function resetQuickFilters() {
    setLang("");
    setExt("");
    setYear("");
    setFsize("");
    setAuthor("");
    setPublisher("");
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    go(value);
  }

  const personalChips = useMemo(() => {
    if (!profile.hasSignal) return [];
    const seen = new Set<string>();
    const list: Array<{ query: string; recent: boolean }> = [];
    for (const query of [
      ...profile.recentSearches,
      ...profile.interests,
      ...profile.keywords,
    ]) {
      const norm = query.trim().toLowerCase();
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      list.push({
        query: query.trim(),
        recent: profile.recentSearches.includes(query),
      });
      if (list.length >= 7) break;
    }
    return list;
  }, [profile]);

  const personalQueries = useMemo(
    () => new Set(personalChips.map((chip) => chip.query.toLowerCase())),
    [personalChips],
  );

  const trendingChips = useMemo(
    () =>
      trending
        .filter(
          (word) => word.length > 1 && !personalQueries.has(word.toLowerCase()),
        )
        .slice(0, 7),
    [trending, personalQueries],
  );

  const localInsight = useMemo(() => {
    const trimmed = value.trim();
    if (!suggestions || trimmed.length < 2) return null;
    return analyzeQuery(trimmed);
  }, [value, suggestions]);

  const assistKey = localInsight ? localInsight.original.toLowerCase() : "";
  const assistLoading =
    Boolean(localInsight) && assistResult?.key !== assistKey;
  const freshAssist =
    localInsight && assistResult?.key === assistKey ? assistResult.data : null;

  const liveSuggestions = useMemo(() => {
    if (!localInsight) return [];
    const fromServer = freshAssist?.suggestions ?? [];
    if (fromServer.length) return fromServer.slice(0, 5);
    if (
      localInsight.cleaned &&
      localInsight.cleaned.toLowerCase() !== localInsight.original.toLowerCase()
    ) {
      return [
        {
          label: localInsight.cleaned,
          query: localInsight.cleaned,
          reason: "clean" as const,
        },
      ];
    }
    return [];
  }, [freshAssist, localInsight]);

  const showLive =
    Boolean(localInsight) && (liveSuggestions.length > 0 || assistLoading);

  return (
    <div className="w-full">
      <form onSubmit={submit}>
        <div className={`flex gap-2 ${compact ? "" : "flex-col sm:flex-row"}`}>
          <div className="relative flex-1">
            <Icon
              name="search"
              size={compact ? 17 : 20}
              className="pointer-events-none absolute right-3.5 top-1/2 z-10 -translate-y-1/2 muted"
            />
            <input
              dir="rtl"
              className={`input search-input font-medium ${
                compact ? "search-input-sm" : "search-input-lg"
              }`}
              placeholder="نام کتاب، نویسنده، شابک یا هر عبارتی…"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-label="عبارت جست‌وجو"
              autoComplete="off"
              enterKeyHint="search"
            />
          </div>
          <button
            type="submit"
            disabled={!value.trim() || isPending}
            className={`btn btn-primary search-submit ${compact ? "" : "btn-lg sm:!px-8"}`}
          >
            <span className="search-submit-content">
              {isPending ? (
                <ButtonSpinner size={17} />
              ) : (
                <Icon name="search" size={compact ? 16 : 18} />
              )}
              <span>{isPending ? "در حال جست‌وجو…" : "جست‌وجو"}</span>
            </span>
          </button>
        </div>

        {withFilters && (
          <div className="search-quick-filters">
            <div className="search-quick-head">
              <span className="search-quick-label">
                <Icon name="sliders" size={13} className="text-brand" /> فیلتر
                سریع:
              </span>
              {hasQuickFilters && (
                <button
                  type="button"
                  onClick={resetQuickFilters}
                  className="btn btn-ghost btn-xs"
                >
                  <Icon name="arrowCounterClockwise" size={12} /> پاک کردن
                  فیلترها
                </button>
              )}
            </div>
            <div className="search-quick-grid">
              <div className="search-quick-item">
                <span className="search-quick-caption">
                  <Icon name="globe" size={11} /> زبان
                </span>
                <Select
                  value={lang}
                  options={LANG_FILTERS}
                  onChange={setLang}
                  ariaLabel="فیلتر زبان"
                  size="sm"
                  columns={3}
                  className="w-full"
                />
              </div>
              <div className="search-quick-item">
                <span className="search-quick-caption">
                  <Icon name="file" size={11} /> نوع فایل
                </span>
                <Select
                  value={ext}
                  options={homeExtOptions}
                  onChange={setExt}
                  ariaLabel="فیلتر نوع فایل"
                  size="sm"
                  columns={3}
                  className="w-full"
                />
              </div>
              <div className="search-quick-item">
                <label
                  htmlFor={`${idPrefix}-year`}
                  className="search-quick-caption"
                >
                  <Icon name="calendar" size={11} /> سال انتشار (میلادی)
                </label>
                <input
                  id={`${idPrefix}-year`}
                  type="text"
                  value={year}
                  onChange={(e) =>
                    setYear(
                      toLatinDigits(e.target.value)
                        .replace(/\D/g, "")
                        .slice(0, 4),
                    )
                  }
                  placeholder="مثلاً 2020"
                  aria-label="فیلتر سال انتشار (میلادی)"
                  inputMode="numeric"
                  maxLength={4}
                  className="input input-sm search-quick-input"
                  dir="rtl"
                  autoComplete="off"
                />
              </div>
              <div className="search-quick-item">
                <span className="search-quick-caption">
                  <Icon name="hardDrive" size={11} /> حجم فایل
                </span>
                <Select
                  value={fsize}
                  options={homeFsizeOptions}
                  onChange={setFsize}
                  ariaLabel="فیلتر حجم فایل"
                  size="sm"
                  className="w-full"
                />
              </div>
              <div className="search-quick-item">
                <label
                  htmlFor={`${idPrefix}-author`}
                  className="search-quick-caption"
                >
                  <Icon name="user" size={11} /> نویسنده
                </label>
                <input
                  id={`${idPrefix}-author`}
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="مثلاً rowling"
                  aria-label="فیلتر نویسنده"
                  maxLength={60}
                  className="input input-sm search-quick-input"
                  dir="rtl"
                  autoComplete="off"
                />
              </div>
              <div className="search-quick-item">
                <label
                  htmlFor={`${idPrefix}-publisher`}
                  className="search-quick-caption"
                >
                  <Icon name="buildings" size={11} /> ناشر
                </label>
                <input
                  id={`${idPrefix}-publisher`}
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="مثلاً springer"
                  aria-label="فیلتر ناشر"
                  maxLength={60}
                  className="input input-sm search-quick-input"
                  dir="rtl"
                  autoComplete="off"
                />
              </div>
            </div>
          </div>
        )}
      </form>

      {suggestions && (
        <div className="search-suggest-area" aria-live="polite">
          {showLive && localInsight ? (
            <FadeRow className="chip-row chip-row-center">
              <span className="chip-row-label text-brand">
                <Icon name="magicWand" size={13} /> پیشنهاد هوشمند:
              </span>
              {liveSuggestions.map((suggestion) => (
                <button
                  key={`${suggestion.reason}-${suggestion.query}`}
                  type="button"
                  onClick={() => {
                    setValue(suggestion.query);
                    go(suggestion.query);
                  }}
                  className={`chip chip-sm ${suggestion.reason === "clean" ? "chip-emerald" : "chip-violet"}`}
                  dir="auto"
                  title={
                    suggestion.reason === "related"
                      ? "مفهوم مرتبط از نتایج واقعی همین جست‌وجو (رتبه‌بندی با مدل معنایی)"
                      : "عبارت تمیزتر بدون کلمات اضافه"
                  }
                >
                  {suggestion.reason === "related" ? (
                    <Icon name="sparkle" size={11} />
                  ) : (
                    <Icon name="magicWand" size={11} />
                  )}
                  {suggestion.label}
                </button>
              ))}
              {assistLoading && (
                <span className="chip-row-label font-normal">
                  <ButtonSpinner size={12} /> تحلیل معنایی…
                </span>
              )}
            </FadeRow>
          ) : (
            <div className="space-y-1.5">
              {personalChips.length > 0 && (
                <FadeRow className="chip-row chip-row-center">
                  <span className="chip-row-label text-brand">
                    <Icon name="sparkle" size={13} /> فعالیت تو:
                  </span>
                  {personalChips.map((chip) => (
                    <button
                      key={chip.query}
                      type="button"
                      onClick={() => {
                        setValue(chip.query);
                        go(chip.query);
                      }}
                      className="chip chip-sm chip-brand"
                      dir="auto"
                    >
                      {chip.recent && (
                        <Icon name="clock" size={11} className="opacity-75" />
                      )}
                      {chip.query}
                    </button>
                  ))}
                </FadeRow>
              )}
              {trendingChips.length > 0 && (
                <FadeRow className="chip-row chip-row-center">
                  <span className="chip-row-label">
                    <Icon name="flame" size={13} className="text-gold" /> داغ‌های
                    امروز:
                  </span>
                  {trendingChips.map((word) => (
                    <button
                      key={word}
                      type="button"
                      onClick={() => {
                        setValue(word);
                        go(word);
                      }}
                      className="chip chip-sm chip-gold"
                      dir="auto"
                    >
                      <Icon name="trendUp" size={11} className="opacity-75" />
                      {word}
                    </button>
                  ))}
                </FadeRow>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
