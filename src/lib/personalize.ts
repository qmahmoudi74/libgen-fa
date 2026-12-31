"use client";

import { useMemo, useSyncExternalStore } from "react";
import { extractKeywords, foldText } from "./ai";
import { normalizeLanguage } from "./format";

const STORAGE_KEY = "libgen-fa:activity";
const ACTIVITY_EVENT = "activity-changed";
const MAX_EVENTS = 80;

export type ActivityType = "search" | "view" | "bookmark" | "interest";

export interface ActivityEvent {
  type: ActivityType;
  text: string;
  title?: string;
  author?: string;
  lang?: string;
  at: number;
}

function subscribe(callback: () => void) {
  window.addEventListener(ACTIVITY_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(ACTIVITY_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getRaw() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseActivity(raw: string): ActivityEvent[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ActivityEvent =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as ActivityEvent).type === "string" &&
        typeof (item as ActivityEvent).text === "string" &&
        typeof (item as ActivityEvent).at === "number",
    );
  } catch {
    return [];
  }
}

export function readActivity(): ActivityEvent[] {
  return parseActivity(getRaw());
}

function writeActivity(events: ActivityEvent[]) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(events.slice(-MAX_EVENTS)),
    );
    window.dispatchEvent(new Event(ACTIVITY_EVENT));
  } catch {
    // حافظه در دسترس نیست؛ بی‌صدا رد می‌شود
  }
}

function eventKey(ev: Pick<ActivityEvent, "type" | "text">) {
  return `${ev.type}:${foldText(ev.text).slice(0, 80)}`;
}

/** ثبت یک رویداد؛ رویداد مشابه قبلی جایگزین می‌شود تا فهرست تازه و بدون تکرار بماند */
export function recordActivity(input: Omit<ActivityEvent, "at">) {
  const key = eventKey(input);
  const events = readActivity().filter((ev) => eventKey(ev) !== key);
  events.push({ ...input, at: Date.now() });
  writeActivity(events);
}

export function clearActivity() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event(ACTIVITY_EVENT));
  } catch {
    // ignore
  }
}

export function useActivityRaw() {
  return useSyncExternalStore(subscribe, getRaw, () => "[]");
}

export function useActivity(): ActivityEvent[] {
  const raw = useActivityRaw();
  return useMemo(() => parseActivity(raw), [raw]);
}

export interface KeywordWeight {
  keyword: string;
  weight: number;
  count: number;
}

export interface UserProfile {
  keywords: string[];
  keywordWeights: KeywordWeight[];
  languages: string[];
  recentSearches: string[];
  recentTitles: string[];
  interests: string[];
  eventCount: number;
  hasSignal: boolean;
}

/** خلاصهٔ پروفایل کاربر از رویدادهای اخیر (برای نمایش و ساخت درخواست پیشنهاد) */
export function buildProfile(events: ActivityEvent[]): UserProfile {
  const keywordWeights = new Map<string, KeywordWeight>();
  const languageWeights = new Map<string, number>();
  const recentSearches: string[] = [];
  const recentTitles: string[] = [];
  const interests: string[] = [];

  for (const ev of events) {
    const text = [ev.title, ev.author, ev.text].filter(Boolean).join(" ");
    const weight =
      ev.type === "search"
        ? 1.2
        : ev.type === "interest"
          ? 1.8
          : ev.type === "bookmark"
            ? 2
            : 1.6;
    for (const keyword of extractKeywords(text, 6)) {
      const folded = foldText(keyword);
      const current = keywordWeights.get(folded) ?? {
        keyword,
        weight: 0,
        count: 0,
      };
      current.weight += weight;
      current.count += 1;
      // نمایش با شکل اصلی (نیم‌فاصله حفظ می‌شود)
      if (!current.keyword.includes("\u200c") && keyword.includes("\u200c")) {
        current.keyword = keyword;
      }
      keywordWeights.set(folded, current);
    }
    const lang = normalizeLanguage(ev.lang);
    if (lang)
      languageWeights.set(lang, (languageWeights.get(lang) ?? 0) + weight);
  }

  const pushUnique = (list: string[], value: string, max: number) => {
    const clean = value.trim();
    if (!clean) return;
    if (list.some((item) => foldText(item) === foldText(clean))) return;
    if (list.length < max) list.push(clean);
  };

  for (const ev of [...events].reverse()) {
    if (ev.type === "search") pushUnique(recentSearches, ev.text, 4);
    if (ev.type === "interest") pushUnique(interests, ev.text, 8);
    if (ev.type === "view" || ev.type === "bookmark") {
      pushUnique(recentTitles, ev.title ?? ev.text, 8);
    }
  }

  const sortedKeywords = [...keywordWeights.values()].sort(
    (a, b) => b.weight - a.weight,
  );

  return {
    keywords: sortedKeywords.slice(0, 8).map((item) => item.keyword),
    keywordWeights: sortedKeywords.slice(0, 8),
    languages: [...languageWeights.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([lang]) => lang),
    recentSearches,
    recentTitles,
    interests,
    eventCount: events.length,
    hasSignal: events.length > 0,
  };
}

