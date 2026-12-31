"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { baseUrl } from "@/lib/config";
import { Icon } from "./Icon";

type HealthState = "loading" | "ok" | "degraded" | "down" | "error";

interface PillState {
  state: HealthState;
  host: string | null;
  latencyMs: number | null;
  aiState: "idle" | "loading" | "ready" | "error" | null;
  aiDim: number | null;
}

const META: Record<
  HealthState,
  { label: string; dot: string; text: string; ping: boolean }
> = {
  loading: {
    label: "در حال بررسی وضعیت…",
    dot: "bg-[var(--muted)]",
    text: "muted",
    ping: false,
  },
  ok: {
    label: "API فعال",
    dot: "bg-[var(--emerald)]",
    text: "text-ink",
    ping: true,
  },
  degraded: {
    label: "API ناپایدار",
    dot: "bg-[var(--gold)]",
    text: "text-gold",
    ping: true,
  },
  down: {
    label: "API در دسترس نیست",
    dot: "bg-[var(--danger)]",
    text: "text-rose",
    ping: false,
  },
  error: {
    label: "خطا در بررسی وضعیت",
    dot: "bg-[var(--danger)]",
    text: "text-rose",
    ping: false,
  },
};

const INITIAL: PillState = {
  state: "loading",
  host: null,
  latencyMs: null,
  aiState: null,
  aiDim: null,
};

/** نشانگر زندهٔ سلامت بالادست و مدل هوش مصنوعی در سایدبار؛ هر ۶۰ ثانیه تازه می‌شود */
export function HealthPill() {
  const [pill, setPill] = useState<PillState>(INITIAL);

  useEffect(() => {
    let active = true;

    async function check() {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as {
          status?: string;
          checks?: {
            upstream?: { host?: string | null; latencyMs?: number | null };
            ai?: {
              state?: "idle" | "loading" | "ready" | "error";
              dim?: number;
              error?: string | null;
            };
          };
        };
        if (!active) return;
        const state: HealthState =
          data.status === "ok"
            ? "ok"
            : data.status === "degraded"
              ? "degraded"
              : "down";
        const aiState = data.checks?.ai?.state ?? null;
        setPill({
          state,
          host: data.checks?.upstream?.host ?? null,
          latencyMs: data.checks?.upstream?.latencyMs ?? null,
          aiState,
          aiDim: data.checks?.ai?.dim ?? null,
        });
      } catch {
        if (active)
          setPill({
            ...INITIAL,
            state: "error",
          });
      }
    }

    check();
    const timer = window.setInterval(check, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const meta = META[pill.state];
  const fallbackHost = baseUrl().replace(/^https?:\/\//, "");
  const host = pill.host ?? fallbackHost;
  const detail =
    pill.state === "ok"
      ? `${host}${pill.latencyMs != null ? ` · ${pill.latencyMs} ms` : ""}`
      : pill.state === "loading"
        ? fallbackHost
        : pill.state === "degraded"
          ? "پاسخ دیر یا ناپایدار؛ جزئیات را ببین"
          : "برای جزئیات روی همین کارت بزن";

  const aiLabel =
    pill.aiState === "ready"
      ? `مدل معنایی آماده · ${pill.aiDim ?? 384} بعد`
      : pill.aiState === "error"
        ? "مدل در دسترس نیست (موتور جایگزین)"
        : pill.state === "ok"
          ? "مدل معنایی: در حال آماده‌سازی…"
          : "هوش مصنوعی: بدون وضعیت";

  const aiTone =
    pill.aiState === "ready"
      ? "text-emerald"
      : pill.aiState === "error"
        ? "text-gold"
        : "muted";

  return (
    <Link
      href="/status"
      className="soft group flex items-start gap-3 p-3 no-underline transition-colors hover:border-brand/45"
      title="وضعیت زندهٔ سرویس و مدل هوش مصنوعی"
    >
      <span className="relative mt-1.5 flex size-2.5 shrink-0">
        {meta.ping && (
          <span
            className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${meta.dot}`}
          />
        )}
        <span
          className={`relative inline-flex size-2.5 rounded-full ${meta.dot}`}
        />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={`block text-[11.5px] font-semibold leading-5 ${meta.text}`}
        >
          {meta.label}
        </span>
        <span
          className="block truncate text-right font-mono text-[10.5px] muted"
          dir="ltr"
        >
          {detail}
        </span>
        <span
          className={`mt-1 flex items-center gap-1 text-[10px] leading-4 ${aiTone}`}
        >
          <Icon name="cpu" size={10} className="shrink-0" />
          <span className="truncate">{aiLabel}</span>
        </span>
      </span>
    </Link>
  );
}
