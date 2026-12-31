import type { NextRequest } from "next/server";
import { errorResponse, jsonResponse } from "@/lib/http";
import { getLatestBooks } from "@/lib/rss";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const page = Math.min(
      20,
      Math.max(1, Number(request.nextUrl.searchParams.get("page")) || 1),
    );
    const limit = Math.min(
      50,
      Math.max(1, Number(request.nextUrl.searchParams.get("limit")) || 24),
    );
    return jsonResponse({
      page,
      limit,
      items: await getLatestBooks(page, limit),
    });
  } catch (error) {
    return errorResponse(error);
  }
}
