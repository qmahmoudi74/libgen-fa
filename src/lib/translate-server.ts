import "server-only";
import path from "node:path";
import { detectScript } from "./ai";
import { cleanDescriptionText, looksPersianDescription } from "./description";
import { normalizeLanguage } from "./format";

/**
 * مدل ترجمهٔ کامل توضیحات کتاب روی سرور:
 * Xenova/nllb-200-distilled-600M (چندزبانه → فارسی) با ONNX Runtime و
 * @huggingface/transformers. مدل embedding قبلی فقط بردار تولید می‌کند و
 * توان تولید متن ترجمه را ندارد، پس این مدل جداگانه اضافه شده است.
 *
 * - متن کامل توضیحات به بخش‌های جمله‌محور تقسیم می‌شود (بدون برش/محدودیت طول)
 * - هر بخش کش می‌شود؛ بار دوم همان کتاب فوراً از کش برمی‌گردد (حتی بخشی از متن)
 * - چند بخش با هم (پیش‌فرض ۲ استنتاج موازی) ترجمه و به‌صورت NDJSON استریم می‌شوند
 * - بارگذاری تنبل/یک‌بار در هر پروسه (globalThis تا HMR آن را تکرار نکند)
 * - در صورت خطا، صفحهٔ کتاب متن اصلی را دارد و ترجمه با پیام مناسب ناموجود می‌ماند
 */

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export const TRANSLATE_MODEL_ID =
  process.env.TRANSLATE_MODEL_ID || "Xenova/nllb-200-distilled-600M";
export const TRANSLATE_MODEL_DTYPE = process.env.TRANSLATE_MODEL_DTYPE || "q8";
export const TRANSLATE_CHUNK_CHARS = clamp(
  Number(process.env.TRANSLATE_CHUNK_CHARS) || 420,
  200,
  700,
);
export const TRANSLATE_CONCURRENCY = clamp(
  Number(process.env.TRANSLATE_CONCURRENCY) || 2,
  1,
  4,
);
export const TRANSLATE_MAX_NEW_TOKENS = clamp(
  Number(process.env.TRANSLATE_MAX_NEW_TOKENS) || 320,
  96,
  480,
);
export const TRANSLATE_TARGET_LANG = "fa";

const MAX_INPUT_CHARS = 50_000;
const CACHE_LIMIT = 1000;
const ERROR_RETRY_MS = 60_000;
const THREADS = clamp(Number(process.env.TRANSLATE_THREADS) || 8, 1, 16);

type TranslationOutput =
  { translation_text?: string } | Array<{ translation_text?: string }>;

type Translator = (
  text: string,
  options: Record<string, unknown>,
) => Promise<TranslationOutput>;

export type TranslateModelState = "idle" | "loading" | "ready" | "error";

export interface TranslateModelStatus {
  model: string;
  dtype: string;
  target: string;
  state: TranslateModelState;
  error: string | null;
  loadMs: number | null;
  loadedAt: string | null;
  cachedTranslations: number;
  chunkChars: number;
  concurrency: number;
}

interface TranslateRuntime {
  translatorPromise: Promise<Translator> | null;
  state: TranslateModelState;
  lastError: string | null;
  lastErrorAt: number;
  loadMs: number | null;
  loadedAt: string | null;
  cache: Map<string, string>;
  inflight: Map<string, Promise<{ translated: string; cached: boolean }>>;
  active: number;
  waiters: Array<() => void>;
}

const holder = globalThis as typeof globalThis & {
  __libgenFaTranslateRuntime?: TranslateRuntime;
};

function runtime(): TranslateRuntime {
  if (!holder.__libgenFaTranslateRuntime) {
    holder.__libgenFaTranslateRuntime = {
      translatorPromise: null,
      state: "idle",
      lastError: null,
      lastErrorAt: 0,
      loadMs: null,
      loadedAt: null,
      cache: new Map(),
      inflight: new Map(),
      active: 0,
      waiters: [],
    };
  }
  return holder.__libgenFaTranslateRuntime;
}

function cacheDir() {
  return path.join(process.cwd(), ".cache", "huggingface");
}

function isM2M100() {
  return /m2m100/i.test(TRANSLATE_MODEL_ID);
}

const LANGUAGE_CODES: Record<
  string,
  { nllb: string; m2m: string; label: string }
