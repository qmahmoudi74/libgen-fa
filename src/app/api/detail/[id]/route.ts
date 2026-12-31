import type { NextRequest } from "next/server";
import { getBookDetail } from "@/lib/detail";
import { errorResponse, jsonResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    return jsonResponse(await getBookDetail(id));
  } catch (error) {
    return errorResponse(error);
  }
}
