import Link from "next/link";
import { formatBytes, formatDate, formatNumber } from "@/lib/format";
import { Icon } from "./Icon";

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav className="topline" aria-label="مسیر صفحه">
      {items.map((item, index) => (
        <span
          key={item.href ?? item.label}
          className="flex items-center gap-1.5"
        >
          {index > 0 && (
            <Icon name="caretLeft" size={12} className="opacity-40" />
          )}
          {item.href ? (
            <Link href={item.href}>{item.label}</Link>
          ) : (
            <span className="text-ink opacity-80">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  subtitle,
  icon,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <span className="eyebrow mb-2">{eyebrow}</span>}
        <h2 className="section-title flex items-center gap-2">
          {icon && <span className="text-brand">{icon}</span>}
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-xs muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  icon,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b divider pb-5">
      <div className="max-w-2xl">
        {eyebrow && <span className="eyebrow mb-3">{eyebrow}</span>}
        <h1 className="flex items-center gap-3 text-2xl font-bold tracking-tight md:text-[27px]">
          {icon && (
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4b8dfb] to-[#2563eb] text-white shadow-[0_10px_24px_-12px_#3b82f6]">
              {icon}
            </span>
          )}
          {title}
        </h1>
        {description && (
          <p className="mt-2 text-[13px] muted leading-8">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function StateCard({
  kind,
  title,
  message,
  action,
}: {
  kind: "error" | "empty";
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card p-10 text-center md:p-12">
      <span
        className={`icon-tile mx-auto mb-4 size-14 rounded-2xl ${
          kind === "error" ? "icon-tile-rose" : "icon-tile-brand"
        }`}
      >
        {kind === "error" ? (
          <Icon name="warningCircle" size={26} />
        ) : (
          <Icon name="tray" size={26} />
        )}
      </span>
      <p className="mb-2 text-base font-bold">{title}</p>
      <p className="mx-auto max-w-lg text-sm leading-8 muted">{message}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export interface MetaEntry {
  label: string;
  value?: string | number | null;
  dir?: "ltr" | "rtl" | "auto";
  format?: "number" | "bytes" | "date" | "text";
  icon?: React.ReactNode;
}

export function formatMeta(entry: MetaEntry): string {
  const { value, format } = entry;
  if (format === "number") return formatNumber(value);
  if (format === "bytes") return formatBytes(value);
  if (format === "date") return formatDate(String(value ?? ""), true);
  return String(value ?? "");
}

export function MetadataGrid({ entries }: { entries: MetaEntry[] }) {
  const visible = entries.filter(
    (e) =>
      e.value !== undefined &&
      e.value !== null &&
      e.value !== "" &&
      formatMeta(e) !== "—",
  );
  if (!visible.length) return null;
  return (
    <dl className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
      {visible.map((entry) => (
        <div
          key={entry.label}
          className="flex items-start justify-between gap-4 border-b divider py-2.5 text-sm last:border-b-0 sm:[&:nth-last-child(2)]:border-b-0"
        >
          <dt className="flex shrink-0 items-center gap-1.5 text-xs muted">
            {entry.icon && <span className="opacity-75">{entry.icon}</span>}
            {entry.label}
          </dt>
          <dd
            className={`break-words text-left text-[13px] font-medium ${
              entry.format === "date" ? "num" : ""
            }`}
            dir={entry.format === "date" ? "rtl" : (entry.dir ?? "auto")}
          >
            {formatMeta(entry)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** کارت آماری (KPI) به سبک داشبوردهای تیره */
export function StatCard({
  label,
  value,
  hint,
  icon,
  accent = false,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className="card flex items-start gap-3.5 p-4">
      {icon && (
        <span
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
            accent ? "bg-brandsoft text-brand" : "bg-surface2 text-muted"
          }`}
        >
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <p className="text-[11px] muted">{label}</p>
        <p className="num mt-0.5 truncate text-[22px] font-extrabold leading-9">
          {value}
        </p>
        {hint && (
          <p className="mt-1 line-clamp-2 text-[10.5px] leading-5 muted">
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
