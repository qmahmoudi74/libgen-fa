"use client";

import {
  type SyntheticEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Icon } from "./Icon";

const FALLBACK_AFTER_MS = 6000;

/**
 * کاور کتاب با افکت «بلور-اپ»:
 * تا وقتی تصویر کامل نشده، پس‌زمینهٔ شیمر و خود تصویر به‌صورت محو دیده می‌شود
 * و به‌محض بارگذاری، با ترنزیشن از حالت تار به واضح تغییر می‌کند.
 *
 * اگر کاور واقعی دیر کند یا خطا بدهد (فقط وقتی تصویر وارد دید شده)، نسخهٔ جلد
 * هنری تولیدی (placeholder=1) بارگذاری می‌شود؛ کاورِ لودشده هرگز جایگزین نمی‌شود.
 */
export function CoverImage({
  src,
  alt,
  className = "",
  priority = false,
}: {
  src?: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  const [fallbackFor, setFallbackFor] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [errorFor, setErrorFor] = useState<string | null>(null);
  const boxRef = useRef<HTMLSpanElement>(null);

  const useFallback =
    fallbackFor === src &&
    Boolean(src) &&
    !src?.includes("placeholder=1") &&
    Boolean(src?.startsWith("/api/covers"));
  const effectiveSrc = useFallback
    ? `${src}${src?.includes("?") ? "&" : "?"}placeholder=1`
    : src;

  // کاورِ کش‌شده ممکن است قبل از هیدراسیون کامل شده باشد
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) {
        img.classList.add("is-loaded");
        if (src) setLoadedSrc(src);
      }
    },
    [src],
  );

  // فقط برای کاورهایی که واقعاً وارد دید شده‌اند تایمر جایگزینی اجرا می‌شود؛
  // به‌محض لود شدن تصویر، افکت cleanup تایمر را لغو می‌کند.
  useEffect(() => {
    if (
      !src ||
      !src.startsWith("/api/covers") ||
      src.includes("placeholder=1") ||
      loadedSrc === src
    ) {
      return;
    }

    let timer: number | undefined;
    let observer: IntersectionObserver | undefined;
    let stopped = false;

    const arm = () => {
      timer = window.setTimeout(() => {
        if (!stopped) setFallbackFor(src);
      }, FALLBACK_AFTER_MS);
    };

    if (priority) {
      arm();
    } else if (typeof IntersectionObserver === "undefined") {
      arm();
    } else if (boxRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            arm();
          }
        },
        { rootMargin: "0px" },
      );
      observer.observe(boxRef.current);
    }

    return () => {
      stopped = true;
      observer?.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, [src, loadedSrc, priority]);

  if (!src) {
    return (
      <span
        className={`cover-box flex items-center justify-center text-muted ${className}`}
      >
        <Icon name="bookOpen" size={26} opacity={0.45} />
      </span>
    );
  }

  function handleLoad(e: SyntheticEvent<HTMLImageElement>) {
    e.currentTarget.classList.add("is-loaded");
    setLoadedSrc(src ?? null);
  }

  function handleError(e: SyntheticEvent<HTMLImageElement>) {
    if (
      src?.startsWith("/api/covers") &&
      !effectiveSrc?.includes("placeholder=1")
    ) {
      // خطای کاور واقعی: بی‌درنگ جلد هنری تولیدی را نشان بده
      setFallbackFor(src);
      return;
    }
    if (effectiveSrc) setErrorFor(effectiveSrc);
    e.currentTarget.style.display = "none";
  }

  const hasError = Boolean(effectiveSrc) && errorFor === effectiveSrc;

  return (
    <span
      ref={boxRef}
      className={`cover-box relative block overflow-hidden ${hasError ? "cover-error" : ""} ${className}`}
    >
      <span
        className="pointer-events-none absolute inset-0 flex items-center justify-center text-muted opacity-40"
        aria-hidden="true"
      >
        <Icon name="bookOpen" size={26} />
      </span>
      {/* کاورها از پروکسی /api/covers می‌آیند و به بهینه‌ساز تصویر Next نیاز ندارند. */}
      {/* biome-ignore lint/performance/noImgElement: تصاویر پروکسی‌شده و SVG جایگزین هستند. */}
      <img
        key={effectiveSrc}
        ref={ref}
        src={effectiveSrc}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        onLoad={handleLoad}
        onError={handleError}
        className="cover-img absolute inset-0 h-full w-full object-cover"
      />
      <span
        className="cover-shimmer pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
    </span>
  );
}
