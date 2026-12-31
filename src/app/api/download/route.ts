import type { NextRequest } from "next/server";
import { getDownloadInfo } from "@/lib/detail";
import { errorResponse, jsonResponse } from "@/lib/http";
import { UpstreamError } from "@/lib/upstream";

export const runtime = "nodejs";

/** لینک دانلود تازه (توکن get.php موقتی است، پس کش کوتاه است) */
export async function GET(request: NextRequest) {
  try {
    const md5 = request.nextUrl.searchParams.get("md5");
    if (!md5) throw new UpstreamError("پارامتر md5 لازم است", 400);
    return jsonResponse(await getDownloadInfo(md5), {
      headers: { "Cache-Control": "public, s-maxage=60" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
