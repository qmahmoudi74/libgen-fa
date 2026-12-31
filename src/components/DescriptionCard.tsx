"use client";

import { useEffect, useMemo, useState } from "react";
import {
  cleanDescriptionText,
  looksPersianDescription,
} from "@/lib/description";
import { formatNumber } from "@/lib/format";
import { ButtonSpinner } from "./Controls";
import { Icon } from "./Icon";

interface ChunkEntry {
  text: string;
  joiner: string;
}

interface StreamState {
  key: string;
  total: number;
  chunks: Record<number, ChunkEntry>;
  done: {
    translated: string;
    cached: boolean;
    tookMs: number;
    total: number;
  } | null;
  skipped: boolean;
  error: string | null;
}

type StreamEvent =
  | { type: "start"; total: number }
  | { type: "skipped"; reason: "already-persian" }
  | {
      type: "chunk";
      index: number;
      total: number;
      completed: number;
      text: string;
      joiner: string;
      cached: boolean;
    }
  | {
      type: "done";
      translated: string;
      translatedChars: number;
      originalChars: number;
      total: number;
      tookMs: number;
      cached: boolean;
    }
  | { type: "error"; error: string };

/**
 * «معرفی کتاب»: متن اصلی کامل همیشه نمایش داده می‌شود و اگر توضیحات فارسی
 * نباشد، ترجمهٔ کامل فارسی به‌صورت استریم بخش‌به‌بخش اضافه می‌شود؛ هیچ برشی
 * روی متن اعمال نمی‌شود و هر بخش به‌محض آماده‌شدن نمایش داده می‌شود.
 */
