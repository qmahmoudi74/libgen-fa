"use client";

import { useMemo } from "react";
import {
  type BookmarkItem,
  parseBookmarks,
  useBookmarksRaw,
  writeBookmarks,
} from "@/lib/client-store";
import { recordBookmarkActivity } from "@/lib/personalize";
import { Icon } from "./Icon";
import { useToast } from "./Toast";
import { Tooltip } from "./Tooltip";

export type { BookmarkItem } from "@/lib/client-store";
export { readBookmarks, writeBookmarks } from "@/lib/client-store";

export function FavoriteButton({
  item,
  className = "",
}: {
  item: BookmarkItem;
  className?: string;
}) {
  const raw = useBookmarksRaw();
  const items = useMemo(() => parseBookmarks(raw), [raw]);
  const toast = useToast();
  const saved = items.some((b) => b.id === item.id);
  const label = saved ? "حذف از نشانک‌ها" : "افزودن به نشانک‌ها";

  function toggle() {
    if (saved) {
      writeBookmarks(items.filter((b) => b.id !== item.id));
      toast({ kind: "info", title: "از نشانک‌ها حذف شد" });
      return;
    }
    writeBookmarks([item, ...items.filter((b) => b.id !== item.id)]);
    if (item.title) {
      recordBookmarkActivity({
        title: item.title,
        author: item.authors,
        lang: item.language,
      });
    }
    toast({
      kind: "success",
      title: "به نشانک‌ها اضافه شد",
      description: item.title.slice(0, 70),
    });
  }

  return (
    <Tooltip content={label}>
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        aria-pressed={saved}
        className={`btn btn-sm btn-icon ${saved ? "btn-bookmarked" : ""} ${className}`}
      >
        <Icon
          name="bookmark"
          size={15}
          weight={saved ? "fill" : "bold"}
          className={saved ? "bookmark-pop" : undefined}
        />
      </button>
    </Tooltip>
  );
}
