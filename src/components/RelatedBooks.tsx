"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { extractKeywords, foldText } from "@/lib/ai";
import { normalizeLanguage } from "@/lib/format";
import type { ResultItem } from "@/lib/types";
import { InlineLoader } from "./Controls";
import { CoverImage } from "./CoverImage";
import { Icon } from "./Icon";

interface RecommendItem {
  item: ResultItem;
  similarity: number;
  percent: number;
}

interface RecommendResponse {
  model: { id: string; source: "model" | "fallback"; dim: number };
  items: RecommendItem[];
}

interface RelatedState {
  items: RecommendItem[];
  source: "model" | "fallback" | null;
}

/** کتاب‌های مشابه: کاندید از جست‌وجوی واقعی + رتبه‌بندی با مدل معنایی سرور */
export function RelatedBooks({
  currentId,
  title,
  author,
  language,
}: {
  currentId: string;
  title: string;
  author?: string;
  language?: string;
}) {
  const [settled, setSettled] = useState<{
    key: string;
    state: RelatedState;
  } | null>(null);

  const queries = useMemo(() => {
    const keywords = extractKeywords(title, 6);
    const list: string[] = [];
    const push = (value?: string) => {
      const clean = value?.replace(/\s+/g, " ").trim();
      if (!clean || clean.length < 2 || clean.length > 70) return;
      if (list.some((item) => foldText(item) === foldText(clean))) return;
      if (list.length < 3) list.push(clean);
    };
    for (const keyword of keywords.slice(0, 3)) push(keyword);
    const authorLead = author?.split(/[,;]/)[0]?.trim();
    if (
      authorLead &&
      authorLead.length <= 40 &&
      !/[()[\]{}]/.test(authorLead)
    ) {
      push(authorLead);
    }
    return list.slice(0, 3);
  }, [title, author]);

  const requestKey = [
    currentId,
    title,
    author ?? "",
    language ?? "",
    ...queries,
  ].join("|");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch("/api/recommend", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "similar",
            seedText: `${title} ${author ?? ""}`.trim().slice(0, 500),
            queries,
            language: normalizeLanguage(language),
            excludeIds: [currentId],
            limit: 4,
          }),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("recommend failed");
        const data = (await res.json()) as RecommendResponse;
        if (controller.signal.aborted) return;
        setSettled({
          key: requestKey,
          state: {
            items: Array.isArray(data.items) ? data.items : [],
            source: data.model?.source ?? null,
          },
        });
      } catch {
        if (!controller.signal.aborted) {
          setSettled({ key: requestKey, state: { items: [], source: null } });
        }
      }
    }
    load();
    return () => controller.abort();
  }, [currentId, title, author, language, queries, requestKey]);

  const fresh = settled?.key === requestKey ? settled.state : null;
  if (!fresh) {
    return (
      <section className="card flex min-h-[76px] items-center p-5">
        <InlineLoader label="در حال پیدا کردن کتاب‌های مشابه با مدل معنایی…" />
      </section>
    );
  }

  const { items, source } = fresh;
  if (!items.length) return null;

  return (
    <section className="card p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold">
          <Icon name="sparkle" size={17} className="text-brand" /> کتاب‌های مشابه
        </h2>
        <span
          className="badge badge-violet"
          title="کاندیدها از جست‌وجوی واقعی لایبجن و رتبه‌بندی با مدل چندزبانهٔ سرور"
        >
          <Icon name="cpu" size={10} />
          {source === "model" ? "رتبه‌بندی معنایی سرور" : "موتور جایگزین"}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map(({ item, percent }) => (
          <Link
            key={item.href}
            href={item.href}
            className="group hover-lift flex min-h-[110px] items-center gap-3 rounded-xl border border-line p-2.5 no-underline hover:border-brand/45 hover:bg-surface2/70"
          >
            <CoverImage
              src={item.cover}
              alt={item.title}
              className="book-frame h-[84px] w-[58px] shrink-0"
            />
            <span className="flex min-w-0 flex-1 flex-col self-stretch">
              <span className="text-bidi line-clamp-2 text-[12.5px] font-bold leading-6 transition-colors group-hover:text-brand">
                {item.title}
              </span>
              <span className="mt-1 line-clamp-1 text-[10.5px] muted">
                {item.authors || item.publisher || "—"}
              </span>
              <span className="mt-auto flex flex-wrap items-center gap-1 pt-1.5">
                {item.year && <span className="badge">{item.year}</span>}
                {item.extension && (
                  <span className="badge badge-gold uppercase" dir="ltr">
                    {item.extension}
                  </span>
                )}
                <span
                  className="badge badge-violet"
                  title="شباهت معنایی با این کتاب"
                >
                  <Icon name="sparkle" size={10} /> {percent}٪
                </span>
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
