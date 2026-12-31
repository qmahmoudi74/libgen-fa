import "server-only";
import { NextResponse } from "next/server";
import { baseUrl, UpstreamError } from "./upstream";

export function jsonResponse(
  data: unknown,
  init?: { status?: number; headers?: Record<string, string> },
) {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      ...init?.headers,
    },
  });
}

export function errorResponse(error: unknown) {
  if (error instanceof UpstreamError) {
    return NextResponse.json(
      { error: error.message, detail: error.detail },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }
  const message = error instanceof Error ? error.message : "خطای ناشناخته";
  console.error("[libgen-fa]", error);
  return NextResponse.json(
    { error: "خطای داخلی سرور", detail: message },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

export { baseUrl };
