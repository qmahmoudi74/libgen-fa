import "server-only";
import type { ObjectKey } from "./constants";
import { search } from "./search";
import type { BatchRow } from "./types";
import { safe, UpstreamError } from "./upstream";

export const MAX_BATCH_LINES = 50;

interface BatchOptions {
  strings: string[];
  objects: ObjectKey;
  searchin: "auto" | "isbn" | "md5" | "edonkey" | "doi";
  removeExtension?: boolean;
  removeBrackets?: boolean;
  removeWords?: string;
  wordLen?: number;
}

function cleanLine(line: string, o: BatchOptions): string {
  let value = line.trim();
  if (o.removeExtension) value = value.replace(/\.[a-z0-9]{1,8}$/i, "");
  if (o.removeBrackets) value = value.replace(/[[(][^\])]*[\])]/g, "");
  const words =
    o.removeWords
      ?.split(",")
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean) ?? [];
  if (words.length)
    value = value
      .split(/\s+/)
      .filter((w) => !words.includes(w.toLowerCase()))
      .join(" ");
  const minLen = o.wordLen ?? 0;
  if (minLen > 0)
    value = value
      .split(/\s+/)
      .filter((w) => w.length > minLen)
      .join(" ");
  return value.trim();
}

/** جست‌وجوی دسته‌ای به صورت محلی (چند درخواست GET موازی و محدود‌شده به بالادست) */
export async function batchSearch(options: BatchOptions): Promise<BatchRow[]> {
  const lines = options.strings
    .map((l) => cleanLine(l, options))
    .filter(Boolean);
  if (!lines.length) throw new UpstreamError("لیست عبارت‌ها خالی است", 400);
  if (lines.length > MAX_BATCH_LINES)
    throw new UpstreamError(`حداکثر ${MAX_BATCH_LINES} عبارت مجاز است`, 400);

  const tab: ObjectKey =
    options.searchin === "md5" || options.searchin === "edonkey"
      ? "f"
      : options.searchin === "isbn" || options.searchin === "doi"
        ? "e"
        : options.objects;
  const gmode = options.searchin !== "auto";

  const results: BatchRow[] = new Array(lines.length);
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(4, lines.length) },
    async () => {
      for (;;) {
        const index = cursor++;
        if (index >= lines.length) return;
        const query = lines[index];
        const req = gmode ? `${options.searchin}:${query}` : query;
        const result = await safe(
          search({
            req,
            curtab: tab,
            page: 1,
            columns: ["t", "a", "s", "y", "p", "i"],
            objects: ["f", "e", "s", "a", "p", "w"],
            topics: ["l", "c", "m", "a", "s", "f", "r"],
            gmode,
          }),
          null,
        );
        results[index] = {
          query,
          found: Boolean(result && result.items.length > 0),
          count: result?.counts[tab] ?? 0,
          ids: result?.items.slice(0, 5).map((i) => i.id) ?? [],
        };
      }
    },
  );
  await Promise.all(workers);
  return results;
}
