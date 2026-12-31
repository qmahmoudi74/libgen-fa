"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom";
  delay?: number;
}

/**
 * تولتیپ سبک و دسترس‌پذیر: با هاور یا فوکوس کیبورد ظاهر می‌شود، در پورتال رندر
 * می‌شود تا از برش‌خوردن در کارت‌های overflow-hidden جلوگیری شود و در لبه‌های صفحه
 * خودش را جابه‌جا می‌کند.
 */
export function Tooltip({
  content,
  children,
  side = "top",
  delay = 220,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, ready: false });
  const anchorRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const show = useCallback(() => {
    clear();
    timer.current = setTimeout(() => setOpen(true), delay);
  }, [clear, delay]);

  const hide = useCallback(() => {
    clear();
    setOpen(false);
    setPos((prev) => ({ ...prev, ready: false }));
  }, [clear]);

  useEffect(() => clear, [clear]);

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;
    const rect = anchor.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let left = rect.left + rect.width / 2 - tipRect.width / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
    let top = rect.top - tipRect.height - 8;
    if (side === "bottom" || top < 8) top = rect.bottom + 8;
    setPos({ top, left, ready: true });
  }, [open, side]);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: این پوشش فقط شنونده‌های هاور/فوکوس را به کنترل داخلش منتقل می‌کند.
    <span
      ref={anchorRef}
      className="inline-flex"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      onPointerDown={hide}
    >
      {children}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            className="tooltip"
            style={{
              top: pos.top,
              left: pos.left,
              opacity: pos.ready ? 1 : 0,
            }}
          >
            {content}
          </div>,
          document.body,
        )}
    </span>
  );
}