> = {
  english: { nllb: "eng_Latn", m2m: "en", label: "English" },
  persian: { nllb: "pes_Arab", m2m: "fa", label: "Persian" },
  arabic: { nllb: "arb_Arab", m2m: "ar", label: "Arabic" },
  german: { nllb: "deu_Latn", m2m: "de", label: "German" },
  french: { nllb: "fra_Latn", m2m: "fr", label: "French" },
  spanish: { nllb: "spa_Latn", m2m: "es", label: "Spanish" },
  italian: { nllb: "ita_Latn", m2m: "it", label: "Italian" },
  russian: { nllb: "rus_Cyrl", m2m: "ru", label: "Russian" },
  turkish: { nllb: "tur_Latn", m2m: "tr", label: "Turkish" },
  chinese: { nllb: "zho_Hans", m2m: "zh", label: "Chinese" },
  japanese: { nllb: "jpn_Jpan", m2m: "ja", label: "Japanese" },
  korean: { nllb: "kor_Hang", m2m: "ko", label: "Korean" },
  indonesian: { nllb: "ind_Latn", m2m: "id", label: "Indonesian" },
  portuguese: { nllb: "por_Latn", m2m: "pt", label: "Portuguese" },
  dutch: { nllb: "nld_Latn", m2m: "nl", label: "Dutch" },
  polish: { nllb: "pol_Latn", m2m: "pl", label: "Polish" },
  ukrainian: { nllb: "ukr_Cyrl", m2m: "uk", label: "Ukrainian" },
  hebrew: { nllb: "heb_Hebr", m2m: "he", label: "Hebrew" },
  hindi: { nllb: "hin_Deva", m2m: "hi", label: "Hindi" },
  swedish: { nllb: "swe_Latn", m2m: "sv", label: "Swedish" },
  latin: { nllb: "lat_Latn", m2m: "en", label: "Latin" },
  urdu: { nllb: "urd_Arab", m2m: "ur", label: "Urdu" },
  azerbaijani: { nllb: "aze_Latn", m2m: "az", label: "Azerbaijani" },
};

function canonicalLanguage(value?: string | null): string | undefined {
  const normalized = normalizeLanguage(value);
  if (!normalized) return undefined;
  if (LANGUAGE_CODES[normalized]) return normalized;
  return undefined;
}

function codeFor(languageKey: string) {
  const entry = LANGUAGE_CODES[languageKey] ?? LANGUAGE_CODES.english;
  return isM2M100() ? entry.m2m : entry.nllb;
}

function resolveSourceLanguage(text: string, language?: string | null) {
  const meta = canonicalLanguage(language);
  if (looksPersianDescription(text, language)) {
    return {
      key: "persian",
      code: codeFor("persian"),
      label: LANGUAGE_CODES.persian.label,
    };
  }
  let key = meta;
  if (!key) {
    const script = detectScript(text);
    if (script === "latin") key = "english";
    else if (script === "cyrillic") key = "russian";
    else if (script === "arabic") key = "arabic";
    else if (script === "cjk") {
      if (/[\u3040-\u30ff]/.test(text)) key = "japanese";
      else if (/[\uac00-\ud7af]/.test(text)) key = "korean";
      else key = "chinese";
    } else key = "english";
  }
  const entry = LANGUAGE_CODES[key] ?? LANGUAGE_CODES.english;
  return { key, code: isM2M100() ? entry.m2m : entry.nllb, label: entry.label };
}

function extractTranslation(output: TranslationOutput): string {
  const item = Array.isArray(output) ? output[0] : output;
  return (item?.translation_text ?? "").replace(/\s+/g, " ").trim();
}

async function loadTranslator(): Promise<Translator> {
  if (process.env.LIBGEN_DISABLE_AI === "1") {
    throw new Error("هوش مصنوعی با LIBGEN_DISABLE_AI غیرفعال شده است");
  }
  const rt = runtime();
  if (rt.translatorPromise) return rt.translatorPromise;
  if (rt.state === "error" && Date.now() - rt.lastErrorAt < ERROR_RETRY_MS) {
    throw new Error(rt.lastError ?? "مدل ترجمه در دسترس نیست");
  }

  rt.state = "loading";
  rt.lastError = null;
  const started = Date.now();
  rt.translatorPromise = (async () => {
    const mod = await import("@huggingface/transformers");
    mod.env.cacheDir = cacheDir();
    mod.env.allowLocalModels = true;
    mod.env.allowRemoteModels = true;
    const pipe = await mod.pipeline("translation", TRANSLATE_MODEL_ID, {
      dtype: TRANSLATE_MODEL_DTYPE,
      session_options: {
        intraOpNumThreads: THREADS,
        interOpNumThreads: 2,
      },
    } as never);
    rt.loadMs = Date.now() - started;
    rt.loadedAt = new Date().toISOString();
    rt.state = "ready";
    return pipe as unknown as Translator;
  })().catch((error: unknown) => {
    rt.state = "error";
    rt.lastError =
      error instanceof Error ? error.message : "خطا در بارگذاری مدل ترجمه";
    rt.lastErrorAt = Date.now();
    rt.loadMs = null;
    rt.loadedAt = null;
    rt.translatorPromise = null;
    throw error;
  });
  return rt.translatorPromise;
}

