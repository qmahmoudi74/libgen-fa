"use client";

import Link, { useLinkStatus } from "next/link";
import { Icon } from "./Icon";

function RefreshHint() {
  const { pending } = useLinkStatus();
  return pending ? (
    <Icon name="spinner" size={14} className="animate-spin" />
  ) : (
    <Icon name="arrowsClockwise" size={14} />
  );
}

/** دکمهٔ بررسی مجدد وضعیت با نشانگر انتظار درون‌لینکی (useLinkStatus) */
export function StatusRefreshButton({
  href = "/status?refresh=1",
  label = "بررسی مجدد",
}: {
  href?: string;
  label?: string;
}) {
  return (
    <Link href={href} className="btn btn-sm btn-primary">
      <RefreshHint /> {label}
    </Link>
  );
}
