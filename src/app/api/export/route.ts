import type { NextRequest } from "next/server";
import { errorResponse } from "@/lib/http";
import { buildJsonParams, fetchJsonApi } from "@/lib/json-api";
import { parseSearchOptions } from "@/lib/parse-search";
import { search } from "@/lib/search";
import { baseUrl, UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";

/** خروجی JSON (همان لینک JSON سایت اصلی) به صورت فایل قابل دانلود */
export async function GET(request: NextRequest) {
  try {
    const p = request.nextUrl.searchParams;
    let ids = p.get("ids");
    let object = p.get("object");
    if (!ids && p.get("req")) {
      const options = parseSearchOptions(p);
      const result = await search(options);
      ids = result.jsonIds.join(",") || result.items.map((i) => i.id).join(",");
      object = options.curtab;
    }
    if (!ids) throw new UpstreamError("پارامتر ids یا req لازم است", 400);
    const addkeys = p.get("addkeys") ?? undefined;
    const fields = p.get("fields") ?? undefined;
    const params = buildJsonParams(
      new URLSearchParams({
        object: object ?? "e",
        ids,
        ...(addkeys ? { addkeys } : {}),
        ...(fields ? { fields } : {}),
      }),
    );
    const data = await fetchJsonApi(params);
    const name = `libgen-${object ?? "export"}-${new Date().toISOString().slice(0, 10)}.json`;
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "public, s-maxage=300",
        "X-Upstream": baseUrl(),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
