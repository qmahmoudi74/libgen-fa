import { type NextRequest, NextResponse } from "next/server";
import { recommendBooks } from "@/lib/ai-service";
import { errorResponse } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * پیشنهاد کتاب با مدل معنایی چندزبانهٔ سرور (Xenova/paraphrase-multilingual-MiniLM-L12-v2).
 * ورودی: seedText (متن علاقه/کتاب)، queries (عبارت‌های جست‌وجوی واقعی)، language، excludeIds، limit.
 */
export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "بدنهٔ درخواست نامعتبر است" },
      { status: 400 },
    );
  }
  try {
    const data = await recommendBooks(
      (body && typeof body === "object" ? body : {}) as Parameters<
        typeof recommendBooks
      >[0],
    );
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
