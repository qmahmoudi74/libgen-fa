import type { NextRequest } from "next/server";
import { errorResponse, jsonResponse } from "@/lib/http";
import { mirrorDiagnostics } from "@/lib/mirrors";

export const runtime = "nodejs";

/** وضعیت دامنه‌ها (برگرفته از libgen.help/api/mirror-status) */
export async function GET(request: NextRequest) {
  try {
    const refresh = request.nextUrl.searchParams.get("refresh") === "1";
    return jsonResponse(await mirrorDiagnostics(refresh), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
