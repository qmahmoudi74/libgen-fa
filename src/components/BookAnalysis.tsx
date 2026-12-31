"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ButtonSpinner } from "./Controls";
import { Icon } from "./Icon";

interface AssistSuggestion {
  label: string;
  query: string;
  reason: "clean" | "related";
}

interface AssistResponse {
  suggestions: AssistSuggestion[];
  model: { id: string; source: "model" | "fallback"; dim: number };
}

/**
 * تحلیل هوشمند کتاب: کلیدواژه‌های استخراج‌شده (سمت سرور) + مفاهیم مرتبط
 * از مدل معنایی سرور بر اساس نتایج واقعی جست‌وجوی کتاب.
 */
export function BookAnalysis({
  title,
  author,
  keywords,
}: {
  title: string;
  author?: string;
  keywords: string[];
}) {
  const [settled, setSettled] = useState<{
    key: string;
    concepts: AssistSuggestion[];
    source: "model" | "fallback" | null;
  } | null>(null);

  const primary = keywords[0] ?? "";
  const query = `${title} ${author ?? ""}`.trim().slice(0, 180);
  const requestKey = `${primary || query}`.toLowerCase();

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/assist?q=${encodeURIComponent(primary || query)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: AssistResponse | null) => {
          if (controller.signal.aborted) return;
          setSettled({
            key: requestKey,
            concepts:
              data?.suggestions
                ?.filter((item) => item.reason === "related")
                .slice(0, 6) ?? [],
            source: data?.model?.source ?? null,
          });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSettled({ key: requestKey, concepts: [], source: null });
          }
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [primary, query, requestKey]);

  const loading = settled?.key !== requestKey;
  const concepts = settled?.key === requestKey ? settled.concepts : [];
  const source = settled?.key === requestKey ? settled.source : null;

  if (!keywords.length && !loading && !concepts.length) return null;

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <span className="icon-tile icon-tile-violet size-7 rounded-lg">
            <Icon name="sparkle" size={14} />
          </span>
          تحلیل هوشمند کتاب
        </h2>
        <span
          className="badge badge-sm badge-violet"
          title="تحلیل کلیدواژه‌ها و مفاهیم مرتبط با مدل چندزبانهٔ سرور"
        >
          <Icon name="cpu" size={10} />
          {source === "model" ? "مدل معنایی سرور" : "مدل سرور"}
        </span>
      </div>

      {keywords.length > 0 && (
        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] muted">کلیدواژه‌های استخراج‌شده:</span>
          {keywords.map((keyword) => (
            <Link
              key={keyword}
              href={`/search?req=${encodeURIComponent(keyword)}`}
              className="chip chip-sm chip-brand"
              dir="auto"
            >
              <Icon name="hash" size={11} /> {keyword}
            </Link>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] muted">مفاهیم مرتبط:</span>
        {loading ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] muted">
            <ButtonSpinner size={12} /> در حال تحلیل معنایی…
          </span>
        ) : concepts.length ? (
          concepts.map((concept) => (
            <Link
              key={concept.query}
              href={`/search?req=${encodeURIComponent(concept.query)}`}
              className="chip chip-sm chip-violet"
              dir="auto"
              title="مفهوم مرتبط از نتایج واقعی؛ رتبه‌بندی با مدل معنایی"
            >
              <Icon name="sparkle" size={11} /> {concept.label}
            </Link>
          ))
        ) : (
          <span className="text-[11px] muted">
            مفهوم مرتبط بیشتری پیدا نشد.
          </span>
        )}
      </div>
    </section>
  );
}
