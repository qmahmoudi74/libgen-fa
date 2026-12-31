import { NextResponse } from "next/server";
import {
  TranslateInputError,
  type TranslateRequest,
  type TranslationStreamEvent,
  translateDescription,
  translateDescriptionProgressive,
} from "@/lib/translate-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * ترجمهٔ کامل توضیحات کتاب به فارسی با مدل ترجمهٔ سرور (NLLB-200 distilled 600M).
 * ورودی: { text, language?, target?, stream? }
 * - stream=false (پیش‌فرض): پاسخ JSON یکجا با ترجمهٔ کامل
 * - stream=true: پاسخ NDJSON با رویدادهای start/chunk/done/skipped/error تا
 *   متن کامل تدریجاً نمایش داده شود (متن کامل هیچ برشی ندارد).
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "بدنهٔ درخواست معتبر نیست" },
      { status: 400 },
    );
  }
  const record = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const text = typeof record.text === "string" ? record.text : "";
  const language =
    typeof record.language === "string"
      ? record.language.trim().slice(0, 80)
      : undefined;
  const target =
    typeof record.target === "string" ? record.target.trim() : "fa";
  const input: TranslateRequest = { text, language, target };

  if (record.stream === true) {
    return streamTranslation(input, request.signal);
  }

  try {
    const data = await translateDescription(input);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof TranslateInputError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }
    const message = error instanceof Error ? error.message : "خطای ناشناخته";
    console.warn("[translate] failed:", message);
    return NextResponse.json(
      { error: "سرویس ترجمه در حال حاضر در دسترس نیست", detail: message },
      { status: 503 },
    );
  }
}

function streamTranslation(
  input: TranslateRequest,
  requestSignal: AbortSignal,
): Response {
  const encoder = new TextEncoder();
  const abort = new AbortController();
  const onAbort = () => abort.abort();
  if (requestSignal.aborted) abort.abort();
  else requestSignal.addEventListener("abort", onAbort, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        requestSignal.removeEventListener("abort", onAbort);
        try {
          controller.close();
        } catch {
          // already closed/cancelled
        }
      };
      const send = (event: TranslationStreamEvent) => {
        if (closed || abort.signal.aborted) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };
      translateDescriptionProgressive(input, send, abort.signal)
        .then(close)
        .catch((error: unknown) => {
          if (error instanceof TranslateInputError) {
            send({ type: "error", error: error.message });
          } else {
            const message =
              error instanceof Error ? error.message : "خطای ناشناخته";
            console.warn("[translate] stream failed:", message);
            send({
              type: "error",
              error: "سرویس ترجمه در حال حاضر در دسترس نیست",
            });
          }
          close();
        });
    },
    cancel() {
      abort.abort();
      requestSignal.removeEventListener("abort", onAbort);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