function remember(cacheKey: string, translated: string) {
  const rt = runtime();
  if (rt.cache.has(cacheKey)) rt.cache.delete(cacheKey);
  else if (rt.cache.size >= CACHE_LIMIT) {
    const oldest = rt.cache.keys().next().value;
    if (oldest !== undefined) rt.cache.delete(oldest);
  }
  rt.cache.set(cacheKey, translated);
}

/** محدودکنندهٔ هم‌زمانی استنتاج (چند بخش موازی روی CPU) */
async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  const rt = runtime();
  if (rt.active >= TRANSLATE_CONCURRENCY) {
    await new Promise<void>((resolve) => rt.waiters.push(resolve));
  }
  rt.active++;
  try {
    return await task();
  } finally {
    rt.active--;
    const next = rt.waiters.shift();
    if (next) next();
  }
}

export class TranslateInputError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "TranslateInputError";
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/* تقسیم متن کامل به بخش‌های جمله‌محور (بدون برش کلی متن)             */
/* ------------------------------------------------------------------ */

export interface TextChunk {
  text: string;
  /** جداکنندهٔ پس از این بخش در متن نهایی (فاصله یا خط جدید) */
  joiner: string;
}

function splitLongParagraph(paragraph: string, maxChars: number): string[] {
  const sentences = paragraph
    .match(/[^.!?؟…]+[.!?؟…]*\s*/g)
    ?.map((part) => part.trim())
    .filter(Boolean) ?? [paragraph];
  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = "";
  };

  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      if (!current) current = sentence;
      else if (current.length + 1 + sentence.length <= maxChars)
        current = `${current} ${sentence}`;
      else {
        flush();
        current = sentence;
      }
      continue;
    }
    // جملهٔ بسیار بلند: شکستن در مرز کلمه
    flush();
    let rest = sentence;
    while (rest.length > maxChars) {
      let cut = rest.lastIndexOf(" ", maxChars);
      if (cut < Math.floor(maxChars * 0.55)) cut = maxChars;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
  }
  flush();
  return chunks;
}

/**
 * تقسیم متن کامل به بخش‌های قابل‌ترجمه؛ سقف هر بخش فقط برای کیفیت مدل است
 * نه محدودیت متن. خطوط تک‌خطی (مثل خروجی‌های خط‌به‌خط) در یک پاراگراف ادغام
 * می‌شوند تا بخش‌ها بی‌دلیل ریز و ترجمه بی‌بافت نشود؛ پاراگراف‌ها با \n\n جدا می‌مانند.
 */
export function splitDescriptionForTranslation(
  cleaned: string,
  maxChars = TRANSLATE_CHUNK_CHARS,
): TextChunk[] {
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const chunks: TextChunk[] = [];
  paragraphs.forEach((paragraph, paragraphIndex) => {
    const pieces = splitLongParagraph(paragraph, maxChars);
    pieces.forEach((piece, index) => {
      const last = index === pieces.length - 1;
      chunks.push({
        text: piece,
        joiner: last
          ? paragraphIndex === paragraphs.length - 1
            ? ""
            : "\n\n"
          : " ",
      });
    });
  });
  if (chunks.length) chunks[chunks.length - 1].joiner = "";
  return chunks;
}

/* ------------------------------------------------------------------ */
/* ترجمهٔ بخش‌ها با کش و هم‌زمانی کنترل‌شده                             */
/* ------------------------------------------------------------------ */

interface SourceLanguage {
  key: string;
  code: string;
  label: string;
}

interface PreparedTranslation {
  skipped: boolean;
  reason?: "already-persian";
  fullText: string;
  source: SourceLanguage;
  chunks: TextChunk[];
}

