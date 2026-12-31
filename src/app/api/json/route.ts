import type { NextRequest } from "next/server";
import { errorResponse, jsonResponse } from "@/lib/http";
import { buildJsonParams, fetchJsonApi } from "@/lib/json-api";

export const runtime = "nodejs";

/** پروکسی امن و اعتبارسنجی‌شده‌ی API رسمی json.php */
export async function GET(request: NextRequest) {
  try {
    const params = buildJsonParams(request.nextUrl.searchParams);
    const data = await fetchJsonApi(params);
    return jsonResponse(data);
  } catch (error) {
    return errorResponse(error);
  }
}
