"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import {
  parseBookmarks,
  THEME_EVENT,
  useBookmarksRaw,
  useIsDark,
} from "@/lib/client-store";
import { HealthPill } from "./HealthPill";
import { Icon, type IconName } from "./Icon";
import { useToast } from "./Toast";

const GROUPS: Array<{
  label: string;
  items: Array<{
    href: string;
    label: string;
    icon: IconName;
    tone: string;
    badge?: boolean;
  }>;
}> = [
  {
    label: "کاوش",
    items: [
      { href: "/", label: "خانه", icon: "house", tone: "text-brand" },
      {
        href: "/for-you",
        label: "پیشنهادهای من",
        icon: "brain",
        tone: "text-violet",
      },
      {
        href: "/search",
        label: "جست‌وجو",
        icon: "search",
        tone: "text-emerald",
      },
      {
        href: "/latest",
        label: "تازه‌ها و تغییرات",
        icon: "history",
        tone: "text-gold",
      },
    ],
  },
  {
    label: "ابزارها",
    items: [
      {
        href: "/batch",
        label: "جست‌وجوی دسته‌ای",
        icon: "listChecks",
        tone: "text-brand",
      },
      {
        href: "/bookmarks",
        label: "نشانک‌ها",
        icon: "bookmark",
        badge: true,
        tone: "text-rose",
      },
    ],
  },
  {
    label: "سامانه",
    items: [
      {
        href: "/status",
        label: "وضعیت سامانه",
        icon: "pulse",
        tone: "text-emerald",
      },
      {
        href: "/docs",
        label: "مستندات API",
        icon: "code",
        tone: "text-violet",
      },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function closeDrawer() {
  const toggle = document.getElementById(
    "nav-drawer",
  ) as HTMLInputElement | null;
  if (toggle) toggle.checked = false;
}

export function Sidebar() {
  const pathname = usePathname();
  const rawBookmarks = useBookmarksRaw();
  const toast = useToast();
  const bookmarkCount = useMemo(
    () => parseBookmarks(rawBookmarks).length,
    [rawBookmarks],
  );
  const dark = useIsDark();

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("libgen-fa-theme", next ? "dark" : "light");
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(THEME_EVENT));
    toast({
      kind: "info",
      title: next ? "حالت تیره فعال شد" : "حالت روشن فعال شد",
    });
  }

  return (
    <>
      {/* چک‌باکس مخفی برای باز/بسته کردن کشوی منو در موبایل */}
      <input type="checkbox" id="nav-drawer" className="peer sr-only" />

      {/* نوار بالای موبایل */}
      <div className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b divider bg-sidebar/92 px-4 backdrop-blur-xl lg:hidden">
        <label
          htmlFor="nav-drawer"
          className="btn btn-sm !px-2.5"
          aria-label="باز کردن منو"
        >
          <Icon name="sidebarSimple" size={18} mirrored />
        </label>
        <Link href="/" className="flex items-center gap-2 no-underline">
          <span className="brand-mark size-8 rounded-lg">
            <Icon name="bookOpen" size={16} />
          </span>
          <span className="flex flex-col justify-center">
            <span className="font-display text-[18px] font-bold leading-[1.2]">
              کتابخانهٔ فارسی
            </span>
            <span
              className="text-[8.5px] font-medium leading-3 tracking-[0.08em] muted"
              dir="ltr"
            >
              Library Genesis
            </span>
          </span>
        </Link>
        <span className="flex-1" />
        <button
          type="button"
          onClick={toggleTheme}
          className="btn btn-sm btn-icon"
          aria-label={dark ? "حالت روشن" : "حالت تیره"}
        >
          {dark ? (
            <Icon name="sun" size={16} />
          ) : (
            <Icon name="moon" size={16} />
          )}
        </button>
      </div>

      {/* پردهٔ تیره پشت کشوی موبایل */}
      <label
        htmlFor="nav-drawer"
        className="fixed inset-0 z-40 hidden bg-black/65 backdrop-blur-sm peer-checked:block lg:!hidden"
        aria-label="بستن منو"
      />

      {/* سایدبار راست */}
      <aside className="fixed right-0 top-0 z-50 flex h-screen w-[272px] flex-col border-l divider bg-sidebar transition-transform duration-300 max-lg:translate-x-full peer-checked:translate-x-0 lg:translate-x-0">
        <div className="flex h-16 items-center gap-2.5 border-b divider px-4">
          <span className="brand-mark size-9">
            <Icon name="bookOpen" size={18} />
          </span>
          <div className="flex min-w-0 flex-col justify-center">
            <Link
              href="/"
              onClick={closeDrawer}
              className="font-display block truncate text-[20px] font-bold leading-[1.2] no-underline"
            >
              کتابخانهٔ فارسی
            </Link>
            <span
              className="block text-[9.5px] font-medium leading-4 tracking-[0.08em] muted"
              dir="ltr"
            >
              Library Genesis
            </span>
          </div>
          <label
            htmlFor="nav-drawer"
            className="btn btn-ghost btn-sm mr-auto lg:hidden"
            aria-label="بستن منو"
          >
            <Icon name="x" size={16} />
          </label>
        </div>

        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 py-4">
          {GROUPS.map((group, groupIndex) => (
            <div
              key={group.label}
              className={groupIndex > 0 ? "mt-4 border-t divider pt-4" : ""}
            >
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-wider muted">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map(({ href, label, icon, tone, badge }) => {
                  const active = isActive(pathname, href);
                  const count = badge ? bookmarkCount : 0;
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={closeDrawer}
                      aria-current={active ? "page" : undefined}
                      className={`nav-item ${active ? "nav-item-active" : ""}`}
                    >
                      {active && <span className="nav-item-bar" />}
                      <Icon
                        name={icon}
                        size={17}
                        className={`shrink-0 ${active ? tone : "opacity-75"}`}
                      />
                      <span className="truncate">{label}</span>
                      {count > 0 && (
                        <span className="num mr-auto rounded-md bg-surface px-1.5 py-0.5 text-[10.5px] font-bold text-muted">
                          {count}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-2 border-t divider p-3">
          <HealthPill />
          <button
            type="button"
            onClick={toggleTheme}
            className="btn w-full !justify-start"
            aria-pressed={dark}
          >
            {dark ? (
              <Icon name="sun" size={16} className="text-gold" />
            ) : (
              <Icon name="moon" size={16} className="text-violet" />
            )}
            {dark ? "حالت روشن" : "حالت تیره"}
          </button>
        </div>
      </aside>
    </>
  );
}
