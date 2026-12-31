import { type NextRequest, NextResponse } from "next/server";
import { assistQuery } from "@/lib/ai-service";
import { errorResponse } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * دستیار جست‌وجو: پاک‌سازی عبارت، تشخیص زبان/خط، کلیدواژه‌ها و مفاهیم مرتبط
 * (مفاهیم از نتایج واقعی همان جست‌وجو استخراج و با مدل چندزبانه رتبه‌بندی می‌شوند).
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").slice(0, 200);
  try {
    const data = await assistQuery(q);
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
