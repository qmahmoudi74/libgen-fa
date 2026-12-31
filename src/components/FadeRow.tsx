"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

/**
 * ردیف افقی با اسکرول نرم و «محوشدگی لبه» به‌جای برش ناگهانی محتوا.
 * وقتی محتوا از سمت چپ (ادامه در RTL) یا راست (بخش پیمایش‌شده) بیرون بزند،
 * همان لبه با ماسک CSS محو می‌شود و با رسیدن به انتهای ردیف، محو شدن تمام می‌شود.
 */
export function FadeRow({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState({ start: false, end: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 1) {
      setFade((prev) =>
        !prev.start && !prev.end ? prev : { start: false, end: false },
      );
      return;
    }
    const rtl = getComputedStyle(el).direction === "rtl";
    const offset = Math.abs(el.scrollLeft);
    const start = rtl ? offset > 1 : offset < max - 1;
    const end = rtl ? max - offset > 1 : offset > 1;
    setFade((prev) =>
      prev.start === start && prev.end === end ? prev : { start, end },
    );
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const raf = requestAnimationFrame(update);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    const mutations = new MutationObserver(update);
    mutations.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      mutations.disconnect();
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [update]);

  return (
    <div
      ref={ref}
      className={`fade-scroll ${className}`}
      data-fade-start={fade.start ? "true" : "false"}
      data-fade-end={fade.end ? "true" : "false"}
    >
      {children}
    </div>
  );
}
