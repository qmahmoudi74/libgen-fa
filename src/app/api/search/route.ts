import type { NextRequest } from "next/server";
import { errorResponse, jsonResponse } from "@/lib/http";
import { parseSearchOptions } from "@/lib/parse-search";
import { search } from "@/lib/search";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const options = parseSearchOptions(request.nextUrl.searchParams);
    const result = await search(options);
    return jsonResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
