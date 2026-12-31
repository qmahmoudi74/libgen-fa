"use client";

import { useEffect, useRef } from "react";

const HIDE_DELAY_MS = 1100;
const EDGE_HOVER_PX = 24;

/**
 * اسکرول‌بار شناور (Overlay) برای صفحه:
 * اسکرول‌بار بومی مرورگر پنهان است تا عرض صفحه تغییر نکند؛ این نوار فقط هنگام اسکرول
 * یا نزدیک‌شدن نشانگر به لبهٔ چپ (سمت اسکرول در RTL) ظاهر می‌شود و قابل کشیدن است.
 */
export function OverlayScrollbar() {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return;

    let raf = 0;
    let hideTimer: number | null = null;
    let dragging = false;

    const clearHideTimer = () => {
      if (hideTimer !== null) {
        window.clearTimeout(hideTimer);
        hideTimer = null;
      }
    };

    const update = (): boolean => {
      const doc = document.documentElement;
      const view = window.innerHeight;
      const full = doc.scrollHeight;
      const max = full - view;
      if (max <= 4) {
        track.dataset.visible = "false";
        return false;
      }
      const trackHeight = view - 8;
      const thumbHeight = Math.max(42, Math.round((view / full) * trackHeight));
      const top = 4 + (window.scrollY / max) * (trackHeight - thumbHeight);
      thumb.style.height = `${thumbHeight}px`;
      thumb.style.transform = `translate3d(0, ${top}px, 0)`;
      return true;
    };

    const show = () => {
      if (update()) track.dataset.visible = "true";
    };

    const scheduleHide = (delay = HIDE_DELAY_MS) => {
      clearHideTimer();
      hideTimer = window.setTimeout(() => {
        hideTimer = null;
        if (!dragging) track.dataset.visible = "false";
      }, delay);
    };

    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        show();
        scheduleHide();
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragging) return;
      if (e.clientX <= EDGE_HOVER_PX) {
        show();
        scheduleHide(1600);
      }
    };

    const onThumbPointerDown = (e: PointerEvent) => {
      if (!update()) return;
      e.preventDefault();
      dragging = true;
      clearHideTimer();
      track.dataset.visible = "true";
      track.dataset.dragging = "true";
      const startY = e.clientY;
      const startScroll = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const trackHeight = window.innerHeight - 8;
      const thumbHeight = thumb.getBoundingClientRect().height;
      const travel = Math.max(1, trackHeight - thumbHeight);

      thumb.setPointerCapture(e.pointerId);

      const onMove = (ev: PointerEvent) => {
        const delta = ev.clientY - startY;
        window.scrollTo({
          top: startScroll + (delta / travel) * max,
          behavior: "instant",
        });
      };
      const onEnd = () => {
        dragging = false;
        track.dataset.dragging = "false";
        thumb.removeEventListener("pointermove", onMove);
        thumb.removeEventListener("pointerup", onEnd);
        thumb.removeEventListener("pointercancel", onEnd);
        show();
        scheduleHide(900);
      };

      thumb.addEventListener("pointermove", onMove);
      thumb.addEventListener("pointerup", onEnd);
      thumb.addEventListener("pointercancel", onEnd);
    };

    const onThumbEnter = () => {
      show();
      clearHideTimer();
    };
    const onThumbLeave = () => scheduleHide(500);

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    thumb.addEventListener("pointerdown", onThumbPointerDown);
    thumb.addEventListener("pointerenter", onThumbEnter);
    thumb.addEventListener("pointerleave", onThumbLeave);
    const observer = new ResizeObserver(() => {
      if (!dragging) update();
    });
    observer.observe(document.body);

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      clearHideTimer();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
      window.removeEventListener("pointermove", onPointerMove);
      thumb.removeEventListener("pointerdown", onThumbPointerDown);
      thumb.removeEventListener("pointerenter", onThumbEnter);
      thumb.removeEventListener("pointerleave", onThumbLeave);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={trackRef}
      className="overlay-scrollbar"
      data-visible="false"
      data-dragging="false"
      aria-hidden="true"
    >
      <div ref={thumbRef} className="overlay-scrollbar-thumb" />
    </div>
  );
}
