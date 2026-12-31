import { type NextRequest, NextResponse } from "next/server";
import {
  isVitalName,
  ratingFor,
  recordVital,
  summarizeVitals,
} from "@/lib/vitals";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** ثبت اندازه‌گیری‌های Web Vitals (فقط نام متریک، مقدار، مسیر؛ بدون شناسهٔ کاربر) */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      name?: unknown;
      value?: unknown;
      path?: unknown;
    };
    const name = body.name;
    const value = Number(body.value);
    if (!isVitalName(name) || !Number.isFinite(value) || value < 0) {
      return NextResponse.json({ error: "متریک نامعتبر" }, { status: 400 });
    }
    const path =
      typeof body.path === "string" && body.path.startsWith("/")
        ? body.path.split("?")[0].slice(0, 120)
        : "/";
    recordVital({
      name,
      value: Math.min(value, 600_000),
      rating: ratingFor(name, value),
      path,
      at: Date.now(),
    });
    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "درخواست نامعتبر" }, { status: 400 });
  }
}

export async function GET() {
  return NextResponse.json(
    { vitals: summarizeVitals(), updatedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
