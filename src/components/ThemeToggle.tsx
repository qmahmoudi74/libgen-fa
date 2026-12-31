"use client";

import { THEME_EVENT, useIsDark } from "@/lib/client-store";
import { Icon } from "./Icon";

export function ThemeToggle() {
  const dark = useIsDark();

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("libgen-fa-theme", next ? "dark" : "light");
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="btn btn-sm shrink-0"
      aria-label="تغییر تم"
      title="تغییر تم"
    >
      {dark ? <Icon name="sun" size={16} /> : <Icon name="moon" size={16} />}
    </button>
  );
}
