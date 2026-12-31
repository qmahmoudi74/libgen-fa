"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { analyzeQuery } from "@/lib/ai";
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
  suggestions: AssistSuggestion[];
  degraded: boolean;
  model: { id: string; source: "model" | "fallback"; dim: number };
}

/**
 * نوار تحلیل جست‌وجو در صفحهٔ نتایج: پاک‌سازی فوری محلی + مفاهیم مرتبط از
 * مدل معنایی سرور (بدون دسته‌بندی دستی موضوعات).
 */
export function QueryInsights({
  query,
  preserve,
}: {
  query: string;
  preserve: string;
}) {
  const local = useMemo(() => analyzeQuery(query), [query]);
  const [settled, setSettled] = useState<{
    key: string;
    data: AssistResponse | null;
  } | null>(null);

  useEffect(() => {
    if (query.trim().length < 2) return;
    const key = query.trim().toLowerCase();
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/assist?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: AssistResponse | null) => {
          if (controller.signal.aborted) return;
          setSettled({ key, data });
        })
        .catch(() => {
          if (!controller.signal.aborted) setSettled({ key, data: null });
        });
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const key = local.original.toLowerCase();
  const loading = query.trim().length >= 2 && settled?.key !== key;
  const freshAssist = settled?.key === key ? settled.data : null;

  const suggestions: AssistSuggestion[] = useMemo(() => {
    const list = freshAssist?.suggestions ?? [];
    if (list.length) return list.slice(0, 5);
    if (
      local.cleaned &&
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

  if (!suggestions.length && !loading) return null;

  const hrefFor = (value: string) => {
    const next = new URLSearchParams(preserve);
    next.set("req", value);
    next.delete("page");
    return `/search?${next.toString()}`;
  };

  return (
    <FadeRow className="chip-row mt-2.5">
      <span className="chip-row-label text-brand">
        <Icon name="magicWand" size={13} /> پیشنهاد هوشمند:
      </span>
      {suggestions.map((suggestion) => (
        <Link
          key={`${suggestion.reason}-${suggestion.query}`}
          href={hrefFor(suggestion.query)}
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
        </Link>
      ))}
      {loading && (
        <span className="chip-row-label font-normal">
          <ButtonSpinner size={12} /> تحلیل معنایی…
        </span>
      )}
      {freshAssist && (
        <span
          className="badge badge-sm badge-outline"
          title={freshAssist.model.id}
        >
          <Icon name="cpu" size={10} />
          {freshAssist.model.source === "model" ? "مدل سرور" : "موتور جایگزین"}
        </span>
      )}
    </FadeRow>
  );
}
