import { type NextRequest, NextResponse } from "next/server";
import { getAiModelStatus } from "@/lib/ai-server";
import { mirrorDiagnostics, probeUpstream } from "@/lib/mirrors";
import { getTranslationModelStatus } from "@/lib/translate-server";
import { baseUrl } from "@/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * سلامت واقعی سرویس:
 * - probe: یک درخواست کوچک واقعی به بالادست (json.php) برای اطمینان از پاسخ‌دهی
 * - mirrorSource: وضعیت سرویس پایش libgen.help
 * - status: ok (بالادست پاسخ می‌دهد)، degraded (پایش زنده نشان می‌دهد ولی از این سرور پاسخ نیامد)
 *   یا down (نه پایش زنده دارد نه پاسخی می‌آید → HTTP 503)
 */
export async function GET(request: NextRequest) {
  const refresh = request.nextUrl.searchParams.get("refresh") === "1";
  const [diagnostics, probe] = await Promise.all([
    mirrorDiagnostics(refresh),
    probeUpstream(refresh),
  ]);

  const status = probe.reachable
    ? "ok"
    : diagnostics.liveCount > 0
      ? "degraded"
      : "down";
  const body = {
    status,
    healthy: status === "ok",
    service: "libgen-fa",
    time: new Date().toISOString(),
    upstream: baseUrl(),
    checks: {
      upstream: {
        reachable: probe.reachable,
        host: probe.host,
        latencyMs: probe.latencyMs,
        probedAt: probe.probedAt,
        attempts: probe.attempts.map(({ host, ok, latencyMs, error }) => ({
          host,
          ok,
          latencyMs,
          error,
        })),
      },
      mirrorSource: {
        ok: diagnostics.sourceOk,
        url: diagnostics.source,
        checkedAt: diagnostics.checkedAt,
        cachedAt: diagnostics.cachedAt,
        error: diagnostics.sourceError,
      },
      mirrors: {
        total: diagnostics.totalCount,
        live: diagnostics.liveCount,
        down: diagnostics.downCount,
        active: diagnostics.active,
      },
      ai: getAiModelStatus(),
      translation: getTranslationModelStatus(),
    },
    endpoints: [
      "/api/search",
      "/api/json",
      "/api/detail/:id",
      "/api/download",
      "/api/covers",
      "/api/latest",
      "/api/batch",
      "/api/entity/:type/:id",
      "/api/export",
      "/api/mirrors",
      "/api/trending",
      "/api/assist",
      "/api/recommend",
      "/api/translate",
      "/api/vitals",
      "/api/health",
    ],
  };

  return NextResponse.json(body, {
    status: status === "down" ? 503 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
