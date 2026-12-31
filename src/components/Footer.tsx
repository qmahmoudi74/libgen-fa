import Link from "next/link";
import { baseUrl } from "@/lib/config";
import { Icon } from "./Icon";

export function Footer() {
  return (
    <footer className="mt-12 border-t divider">
      <div className="container-page flex flex-col gap-3 py-4 text-[11.5px] md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <span className="brand-mark size-7 rounded-lg">
            <Icon name="bookOpen" size={14} />
          </span>
          <span className="font-display text-[17px] font-bold leading-none">
            کتابخانهٔ فارسی
          </span>
          <span className="hidden muted sm:inline">
            · واسط فارسی Library Genesis
          </span>
        </div>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-1.5 muted">
          <Link
            href="/search"
            className="flex items-center gap-1.5 no-underline hover:text-brand"
          >
            <Icon name="search" size={13} /> جست‌وجو
          </Link>
          <Link
            href="/for-you"
            className="flex items-center gap-1.5 no-underline hover:text-brand"
          >
            <Icon name="brain" size={13} /> پیشنهادهای من
          </Link>
          <Link
            href="/docs"
            className="flex items-center gap-1.5 no-underline hover:text-brand"
          >
            <Icon name="code" size={13} /> مستندات API
          </Link>
          <Link
            href="/status"
            className="flex items-center gap-1.5 no-underline hover:text-brand"
          >
            <Icon name="pulse" size={13} /> وضعیت سامانه
          </Link>
          <Link
            href="/about"
            className="flex items-center gap-1.5 no-underline hover:text-brand"
          >
            <Icon name="info" size={13} /> دربارهٔ پروژه
          </Link>
          <a
            href={baseUrl()}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-mono no-underline hover:text-brand"
            dir="ltr"
          >
            {baseUrl().replace("https://", "")}
          </a>
        </nav>
      </div>
    </footer>
  );
}
