import Link from "next/link";
import { OBJECT_LABELS, OBJECTS } from "@/lib/constants";
import { formatNumber } from "@/lib/format";
import { FadeRow } from "./FadeRow";
import { Icon, type IconName } from "./Icon";

const TAB_ICONS = {
  f: "files",
  e: "bookOpen",
  s: "books",
  a: "user",
  p: "buildings",
  w: "penNib",
} as const satisfies Record<string, IconName>;

export function TabsNav({
  active,
  counts,
  preserve,
  basePath = "/search",
}: {
  active: string;
  counts: Partial<Record<string, number>>;
  preserve: string;
  basePath?: string;
}) {
  return (
    <FadeRow className="-mb-px flex w-full gap-1 border-b divider">
      {(OBJECTS as readonly string[]).map((tab) => {
        const params = new URLSearchParams(preserve);
        params.set("curtab", tab);
        params.delete("page");
        const isActive = tab === active;
        const icon = TAB_ICONS[tab as keyof typeof TAB_ICONS];
        return (
          <Link
            key={tab}
            href={`${basePath}?${params.toString()}`}
            aria-current={isActive ? "page" : undefined}
            className={`relative flex items-center gap-1.5 whitespace-nowrap px-3.5 pb-3 pt-2 text-[13px] no-underline transition-colors ${
              isActive ? "font-bold text-ink" : "muted hover:text-ink"
            }`}
          >
            <Icon
              name={icon}
              size={15}
              className={isActive ? "text-brand" : "opacity-70"}
            />
            {OBJECT_LABELS[tab as keyof typeof OBJECT_LABELS]}
            <span
              className={`num rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                isActive ? "bg-brandsoft text-brand" : "bg-surface2 text-muted"
              }`}
            >
              {formatNumber(counts[tab] ?? 0)}
            </span>
            {isActive && (
              <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-full bg-gradient-to-l from-brand to-violet" />
            )}
          </Link>
        );
      })}
    </FadeRow>
  );
}
