import "server-only";
import { OBJECTS, TOPICS } from "./constants";
import type { JsonResponse } from "./types";
import { UpstreamError, upstreamJson, upstreamUrl } from "./upstream";

const ALLOWED_KEYS = [
  "object",
  "ids",
  "id_start",
  "id_end",
  "mode",
  "timefirst",
  "timelast",
  "fields",
  "addkeys",
  "topic",
  "limit1",
  "limit2",
  "doi",
  "isbn",
  "dois",
  "md5",
  "tth",
  "sha1",
  "sha256",
  "crc32",
  "edonkey",
  "aich",
  "btih",
] as const;

const NUMERIC = new Set(["id_start", "id_end", "limit1", "limit2"]);
const DATE = new Set(["timefirst", "timelast"]);

/** اعتبارسنجی و ساخت پارامتر‌های امن برای json.php (جلوگیری از تزریق/SSRF) */
export function buildJsonParams(
  input: URLSearchParams | Record<string, string | undefined>,
): Record<string, string> {
  const get = (key: string) =>
    input instanceof URLSearchParams
      ? (input.get(key) ?? undefined)
      : input[key];
  const object = get("object");
  if (!object || !(OBJECTS as readonly string[]).includes(object)) {
    throw new UpstreamError(
      "پارامتر object نامعتبر است (مقادیر مجاز: a, s, p, e, f, w)",
      400,
    );
  }
  const out: Record<string, string> = { object };

  for (const key of ALLOWED_KEYS) {
    if (key === "object") continue;
    const raw = get(key);
    if (raw === undefined || raw === "") continue;
    const value = raw.trim();
    if (value.length > 4000)
      throw new UpstreamError(`پارامتر ${key} بیش از حد طولانی است`, 400);

    if (key === "ids") {
      if (!/^[\d,]+$/.test(value))
        throw new UpstreamError("ids باید لیستی از اعداد باشد", 400);
      if (value.split(",").filter(Boolean).length > 2000)
        throw new UpstreamError("حداکثر 2000 شناسه مجاز است", 400);
    } else if (NUMERIC.has(key)) {
      if (!/^\d+$/.test(value))
        throw new UpstreamError(`${key} باید عدد باشد`, 400);
    } else if (DATE.has(key)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
        throw new UpstreamError(`${key} باید YYYY-MM-DD باشد`, 400);
    } else if (key === "mode") {
      if (!["last", "modified"].includes(value))
        throw new UpstreamError("mode باید last یا modified باشد", 400);
    } else if (key === "topic") {
      if (!(TOPICS as readonly string[]).includes(value))
        throw new UpstreamError("topic نامعتبر است", 400);
    } else if (key === "fields" || key === "addkeys") {
      if (!/^[a-zA-Z0-9_,*]+$/.test(value))
        throw new UpstreamError(`${key} نامعتبر است`, 400);
    } else if (
      key === "md5" ||
      key === "tth" ||
      key === "sha1" ||
      key === "sha256" ||
      key === "crc32" ||
      key === "edonkey" ||
      key === "aich" ||
      key === "btih"
    ) {
      if (!/^[a-zA-Z0-9]+$/.test(value))
        throw new UpstreamError(`${key} نامعتبر است`, 400);
    } else if (!/^[a-zA-Z0-9.,;:/_+\-() ]+$/.test(value)) {
      throw new UpstreamError(`${key} شامل نویسه‌های غیرمجاز است`, 400);
    }
    out[key] = value;
  }
  return out;
}

export function jsonApiPath(params: Record<string, string>) {
  return upstreamUrl("json.php", params);
}

export async function fetchJsonApi(
  params: Record<string, string>,
): Promise<JsonResponse> {
  return upstreamJson<JsonResponse>(jsonApiPath(params));
}

/** رکورد‌ها را به صورت آرایه‌ای از [id, record] برمیگرداند */
export function recordsOf(
  response: JsonResponse,
): Array<[string, Record<string, unknown>]> {
  if (Array.isArray(response)) return [];
  if ("error" in response) return [];
  return Object.entries(response as Record<string, Record<string, unknown>>);
}