function prepareTranslation(input: TranslateRequest): PreparedTranslation {
  const target = (input.target ?? "fa").toLowerCase();
  if (target !== "fa" && target !== "fas" && target !== "persian") {
    throw new TranslateInputError("فقط ترجمه به زبان فارسی پشتیبانی می‌شود");
  }
  const raw = typeof input.text === "string" ? input.text : "";
  if (raw.length > MAX_INPUT_CHARS) {
    throw new TranslateInputError(
      `متن توضیحات بیش از حد طولانی است (حداکثر ${MAX_INPUT_CHARS.toLocaleString("en-US")} نویسه)`,
    );
  }
  const cleaned = cleanDescriptionText(raw);
  if (!cleaned) throw new TranslateInputError("متن توضیحات خالی است");

  const source = resolveSourceLanguage(cleaned, input.language);
  if (source.key === "persian") {
    return {
      skipped: true,
      reason: "already-persian",
      fullText: cleaned,
      source,
      chunks: [],
    };
  }
  const chunks = splitDescriptionForTranslation(cleaned);
  if (!chunks.length) throw new TranslateInputError("متن توضیحات خالی است");
  return { skipped: false, fullText: cleaned, source, chunks };
}

async function translateChunk(
  text: string,
  source: SourceLanguage,
): Promise<{ translated: string; cached: boolean }> {
  const rt = runtime();
  const cacheKey = `${isM2M100() ? "m2m" : "nllb"}|${source.code}|${text}`;
  const cached = rt.cache.get(cacheKey);
  if (cached !== undefined) {
    rt.cache.delete(cacheKey);
    rt.cache.set(cacheKey, cached);
    return { translated: cached, cached: true };
  }
  const existing = rt.inflight.get(cacheKey);
  if (existing) {
    const result = await existing;
    return { translated: result.translated, cached: false };
  }
  const targetCode = codeFor("persian");
  const promise = withSlot(async () => {
    const pipe = await loadTranslator();
    const output = await pipe(text, {
      src_lang: source.code,
      tgt_lang: targetCode,
      max_new_tokens: TRANSLATE_MAX_NEW_TOKENS,
      num_beams: 1,
      do_sample: false,
    });
    const translated = extractTranslation(output);
    if (!translated) throw new Error("خروجی مدل ترجمه خالی بود");
    remember(cacheKey, translated);
    return { translated, cached: false };
  }).finally(() => {
    rt.inflight.delete(cacheKey);
  });
  rt.inflight.set(cacheKey, promise);
  return promise;
}

export interface TranslateRequest {
  text: string;
  language?: string;
  target?: string;
}

export type TranslationStreamEvent =
  | {
      type: "start";
      total: number;
      originalChars: number;
      sourceLang: string;
      sourceLabel: string;
      sourceCode: string;
      targetLang: string;
      model: string;
      dtype: string;
    }
  | {
      type: "chunk";
      index: number;
      total: number;
      completed: number;
      text: string;
      joiner: string;
      cached: boolean;
    }
  | {
      type: "done";
      translated: string;
      translatedChars: number;
      originalChars: number;
      total: number;
      tookMs: number;
      cached: boolean;
    }
  | {
      type: "skipped";
      reason: "already-persian";
      originalChars: number;
      sourceLang: string;
      sourceLabel: string;
      sourceCode: string;
      model: string;
      dtype: string;
      tookMs: number;
    }
  | { type: "error"; error: string };

/**
 * ترجمهٔ کامل و تدریجی: هر بخش پس از آماده‌شدن با رویداد chunk اعلام می‌شود
 * و در پایان رویداد done با متن کامل می‌آید. تعداد بخش‌ها/طول متن محدود به
 * برش نیست؛ فقط هر بخش برای کیفیت مدل حدود ۴۲۰ نویسه است.
 */