/** متن معنایی پروفایل برای ارسال به مدل سرور (آخرین رویدادها در اولویت) */
export function buildSeedText(events: ActivityEvent[]): string {
  const parts: string[] = [];
  for (const ev of [...events].reverse()) {
    if (ev.type === "search" || ev.type === "interest") {
      parts.push(ev.text);
    } else {
      parts.push([ev.title ?? ev.text, ev.author].filter(Boolean).join(" "));
    }
    if (parts.length >= 10) break;
  }
  return parts.join(" | ").slice(0, 700);
}

/** عبارت‌های پیشنهادی برای جست‌وجوی کاندید در بالادست (علاقه‌ها، جست‌وجوها و کلیدواژه‌ها) */
export function buildCandidateQueries(profile: UserProfile): string[] {
  const list: string[] = [];
  for (const value of [
    ...profile.interests,
    ...profile.recentSearches,
    ...profile.keywords,
  ]) {
    const clean = value.trim();
    if (clean.length < 2) continue;
    if (list.some((item) => foldText(item) === foldText(clean))) continue;
    list.push(clean);
    if (list.length >= 3) break;
  }
  return list;
}

/** فعال/غیرفعال کردن یک عبارت علاقه */
export function toggleInterest(keyword: string): "added" | "removed" | null {
  const clean = keyword.replace(/\s+/g, " ").trim();
  if (clean.length < 2) return null;
  const events = readActivity();
  const exists = events.some(
    (ev) => ev.type === "interest" && foldText(ev.text) === foldText(clean),
  );
  if (exists) {
    writeActivity(
      events.filter(
        (ev) =>
          !(ev.type === "interest" && foldText(ev.text) === foldText(clean)),
      ),
    );
    return "removed";
  }
  events.push({ type: "interest", text: clean, at: Date.now() });
  writeActivity(events);
  return "added";
}

/** افزودن علاقهٔ جدید (اگر از قبل نباشد) */
export function addInterest(keyword: string): boolean {
  const clean = keyword.replace(/\s+/g, " ").trim();
  if (clean.length < 2) return false;
  const events = readActivity();
  const exists = events.some(
    (ev) => ev.type === "interest" && foldText(ev.text) === foldText(clean),
  );
  if (exists) return false;
  events.push({ type: "interest", text: clean, at: Date.now() });
  writeActivity(events);
  return true;
}

export function recordSearchActivity(query: string) {
  const clean = query.replace(/\s+/g, " ").trim();
  if (clean.length < 2) return;
  recordActivity({ type: "search", text: clean });
}

export function recordViewActivity(input: {
  title: string;
  author?: string;
  lang?: string;
}) {
  recordActivity({
    type: "view",
    text: input.title,
    title: input.title,
    author: input.author,
    lang: normalizeLanguage(input.lang),
  });
}

export function recordBookmarkActivity(input: {
  title: string;
  author?: string;
  lang?: string;
}) {
  recordActivity({
    type: "bookmark",
    text: input.title,
    title: input.title,
    author: input.author,
    lang: normalizeLanguage(input.lang),
  });
}
