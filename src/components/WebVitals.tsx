"use client";

import { useReportWebVitals } from "next/web-vitals";
import { useCallback, useEffect, useRef } from "react";

const TRACKED = new Set(["TTFB", "FCP", "LCP", "CLS", "INP"]);

interface PendingMetric {
  name: string;
  value: number;
}

/**
 * گزارش Web Vitals به اندپوینت سبک /api/vitals (بدون داده شخصی).
 * مقادیر تا آرام‌گرفتن متریک‌ها تجمیع و سپس یک‌بار (و هنگام بستن صفحه) ارسال می‌شوند
 * تا تعداد درخواست‌ها کم و p75 در صفحهٔ وضعیت واقعی بماند.
 */
export function WebVitals() {
  const pending = useRef(new Map<string, PendingMetric>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const entries = [...pending.current.values()];
    pending.current.clear();
    for (const metric of entries) {
      const payload = JSON.stringify({
        name: metric.name,
        value: metric.value,
        path: window.location.pathname,
      });
      try {
        if (navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          if (navigator.sendBeacon("/api/vitals", blob)) continue;
        }
        void fetch("/api/vitals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      } catch {
        // گزارش متریک نباید تجربهٔ کاربر را مختل کند
      }
    }
  }, []);

  const handle = useCallback(
    (metric: { name: string; value: number; rating?: string }) => {
      if (!TRACKED.has(metric.name) || !Number.isFinite(metric.value)) return;
      if (process.env.NODE_ENV === "development" && metric.name === "LCP") {
        console.debug(
          `[web-vitals] ${metric.name}=${Math.round(metric.value)}ms (${metric.rating ?? "-"})`,
        );
      }
      pending.current.set(metric.name, {
        name: metric.name,
        value: metric.value,
      });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 1400);
    },
    [flush],
  );

  useReportWebVitals(handle);

  useEffect(() => {
    const onHide = () => flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [flush]);

  return null;
}