export async function translateDescriptionProgressive(
  input: TranslateRequest,
  emit: (event: TranslationStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const started = Date.now();
  const prepared = prepareTranslation(input);
  const meta = {
    model: TRANSLATE_MODEL_ID,
    dtype: TRANSLATE_MODEL_DTYPE,
    sourceLang: prepared.source.key,
    sourceLabel: prepared.source.label,
    sourceCode: prepared.source.code,
  };

  if (prepared.skipped) {
    emit({
      type: "skipped",
      reason: "already-persian",
      originalChars: prepared.fullText.length,
      ...meta,
      tookMs: Date.now() - started,
    });
    return;
  }

  const { chunks, source, fullText } = prepared;
  emit({
    type: "start",
    total: chunks.length,
    originalChars: fullText.length,
    ...meta,
    targetLang: TRANSLATE_TARGET_LANG,
  });

  const results: string[] = new Array(chunks.length).fill("");
  let nextIndex = 0;
  let completed = 0;
  let allCached = true;
  let failed = false;

  const worker = async () => {
    while (!failed) {
      if (signal?.aborted) return;
      const index = nextIndex++;
      if (index >= chunks.length) return;
      const chunk = chunks[index];
      try {
        const { translated, cached } = await translateChunk(chunk.text, source);
        if (failed || signal?.aborted) return;
        if (!cached) allCached = false;
        results[index] = translated + chunk.joiner;
        completed++;
        emit({
          type: "chunk",
          index,
          total: chunks.length,
          completed,
          text: translated,
          joiner: chunk.joiner,
          cached,
        });
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };

  const workers = Array.from(
    { length: Math.min(TRANSLATE_CONCURRENCY, chunks.length) },
    () => worker(),
  );
  await Promise.all(workers);
  if (failed || signal?.aborted) return;

  const translated = results.join("").trim();
  emit({
    type: "done",
    translated,
    translatedChars: translated.length,
    originalChars: fullText.length,
    total: chunks.length,
    tookMs: Date.now() - started,
    cached: allCached,
  });
}

export interface TranslationResult {
  ok: true;
  skipped: boolean;
  reason?: "already-persian";
  translated: string | null;
  originalChars: number;
  translatedChars: number;
  chunks: number;
  sourceLang: string;
  sourceLabel: string;
  sourceCode: string;
  targetLang: string;
  model: string;
  dtype: string;
  tookMs: number;
  cached: boolean;
  source: "model" | "skipped";
}

/** ترجمهٔ کامل توضیحات به فارسی (پاسخ یکجا؛ برای API بدون stream) */
export async function translateDescription(
  input: TranslateRequest,
): Promise<TranslationResult> {
  const started = Date.now();
  let startEvent: Extract<TranslationStreamEvent, { type: "start" }> | null =
    null;
  let skippedEvent: Extract<
    TranslationStreamEvent,
    { type: "skipped" }
  > | null = null;
  let doneEvent: Extract<TranslationStreamEvent, { type: "done" }> | null =
    null;

  await translateDescriptionProgressive(input, (event) => {
    if (event.type === "start") startEvent = event;
    else if (event.type === "skipped") skippedEvent = event;
    else if (event.type === "done") doneEvent = event;
  });

  if (skippedEvent) {
    const skipped = skippedEvent as Extract<
      TranslationStreamEvent,
      { type: "skipped" }
    >;
    return {
      ok: true,
      skipped: true,
      reason: skipped.reason,
      translated: null,
      originalChars: skipped.originalChars,
      translatedChars: 0,
      chunks: 0,
      sourceLang: skipped.sourceLang,
      sourceLabel: skipped.sourceLabel,
      sourceCode: skipped.sourceCode,
      targetLang: TRANSLATE_TARGET_LANG,
      model: skipped.model,
      dtype: skipped.dtype,
      tookMs: skipped.tookMs,
      cached: false,
      source: "skipped",
    };
  }
  const start = startEvent as Extract<
    TranslationStreamEvent,
    { type: "start" }
  > | null;
  const done = doneEvent as Extract<
    TranslationStreamEvent,
    { type: "done" }
  > | null;
  if (!start || !done) throw new Error("ترجمهٔ کامل انجام نشد");
  return {
    ok: true,
    skipped: false,
    translated: done.translated,
    originalChars: done.originalChars,
    translatedChars: done.translatedChars,
    chunks: done.total,
    sourceLang: start.sourceLang,
    sourceLabel: start.sourceLabel,
    sourceCode: start.sourceCode,
    targetLang: start.targetLang,
    model: start.model,
    dtype: start.dtype,
    tookMs: Date.now() - started,
    cached: done.cached,
    source: "model",
  };
}

export function getTranslationModelStatus(): TranslateModelStatus {
  const rt = runtime();
  return {
    model: TRANSLATE_MODEL_ID,
    dtype: TRANSLATE_MODEL_DTYPE,
    target: TRANSLATE_TARGET_LANG,
    state: rt.state,
    error: rt.lastError,
    loadMs: rt.loadMs,
    loadedAt: rt.loadedAt,
    cachedTranslations: rt.cache.size,
    chunkChars: TRANSLATE_CHUNK_CHARS,
    concurrency: TRANSLATE_CONCURRENCY,
  };
}

/** بارگذاری گرم مدل ترجمه (برای instrumentation یا اسکریپت استقرار) */
export async function warmUpTranslationModel(): Promise<boolean> {
  if (process.env.LIBGEN_DISABLE_AI === "1") return false;
  if (process.env.LIBGEN_WARM_TRANSLATE === "0") return false;
  try {
    await loadTranslator();
    return true;
  } catch {
    return false;
  }
}
