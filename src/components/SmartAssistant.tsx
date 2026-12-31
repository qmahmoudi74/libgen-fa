"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { analyzeQuery } from "@/lib/ai";
import { recordSearchActivity } from "@/lib/personalize";
import { ButtonSpinner } from "./Controls";
import { FadeRow } from "./FadeRow";
import { Icon } from "./Icon";

interface AssistSuggestion {
  label: string;
  query: string;
  reason: "clean" | "related";
}

interface AssistResponse {
  original: string;
  cleaned: string;
  keywords: string[];
  language: "fa" | "en" | "mixed" | null;
  suggestions: AssistSuggestion[];
  degraded: boolean;
  model: { id: string; source: "model" | "fallback"; dim: number };
}

const LANGUAGE_LABEL = {
  fa: "فارسی",
  en: "انگلیسی",
  mixed: "ترکیبی",
} as const;

/** دستیار جست‌وجو: پاک‌سازی محلی + تحلیل معنایی با مدل سرور */
export function SmartAssistant() {
  const [value, setValue] = useState("");
  const [assistResult, setAssistResult] = useState<{
    key: string;
    data: AssistResponse | null;
  } | null>(null);
  const [trending, setTrending] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);

  const local = useMemo(() => {
    const trimmed = value.trim();
    if (trimmed.length < 2) return null;
    return analyzeQuery(trimmed);
  }, [value]);

  useEffect(() => {
    let active = true;
    fetch("/api/trending")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { keywords?: Array<{ keyword: string }> } | null) => {
        if (!active || !data?.keywords) return;
        setTrending(data.keywords.slice(0, 8).map((item) => item.keyword));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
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
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value]);

  const assistKey = local ? local.original.toLowerCase() : "";
  const freshAssist =
    local && assistResult?.key === assistKey ? assistResult.data : null;
  const loading = Boolean(local) && assistResult?.key !== assistKey;

  function go(query: string) {
    const q = query.trim();
    if (!q) return;
    recordSearchActivity(q);
    startTransition(() => {
      window.dispatchEvent(new Event("libgen:nav-start"));
      router.push(`/search?req=${encodeURIComponent(q)}`);
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    go(local?.cleaned || value);
  }

  const suggestions: AssistSuggestion[] = useMemo(() => {
    const list = freshAssist?.suggestions ?? [];
    if (list.length) return list.slice(0, 5);
    if (
      local?.cleaned &&
      local.cleaned.toLowerCase() !== local.original.toLowerCase()
    ) {
      return [
        {
          label: local.cleaned,
          query: local.cleaned,
          reason: "clean" as const,
        },
      ];
    }
    return [];
  }, [freshAssist, local]);

  const keywords = freshAssist?.keywords ?? local?.keywords ?? [];
  const language = freshAssist?.language ?? local?.language ?? null;

  return (
    <div className="card flex h-full min-w-0 flex-col p-5">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile icon-tile-violet size-9 rounded-xl">
            <Icon name="magicWand" size={18} />
          </span>
          <div>
            <h3 className="text-[15px] font-bold leading-6">
              دستیار جست‌وجوی هوشمند
            </h3>
            <p className="text-[11px] muted">
              عبارت را ساده بنویس؛ پاک‌سازی و مفاهیم مرتبط را پیشنهاد می‌دهیم
            </p>
          </div>
        </div>
        <span
          className="badge badge-violet shrink-0"
          title="تحلیل با مدل چندزبانهٔ سرور (Xenova/paraphrase-multilingual-MiniLM-L12-v2)"
        >
          <Icon name="cpu" size={11} /> مدل سرور
        </span>
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          dir="rtl"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="input search-input input-sm"
          placeholder="مثلاً: کتاب درباره هوش مصنوعی"
          aria-label="عبارت برای دستیار هوشمند"
          autoComplete="off"
        />
        <button
          type="submit"
          className="btn btn-violet btn-sm shrink-0"
          disabled={!value.trim() || isPending}
        >
          {isPending ? (
            <ButtonSpinner size={14} />
          ) : (
            <Icon name="search" size={14} />
          )}
          جست‌وجو
        </button>
      </form>

      <div className="mt-3.5 min-w-0 flex-1">
        {local ? (
          <div className="space-y-2 text-xs rise">
            <FadeRow className="chip-row">
              {local.cleaned &&
                local.cleaned.toLowerCase() !==
                  local.original.toLowerCase() && (
                  <button
                    type="button"
                    onClick={() => setValue(local.cleaned)}
                    className="chip chip-sm chip-emerald"
                    title="عبارت تمیزتر برای جست‌وجو"
                  >
                    <Icon name="magicWand" size={11} /> {local.cleaned}
                  </button>
                )}
              {language && (
                <span className="badge badge-sm badge-outline">
                  <Icon name="translate" size={11} />
                  {LANGUAGE_LABEL[language]}
                </span>
              )}
              {freshAssist && (
                <span className="badge badge-sm badge-violet">
                  <Icon name="cpu" size={10} />
                  {freshAssist.model.source === "model"
                    ? `مدل معنایی ${freshAssist.model.dim}بعدی`
                    : "موتور جایگزین"}
                </span>
              )}
              {loading && (
                <span className="chip-row-label font-normal">
                  <ButtonSpinner size={12} /> تحلیل معنایی…
                </span>
              )}
            </FadeRow>

            {keywords.length > 0 && (
              <FadeRow className="chip-row">
                <span className="chip-row-label">کلیدواژه‌ها:</span>
                {keywords.slice(0, 5).map((keyword) => (
                  <Link
                    key={keyword}
                    href={`/search?req=${encodeURIComponent(keyword)}`}
                    className="badge badge-sm badge-outline hover:border-brand hover:text-ink"
                    dir="auto"
                  >
                    <Icon name="hash" size={10} />
                    {keyword}
                  </Link>
                ))}
              </FadeRow>
            )}

            {suggestions.length > 0 && (
              <FadeRow className="chip-row">
                <span className="chip-row-label text-brand">
                  <Icon name="sparkle" size={12} /> مفاهیم مرتبط:
                </span>
                {suggestions.map((suggestion) => (
                  <button
                    key={`${suggestion.reason}-${suggestion.query}`}
                    type="button"
                    onClick={() => go(suggestion.query)}
                    className={`chip chip-sm ${suggestion.reason === "clean" ? "chip-emerald" : "chip-violet"}`}
                    dir="auto"
                    title={
                      suggestion.reason === "related"
                        ? "استخراج‌شده از نتایج واقعی و رتبه‌بندی‌شده با مدل معنایی"
                        : "عبارت تمیزتر"
                    }
                  >
                    {suggestion.reason === "related" && (
                      <Icon name="sparkle" size={11} />
                    )}
                    {suggestion.label}
                  </button>
                ))}
              </FadeRow>
            )}
          </div>
        ) : trending.length ? (
          <FadeRow className="chip-row">
            <span className="chip-row-label">
              <Icon name="flame" size={12} className="text-gold" /> داغ‌های
              امروز:
            </span>
            {trending.map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => setValue(word)}
                className="chip chip-sm chip-gold"
                dir="auto"
              >
                {word}
              </button>
            ))}
          </FadeRow>
        ) : (
          <p className="text-[11px] muted">یک عبارت بنویس تا تحلیل شود.</p>
        )}
      </div>
    </div>
  );
}
