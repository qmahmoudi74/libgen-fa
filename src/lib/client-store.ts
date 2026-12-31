"use client";

import { useSyncExternalStore } from "react";

export const BOOKMARK_KEY = "libgen-fa:bookmarks";
export const BOOKMARK_EVENT = "bookmarks-changed";
export const THEME_EVENT = "theme-changed";

export interface BookmarkItem {
  id: string;
  title: string;
  href: string;
  cover?: string;
  md5?: string;
  authors?: string;
  language?: string;
}

function subscribe(cb: () => void) {
  window.addEventListener(BOOKMARK_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(BOOKMARK_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getRaw() {
  try {
    return localStorage.getItem(BOOKMARK_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseBookmarks(raw: string): BookmarkItem[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookmarkItem[]) : [];
  } catch {
    return [];
  }
}

export function readBookmarks(): BookmarkItem[] {
  return parseBookmarks(getRaw());
}

export function writeBookmarks(items: BookmarkItem[]) {
  localStorage.setItem(BOOKMARK_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(BOOKMARK_EVENT));
}

export function useBookmarksRaw() {
  return useSyncExternalStore(subscribe, getRaw, () => "[]");
}

function subscribeTheme(cb: () => void) {
  window.addEventListener(THEME_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(THEME_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function getDark() {
  return document.documentElement.classList.contains("dark");
}

export function useIsDark() {
  return useSyncExternalStore(subscribeTheme, getDark, () => false);
}
