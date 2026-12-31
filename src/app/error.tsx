"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Icon } from "@/components/Icon";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[libgen-fa]", error);
  }, [error]);

  return (
    <div className="container-page py-24 text-center">
      <span className="icon-tile icon-tile-rose mx-auto mb-5 size-16 rounded-3xl">
        <Icon name="warningCircle" size={30} />
      </span>
      <h1 className="mb-2 text-2xl font-bold">مشکلی پیش آمد</h1>
      <p className="mx-auto mb-7 max-w-lg text-sm leading-8 muted">
        {error.message ||
          "خطای غیرمنتظره‌ای رخ داد. ممکن است سرور لایبجن موقتاً در دسترس نباشد؛ کمی بعد دوباره تلاش کن."}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={reset} className="btn btn-primary">
          <Icon name="arrowsClockwise" size={16} /> تلاش دوباره
        </button>
        <Link href="/status" className="btn btn-outline">
          <Icon name="shieldWarning" size={15} /> وضعیت سامانه
        </Link>
      </div>
    </div>
  );
}
