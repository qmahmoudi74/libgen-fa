"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "idle" | "active" | "done";

/**
 * نوار پیشرفت باریک بالای صفحه هنگام جابه‌جایی بین صفحات داخلی.
 * با کلیک روی لینک‌های داخلی یا رویداد popstate فعال می‌شود و با تغییر مسیر
 * (pathname یا query) کامل و محو می‌شود.
 */
export function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams.toString();
  const [phase, setPhase] = useState<Phase>("idle");
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (doneTimer.current) clearTimeout(doneTimer.current);
    if (safetyTimer.current) clearTimeout(safetyTimer.current);
  }, []);

  const start = useCallback(() => {
    clearTimers();
    setPhase("active");
    // اگر مسیر عوض نشد (مثلاً ناوبری لغو شد) نوار برای همیشه نماند
    safetyTimer.current = setTimeout(() => setPhase("idle"), 12_000);
  }, [clearTimers]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
        return;
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      if (anchor.getAttribute("target") === "_blank") return;
      if (anchor.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      )
        return;
      start();
    };
    const onCustom = () => start();
    const onPop = () => start();
    document.addEventListener("click", onClick, true);
    window.addEventListener("libgen:nav-start", onCustom);
    window.addEventListener("popstate", onPop);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("libgen:nav-start", onCustom);
      window.removeEventListener("popstate", onPop);
    };
  }, [start]);

  // با تغییر مسیر، نوار را کامل کن
  // biome-ignore lint/correctness/useExhaustiveDependencies: pathname/searchKey تغییر مسیر را نشان می‌دهند
  useEffect(() => {
    setPhase((current) => {
      if (current !== "active") return current;
      clearTimers();
      doneTimer.current = setTimeout(() => setPhase("idle"), 360);
      return "done";
    });
    return () => {
      if (doneTimer.current) clearTimeout(doneTimer.current);
    };
  }, [pathname, searchKey, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  return (
    <div className="route-progress" data-phase={phase} aria-hidden="true">
      <span className="route-progress-bar" />
    </div>
  );
}
