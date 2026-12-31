"use client";

import { useState } from "react";
import { baseUrl } from "@/lib/config";
import type { DownloadInfo } from "@/lib/types";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";
import { useToast } from "./Toast";

export function DownloadButton({ md5 }: { md5: string }) {
  const [info, setInfo] = useState<DownloadInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/download?md5=${md5}`);
      const data = (await res.json()) as DownloadInfo & { error?: string };
      if (!res.ok) throw new Error(data.error || "خطا در دریافت لینک");
      setInfo(data);
      if (data.downloadUrl) {
        toast({ kind: "success", title: "لینک دانلود آماده شد" });
      } else {
        toast({
          kind: "info",
          title: "لینک مستقیمی یافت نشد",
          description: "از صفحهٔ اصلی لینک‌ها امتحان کن.",
        });
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "خطا";
      setError(message);
      toast({
        kind: "error",
        title: "دریافت لینک ناموفق بود",
        description: message,
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={load}
        disabled={loading}
        className="btn btn-primary btn-lg w-full"
        aria-busy={loading}
      >
        {loading ? (
          <Icon name="spinner" size={18} className="animate-spin" />
        ) : (
          <Icon name="download" size={18} />
        )}
        {loading ? "در حال دریافت لینک…" : "دریافت لینک دانلود"}
      </button>
      {error && (
        <p className="badge badge-rose w-full justify-center whitespace-normal py-2 text-center leading-5">
          {error}
        </p>
      )}

      {info && (
        <div className="space-y-2.5 rise">
          {info.downloadUrl ? (
            <>
              <a
                href={info.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-emerald w-full"
              >
                <Icon name="download" size={16} /> دانلود فایل
              </a>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[10.5px] muted">
                  <Icon name="shieldCheck" size={12} className="text-emerald" />{" "}
                  لینک موقت از سرور اصلی
                </span>
                <CopyButton text={info.downloadUrl} label="کپی لینک" />
              </div>
            </>
          ) : (
            <p className="text-xs muted">
              لینک مستقیمی در صفحهٔ بالادستی یافت نشد.
            </p>
          )}
          <a
            href={`${baseUrl()}/ads.php?md5=${md5}`}
            target="_blank"
            rel="noreferrer"
            className="link flex items-center justify-center gap-1 text-xs"
          >
            <Icon name="arrowSquareOut" size={12} /> صفحهٔ لینک‌ها در سایت اصلی
          </a>
          {info.bibtex && (
            <details className="soft p-3 text-xs">
              <summary className="cursor-pointer font-bold">
                استناد BibTeX
              </summary>
              <pre
                className="scroll-thin mt-2 overflow-x-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-6"
                dir="ltr"
              >
                {info.bibtex}
              </pre>
              <CopyButton
                text={info.bibtex}
                label="کپی استناد"
                className="mt-2"
              />
            </details>
          )}
        </div>
      )}
    </div>
  );
}
