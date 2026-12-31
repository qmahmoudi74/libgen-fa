"use client";

import Link from "next/link";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { foldText } from "@/lib/ai";
import { languageName } from "@/lib/format";
import {
  addInterest,
  buildCandidateQueries,
  buildProfile,
  buildSeedText,
  clearActivity,
  toggleInterest,
  useActivity,
} from "@/lib/personalize";
import type { ResultItem } from "@/lib/types";
import { InlineLoader } from "./Controls";
import { CoverImage } from "./CoverImage";
import { Icon } from "./Icon";
import { BookCard } from "./ResultsList";
import { useToast } from "./Toast";

interface RecommendItem {
  item: ResultItem;
  similarity: number;
  percent: number;
  matchedQuery?: string;
}

interface RecommendResponse {
  model: {
    id: string;
    source: "model" | "fallback";
    dim: number;
    loadMs: number | null;
  };
  candidateCount: number;
  filteredCount: number;
  queriesUsed: string[];
  items: RecommendItem[];
  tookMs: number;
  embedMs: number;
}

interface TrendingKeyword {
  keyword: string;
  count: number;
}

/** بخش شخصی‌سازی: پیشنهاد کتاب با مدل معنایی سرور بر اساس فعالیت محلی کاربر */
export function ForYouSection({
  variant = "home",
}: {
  variant?: "home" | "page";
}) {
  const activity = useActivity();
  const profile = useMemo(() => buildProfile(activity), [activity]);
  const seedText = useMemo(() => buildSeedText(activity), [activity]);
  const queries = useMemo(() => buildCandidateQueries(profile), [profile]);
  const toast = useToast();

  const [settled, setSettled] = useState<{
    key: string;
    data: RecommendResponse | null;
    error: string;
  } | null>(null);
  const [trending, setTrending] = useState<TrendingKeyword[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(true);
  const [interestInput, setInterestInput] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const limit = variant === "home" ? 3 : 12;
  const requestKey = profile.hasSignal
    ? JSON.stringify([seedText, queries, profile.languages[0] ?? "", limit])
    : "";
  const fresh = settled?.key === requestKey ? settled : null;
  const data = fresh?.data ?? null;
  const error = fresh?.error ?? "";
  const loading = Boolean(requestKey) && settled?.key !== requestKey;

  useEffect(() => {
    let active = true;
    fetch("/api/trending")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { keywords?: TrendingKeyword[] } | null) => {
        if (!active) return;
        setTrending(Array.isArray(json?.keywords) ? json.keywords : []);
        setTrendingLoading(false);
      })
      .catch(() => {
        if (active) setTrendingLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    abortRef.current?.abort();
    if (!profile.hasSignal || seedText.length < 2) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const key = requestKey;
    const timer = window.setTimeout(() => {
      fetch("/api/recommend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seedText,
          queries,
          language: profile.languages[0],
          limit,
          mode: "personal",
        }),
        signal: controller.signal,
      })
        .then(async (res) => {
          const json = (await res.json()) as RecommendResponse & {
            error?: string;
          };
          if (!res.ok) throw new Error(json.error || "خطا در دریافت پیشنهادها");
          return json;
        })
        .then((json) => {
          if (controller.signal.aborted) return;
          setSettled({ key, data: json, error: "" });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setSettled({
            key,
            data: null,
            error: err instanceof Error ? err.message : "خطای ناشناخته",
          });
        });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    profile.hasSignal,
    profile.languages,
    seedText,
    queries,
    limit,
    requestKey,
  ]);

  const addInterestWithToast = useCallback(
    (keyword: string) => {
      const clean = keyword.trim();
      if (clean.length < 2) return;
      const exists = profile.interests.some(
        (item) => foldText(item) === foldText(clean),
      );
      if (exists) {
        toast({ kind: "info", title: "این علاقه از قبل در پروفایل هست" });
        return;
      }
      if (addInterest(clean)) {
        toast({
          kind: "success",
          title: `«${clean}» به علاقه‌ها اضافه شد`,
          description: "پیشنهادها با مدل معنایی دوباره چیده می‌شوند.",
        });
      }
    },
    [profile.interests, toast],
  );

  function submitInterest(e: FormEvent) {
    e.preventDefault();
    addInterestWithToast(interestInput);
    setInterestInput("");
  }

  function onToggleInterest(keyword: string) {
    const result = toggleInterest(keyword);
    if (result === "added") {
      toast({ kind: "success", title: `«${keyword}» اضافه شد` });
    } else if (result === "removed") {
      toast({ kind: "info", title: `«${keyword}» حذف شد` });
    }
  }

  function onClear() {
    clearActivity();
    toast({ kind: "info", title: "پروفایل پاک شد" });
  }

  const activeSet = useMemo(
    () => new Set(profile.interests.map((item) => foldText(item))),
    [profile.interests],
  );

  const trendingSuggestions = useMemo(
    () =>
      trending
        .filter((item) => !activeSet.has(foldText(item.keyword)))
        .slice(0, variant === "home" ? 5 : 10),
    [trending, activeSet, variant],
  );

  const topReason =
    profile.interests[0] ??
    profile.recentSearches[0] ??
    data?.queriesUsed[0] ??
    profile.keywords[0] ??
    "علاقه‌های تو";

  const interestForm = (
    <form onSubmit={submitInterest} className="flex gap-2">
      <input
        dir="rtl"
        value={interestInput}
        onChange={(e) => setInterestInput(e.target.value)}
        className="input search-input input-sm"
        placeholder="علاقه‌ات را بنویس؛ مثلاً هوش مصنوعی یا python"
        aria-label="افزودن علاقه‌مندی"
        autoComplete="off"
      />
      <button
        type="submit"
        disabled={interestInput.trim().length < 2}
        className="btn btn-violet btn-sm shrink-0"
      >
        <Icon name="plus" size={14} /> افزودن
      </button>
    </form>
  );

  if (variant === "home") {
    return (
      <div className="card flex h-full min-h-[276px] min-w-0 flex-col p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="icon-tile icon-tile-brand size-9 rounded-xl">
              <Icon name="brain" size={18} />
            </span>
            <div>
              <h3 className="text-[15px] font-bold leading-6">پیشنهادهای من</h3>
              <p className="text-[11px] muted">با مدل معنایی روی سرور</p>
            </div>
          </div>
          <Link href="/for-you" className="btn btn-soft btn-sm shrink-0">
            همه <Icon name="arrowLeft" size={13} />
          </Link>
        </div>

        {!profile.hasSignal ? (
          <div className="flex flex-1 flex-col gap-3">
            <p className="text-xs leading-6 muted">
              یک علاقه انتخاب کن یا بنویس تا کتاب‌های نزدیک به آن را با مدل
              معنایی پیدا کنیم. جست‌وجوها و بازدیدهایت پروفایل را دقیق‌تر می‌کند.
            </p>
            {interestForm}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="chip-row-label">
                <Icon name="flame" size={12} className="text-gold" /> داغ‌های
                امروز:
              </span>
              {trendingLoading ? (
                <InlineLoader label="در حال دریافت…" />
              ) : (
                trendingSuggestions.map((item) => (
                  <button
                    key={item.keyword}
                    type="button"
                    onClick={() => addInterestWithToast(item.keyword)}
                    className="chip chip-sm chip-gold max-w-full"
                    dir="auto"
                    title={item.keyword}
                  >
                    <Icon name="plus" size={11} className="shrink-0" />
                    <span className="min-w-0 truncate">{item.keyword}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : loading && !data ? (
          <div className="flex flex-1 items-center justify-center">
            <InlineLoader label="در حال چیدن پیشنهادها با مدل معنایی…" />
          </div>
        ) : error && !data ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <p className="text-xs text-[var(--danger)]">
              دریافت پیشنهادها ناموفق بود: {error}
            </p>
            <Link href="/for-you" className="btn btn-sm">
              تلاش دوباره در صفحهٔ «پیشنهادهای من»
            </Link>
          </div>
        ) : data?.items.length ? (
          <>
            <div className="flex-1 space-y-1.5">
              {data.items.map(({ item, percent }) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex h-[66px] items-center gap-3 rounded-xl border border-transparent px-2 no-underline transition-colors hover:border-line hover:bg-surface2"
                >
                  <CoverImage
                    src={item.cover}
                    alt={item.title}
                    className="book-frame h-[56px] w-[42px] shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="text-bidi line-clamp-1 text-[12.5px] font-bold">
                      {item.title}
                    </span>
                    <span className="line-clamp-1 text-[10.5px] muted">
                      {item.authors || item.publisher || "—"}
                    </span>
                  </span>
                  <span
                    className="badge badge-sm badge-violet shrink-0"
                    title="میزان شباهت معنایی با پروفایل تو"
                  >
                    <Icon name="sparkle" size={10} /> {percent}٪
                  </span>
                </Link>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t divider pt-2.5 text-[10.5px] muted">
              <span className="flex min-w-0 items-center gap-1.5">
                <Icon name="cpu" size={12} className="shrink-0 text-violet" />
                <span className="truncate">
                  {loading
                    ? "در حال به‌روزرسانی…"
                    : data.model.source === "model"
                      ? "مدل چندزبانهٔ سرور"
                      : "موتور جایگزین"}
                </span>
              </span>
              <span className="truncate">
                بر اساس «{data.items[0]?.matchedQuery ?? topReason}»
              </span>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <p className="text-xs muted">
              برای این پروفایل کتاب نزدیکی پیدا نشد؛ علاقه‌های دیگری اضافه کن.
            </p>
            <Link href="/for-you" className="btn btn-sm">
              مدیریت علاقه‌ها
            </Link>
          </div>
        )}
      </div>
    );
  }

  const maxWeight = Math.max(
    1,
    ...profile.keywordWeights.map((item) => item.weight),
  );

  return (
    <div className="space-y-6">
      {!profile.hasSignal ? (
        <section className="card p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="icon-tile icon-tile-violet size-11 rounded-xl">
              <Icon name="brain" size={21} />
            </span>
            <div>
              <h2 className="text-lg font-bold">شخصی‌سازی را شروع کن</h2>
              <p className="text-xs leading-6 muted">
                علاقه‌هایت را انتخاب یا وارد کن؛ مدل معنایی سرور از روی همان‌ها و
                جست‌وجوها و بازدیدهای بعدی، کتاب‌های نزدیک را پیدا می‌کند.
              </p>
            </div>
          </div>
          <div className="max-w-xl">{interestForm}</div>
          <div className="mt-5">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium muted">
              <Icon name="flame" size={13} className="text-gold" /> داغ‌های امروز
              Open Library (برای افزودن کلیک کن)
            </p>
            {trendingLoading ? (
              <InlineLoader label="در حال محاسبهٔ کلیدواژه‌های داغ…" />
            ) : trendingSuggestions.length ? (
              <div className="flex flex-wrap gap-1.5">
                {trendingSuggestions.map((item) => (
                  <button
                    key={item.keyword}
                    type="button"
                    onClick={() => addInterestWithToast(item.keyword)}
                    className="chip chip-sm chip-gold max-w-full"
                    dir="auto"
                    title={item.keyword}
                  >
                    <Icon name="plus" size={11} className="shrink-0" />
                    <span className="min-w-0 truncate">{item.keyword}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs muted">
                فعلاً پیشنهاد داغی در دسترس نیست؛ خودت یک علاقه بنویس.
              </p>
            )}
          </div>
        </section>
      ) : (
        <>
          <section className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <Icon name="sparkle" size={15} className="text-brand" /> پروفایل
                علاقهٔ تو
              </h3>
              <p className="mb-2 text-[11px] muted">
                کلیدواژه‌های پرتکرار در فعالیت تو
              </p>
              {profile.keywordWeights.length ? (
                <div className="mb-4 space-y-2">
                  {profile.keywordWeights.map((item) => (
                    <Link
                      key={item.keyword}
                      href={`/search?req=${encodeURIComponent(item.keyword)}`}
                      className="group block no-underline"
                      dir="auto"
                    >
                      <span className="mb-1 flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium group-hover:text-brand">
                          {item.keyword}
                        </span>
                        <span className="num text-[10px] muted">
                          {item.count} بار
                        </span>
                      </span>
                      <span className="block h-1.5 overflow-hidden rounded-full bg-surface2">
                        <span
                          className="block h-full rounded-full bg-gradient-to-l from-violet to-brand transition-all"
                          style={{
                            width: `${Math.max(12, Math.round((item.weight / maxWeight) * 100))}%`,
                          }}
                        />
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="mb-4 text-xs muted">هنوز کلیدواژه‌ای ثبت نشده.</p>
              )}

              {profile.recentSearches.length > 0 && (
                <>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] muted">
                    <Icon name="history" size={12} /> جست‌وجوهای اخیر
                  </p>
                  <div className="mb-4 flex flex-wrap gap-1.5">
                    {profile.recentSearches.map((query) => (
                      <Link
                        key={query}
                        href={`/search?req=${encodeURIComponent(query)}`}
                        className="chip chip-sm chip-brand"
                        dir="auto"
                      >
                        {query}
                      </Link>
                    ))}
                  </div>
                </>
              )}

              {profile.languages.length > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-1.5 text-[11px] muted">
                  <span>زبان‌های غالب فعالیت:</span>
                  {profile.languages.map((lang) => (
                    <span key={lang} className="badge badge-sm badge-emerald">
                      {languageName(lang)}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t divider pt-3 text-[11px] muted">
                <span className="num">
                  {profile.eventCount} رویداد در پروفایل (فقط همین مرورگر)
                </span>
                <button
                  type="button"
                  onClick={onClear}
                  className="btn btn-ghost btn-sm text-[var(--danger)]"
                >
                  <Icon name="trash" size={13} /> پاک کردن پروفایل
                </button>
              </div>
            </div>

            <div className="card p-5">
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <Icon name="cpu" size={15} className="text-violet" />{" "}
                علاقه‌مندی‌های فعال
              </h3>
              {interestForm}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {profile.interests.length ? (
                  profile.interests.map((interest) => (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => onToggleInterest(interest)}
                      className="chip chip-sm chip-violet chip-active"
                      title="حذف از علاقه‌مندی‌ها"
                      dir="auto"
                    >
                      {interest}
                      <Icon name="x" size={11} />
                    </button>
                  ))
                ) : (
                  <p className="text-xs muted">
                    هنوز علاقه‌ای انتخاب نکردی؛ جست‌وجوها و بازدیدها همچنان
                    پروفایل را می‌سازند.
                  </p>
                )}
              </div>
              <div className="mt-4 border-t divider pt-3">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium muted">
                  <Icon name="flame" size={12} className="text-gold" /> داغ‌های
                  امروز Open Library (برای افزودن کلیک کن)
                </p>
                {trendingLoading ? (
                  <InlineLoader label="در حال محاسبه…" />
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {trendingSuggestions.map((item) => (
                      <button
                        key={item.keyword}
                        type="button"
                        onClick={() => addInterestWithToast(item.keyword)}
                        className="chip chip-sm max-w-full"
                        dir="auto"
                        title={item.keyword}
                      >
                        <Icon name="plus" size={11} className="shrink-0" />
                        <span className="min-w-0 truncate">{item.keyword}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="section-title flex items-center gap-2">
                  <Icon name="brain" size={19} className="text-brand" />{" "}
                  پیشنهادهای هوشمند من
                </h2>
                <p className="mt-1 text-xs leading-6 muted">
                  رتبه‌بندی‌شده با شباهت معنایی در مدل چندزبانهٔ سرور؛ کتاب‌های
                  غیرهم‌خط (مثل چینی وقتی فارسی/انگلیسی می‌خوانی) کنار گذاشته
                  می‌شوند.
                </p>
              </div>
              <span className="badge badge-sm badge-violet">
                <Icon name="cpu" size={11} />
                {data?.model.source === "model"
                  ? `مدل ${data.model.dim}بعدی · ${data.embedMs}ms`
                  : "موتور جایگزین"}
              </span>
            </div>

            {loading && !data ? (
              <div className="card flex min-h-[220px] items-center justify-center p-8">
                <InlineLoader label="در حال بازیابی کاندیدها و رتبه‌بندی معنایی…" />
              </div>
            ) : error && !data ? (
              <div className="card p-8 text-center text-sm text-[var(--danger)]">
                دریافت پیشنهادها ناموفق بود: {error}
              </div>
            ) : data?.items.length ? (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
                {data.items.map(({ item, percent, matchedQuery }) => (
                  <div key={item.href} className="flex h-full flex-col">
                    <div className="flex-1">
                      <BookCard item={item} />
                    </div>
                    <div className="mt-2 flex min-h-[26px] flex-wrap items-center gap-1.5">
                      <span className="badge badge-sm badge-violet max-w-full">
                        <Icon name="sparkle" size={10} className="shrink-0" />
                        <span className="truncate">
                          بر اساس علاقه به «{matchedQuery ?? topReason}»
                        </span>
                      </span>
                      <span
                        className="badge badge-sm"
                        title="شباهت معنایی (کسینوسی) با پروفایل تو"
                      >
                        {percent}٪ شباهت
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card p-8 text-center text-sm muted">
                <p>
                  هنوز کتاب نزدیکی برای این پروفایل پیدا نشد؛ علاقه‌های دیگری
                </p>
                <p className="mt-1 text-xs">
                  اضافه کن یا کمی جست‌وجو و بازدید کن تا مدل دقیق‌تر شود.
                </p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
