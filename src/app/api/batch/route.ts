import type { NextRequest } from "next/server";
import { batchSearch, MAX_BATCH_LINES } from "@/lib/batch";
import { isObject } from "@/lib/constants";
import { errorResponse, jsonResponse } from "@/lib/http";
import { UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";

const SEARCHIN = ["auto", "isbn", "md5", "edonkey", "doi"] as const;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const raw =
      typeof body.strings === "string"
        ? body.strings.split(/\r?\n/)
        : Array.isArray(body.strings)
          ? body.strings
          : [];
    const strings = raw.map(String).slice(0, MAX_BATCH_LINES);
    if (!strings.length) throw new UpstreamError("لیست عبارت‌ها خالی است", 400);
    const objects = isObject(body.objects) ? body.objects : "e";
    const searchin = SEARCHIN.includes(
      body.searchin as (typeof SEARCHIN)[number],
    )
      ? (body.searchin as (typeof SEARCHIN)[number])
      : "auto";
    const items = await batchSearch({
      strings,
      objects,
      searchin,
      removeExtension: Boolean(body.removeExtension),
      removeBrackets: Boolean(body.removeBrackets),
      removeWords: typeof body.removeWords === "string" ? body.removeWords : "",
      wordLen: Number(body.wordLen) || 0,
    });
    return jsonResponse(
      { count: items.length, items },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
