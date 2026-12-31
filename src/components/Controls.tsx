"use client";

import type { ReactNode } from "react";
import { Icon } from "./Icon";

/** چک‌باکس سفارشی با فوکوس کیبورد و انیمیشن */
export function Checkbox({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
  className = "",
  ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <label
      className={`checkbox-row ${disabled ? "pointer-events-none opacity-50" : ""} ${className}`}
    >
      <input
        type="checkbox"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="checkbox-box" aria-hidden="true">
        <Icon name="check" size={12} />
      </span>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="block text-xs font-medium">{label}</span>}
          {hint && (
            <span className="mt-0.5 block text-[10.5px] leading-5 muted">
              {hint}
            </span>
          )}
        </span>
      )}
    </label>
  );
}

/** سوییچ سفارشی (برای گزینه‌های روشن/خاموش) */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled = false,
  className = "",
  ariaLabel,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <label
      className={`checkbox-row items-start ${disabled ? "pointer-events-none opacity-50" : ""} ${className}`}
    >
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        aria-checked={checked}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch-track mt-0.5" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
      {(label || hint) && (
        <span className="min-w-0">
          {label && <span className="block text-xs font-medium">{label}</span>}
          {hint && (
            <span className="mt-0.5 block text-[10.5px] leading-5 muted">
              {hint}
            </span>
          )}
        </span>
      )}
    </label>
  );
}

/** نشانگر لودینگ درون‌خطی هم‌راستا با دیزاین سیستم */
export function InlineLoader({
  label = "در حال بارگذاری…",
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={`inline-flex items-center gap-2 text-xs muted ${className}`}
    >
      <Icon name="spinner" size={14} className="animate-spin text-brand" />
      {label}
    </span>
  );
}

/** اسپینر دکمه‌ها */
export function ButtonSpinner({ size = 15 }: { size?: number }) {
  return (
    <Icon
      name="spinner"
      size={size}
      className="animate-spin"
      aria-hidden="true"
    />
  );
}
