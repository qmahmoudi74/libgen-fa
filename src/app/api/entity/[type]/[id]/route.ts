import type { NextRequest } from "next/server";
import { getEntity } from "@/lib/detail";
import { errorResponse, jsonResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: NextRequest,
  ctx: { params: Promise<{ type: string; id: string }> },
) {
  try {
    const { type, id } = await ctx.params;
    return jsonResponse(await getEntity(type, id));
  } catch (error) {
    return errorResponse(error);
  }
}