export function DescriptionCard({
  description,
  language,
}: {
  description: string;
  language?: string;
}) {
  const original = useMemo(
    () => cleanDescriptionText(description),
    [description],
  );
  const persianByDefault = useMemo(
    () => looksPersianDescription(original, language),
    [original, language],
  );

  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<StreamState | null>(null);
  const requestKey = `${language ?? ""}|${attempt}|${description}`;
  const settled = state?.key === requestKey ? state : null;

  useEffect(() => {
    if (persianByDefault) return;
    const controller = new AbortController();
    const key = requestKey;

    const emptyState = (): StreamState => ({
      key,
      total: 0,
      chunks: {},
      done: null,
      skipped: false,
      error: null,
    });
    const update = (change: (current: StreamState) => StreamState) => {
      setState((previous) => {
        const base = previous?.key === key ? previous : emptyState();
        return change(base);
      });
    };
    const applyEvent = (event: StreamEvent) => {
      if (event.type === "start") {
        update((current) => ({ ...current, total: event.total }));
      } else if (event.type === "skipped") {
        update((current) => ({ ...current, skipped: true }));
      } else if (event.type === "chunk") {
        update((current) => ({
          ...current,
          total: event.total,
          chunks: {
            ...current.chunks,
            [event.index]: { text: event.text, joiner: event.joiner },
          },
        }));
      } else if (event.type === "done") {
        update((current) => ({
          ...current,
          total: event.total,
          done: {
            translated: event.translated,
            cached: event.cached,
            tookMs: event.tookMs,
            total: event.total,
          },
        }));
      } else if (event.type === "error") {
        update((current) => ({
          ...current,
          error: event.error || "خطا در ترجمهٔ توضیحات",
        }));
      }
    };

    (async () => {
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: description,
            language,
            target: "fa",
            stream: true,
          }),
          signal: controller.signal,
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(data?.error || "خطا در ترجمهٔ توضیحات");
        }
        const reader = res.body?.getReader();
        if (!reader) throw new Error("پاسخ ترجمه قابل خواندن نیست");
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline = buffer.indexOf("\n");
          while (newline >= 0) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            newline = buffer.indexOf("\n");
            if (!line) continue;
            try {
              applyEvent(JSON.parse(line) as StreamEvent);
            } catch {
              // خط ناقص/نامعتبر نادیده گرفته می‌شود
            }
          }
        }
        buffer += decoder.decode();
        const tail = buffer.trim();
        if (tail) {
          try {
            applyEvent(JSON.parse(tail) as StreamEvent);
          } catch {
            // ignore
          }
        }
        if (!controller.signal.aborted) {
          setState((previous) => {
            if (previous?.key !== key) return previous;
            if (previous.done || previous.skipped || previous.error)
              return previous;
            return {
              ...previous,
              error: "ارتباط با سرویس ترجمه قطع شد",
            };
          });
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const message =
          error instanceof Error && error.message
            ? error.message
            : "سرویس ترجمه در حال حاضر در دسترس نیست";
        setState((previous) => {
          const base = previous?.key === key ? previous : emptyState();
          return { ...base, error: message };
        });
      }
    })();

    return () => controller.abort();
  }, [requestKey, description, language, persianByDefault]);

  const chunks = settled?.chunks ?? {};
  const chunkIndices = Object.keys(chunks)
    .map(Number)
    .sort((a, b) => a - b);
  const partial = chunkIndices
    .map((index) => joinChunk(chunks[index]))
    .join("")
    .trim();
  const isPersian = persianByDefault || settled?.skipped === true;
  const done = settled?.done ?? null;
  const translated = done?.translated ?? (isPersian ? null : partial || null);
  const loading = !isPersian && !done && !settled?.error;
  const total = settled?.total ?? 0;
  const completed = chunkIndices.length;
  const takeSeconds = done ? done.tookMs / 1000 : 0;
  const timeLabel = `${formatNumber(takeSeconds.toFixed(1))} ثانیه`;

  return (
    <section className="card p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <h2 className="section-title flex items-center gap-2">
          <span className="text-brand">
            <Icon name="translate" size={18} />
          </span>
          معرفی کتاب
        </h2>
        {isPersian ? (
          <span className="badge badge-sm">
            <Icon name="fileText" size={10} /> متن اصلی
          </span>
        ) : (
          <span
            className="badge badge-sm badge-violet"
            title="ترجمهٔ کامل ماشینی با مدل NLLB سرور"
          >
            <Icon name="sparkle" size={10} /> ترجمهٔ ماشینی
          </span>
        )}
      </div>

      {isPersian ? (
        <div className="prose-fa muted" dir="auto">
          {original}
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Icon name="sparkle" size={13} className="text-violet" />
                ترجمهٔ فارسی
              </h3>
              {done && (
                <span className="text-[10.5px] muted">
                  متن کامل ·{" "}
                  <span className="num">{formatNumber(done.total)}</span> بخش ·{" "}
                  {done.cached ? "از کش" : timeLabel}
                </span>
              )}
            </div>

            {loading && (
              <div
                className="flex items-center gap-2 rounded-xl border border-line bg-surface2/40 px-4 py-3 text-xs muted"
                role="status"
                aria-live="polite"
              >
                <ButtonSpinner size={14} />
                {total > 0
                  ? `در حال ترجمهٔ کامل توضیحات… (${formatNumber(completed)} از ${formatNumber(total)} بخش)`
                  : "در حال آماده‌سازی ترجمهٔ کامل توضیحات… متن اصلی پایین‌تر در دسترس است."}
              </div>
            )}

            {settled?.error && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface2/40 px-4 py-3 text-xs muted">
                <span className="flex items-center gap-1.5">
                  <Icon name="warningCircle" size={14} className="text-gold" />
                  {settled.error}
                </span>
                <button
                  type="button"
                  onClick={() => setAttempt((value) => value + 1)}
                  className="btn btn-xs"
                >
                  <Icon name="arrowsClockwise" size={12} /> تلاش دوباره
                </button>
              </div>
            )}

            {translated && (
              <div
                className={`prose-fa ${loading || settled?.error ? "mt-3" : ""}`}
                dir="rtl"
              >
                {translated}
              </div>
            )}

            {loading && translated && (
              <p className="mt-2 text-[10.5px] leading-5 muted">
                بخش‌های آماده‌شده نمایش داده می‌شوند و ادامهٔ ترجمه در حال تکمیل
                است…
              </p>
            )}
          </div>

          <div className="border-t divider pt-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Icon name="fileText" size={13} className="text-brand" />
                متن اصلی
                {language ? ` (${language})` : ""}
              </h3>
              <span className="text-[10.5px] muted">
                بدون تغییر ·{" "}
                <span className="num">{formatNumber(original.length)}</span>{" "}
                نویسه
              </span>
            </div>
            <div className="prose-fa muted" dir="auto">
              {original}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function joinChunk(entry?: ChunkEntry): string {
  if (!entry) return "";
  return `${entry.text}${entry.joiner}`;
}
