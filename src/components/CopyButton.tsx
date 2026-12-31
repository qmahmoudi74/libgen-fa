"use client";

import { useState } from "react";
import { Icon } from "./Icon";
import { useToast } from "./Toast";

export function CopyButton({
  text,
  label = "کپی",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast({ kind: "success", title: "در حافظه کپی شد" });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      toast({ kind: "error", title: "کپی ناموفق بود" });
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={`btn btn-sm ${copied ? "btn-emerald" : ""} ${className}`}
    >
      {copied ? (
        <Icon name="check" size={14} />
      ) : (
        <Icon name="copy" size={14} />
      )}
      {copied ? "کپی شد" : label}
    </button>
  );
}
