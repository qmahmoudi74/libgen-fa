"use client";

import { useEffect } from "react";
import { recordSearchActivity, recordViewActivity } from "@/lib/personalize";

/** ثبت بی‌صدای جست‌وجو در پروفایل شخصی (localStorage) */
export function RecordSearch({ query }: { query: string }) {
  useEffect(() => {
    recordSearchActivity(query);
  }, [query]);
  return null;
}

/** ثبت بی‌صدای بازدید کتاب برای شخصی‌سازی پیشنهادها */
export function RecordView({
  title,
  author,
  lang,
}: {
  title: string;
  author?: string;
  lang?: string;
}) {
  useEffect(() => {
    recordViewActivity({ title, author, lang });
  }, [title, author, lang]);
  return null;
}
