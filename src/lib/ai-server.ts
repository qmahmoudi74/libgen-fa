import "server-only";
import path from "node:path";
import { EMBEDDING_DIM as HASH_DIM, embedText as hashEmbedText } from "./ai";

/**
 * مدل واقعی هوش مصنوعی روی سرور:
 * Xenova/paraphrase-multilingual-MiniLM-L12-v2 (نسخهٔ quantized q8، ۳۸۴ بُعد، چندزبانه)
 * با ONNX Runtime از طریق @huggingface/transformers.
 *
 * - بارگذاری تنبل (lazy) و یک‌بار برای هر پروسه (روی globalThis تا HMR آن را تکرار نکند)
 * - کش بردارها در حافظه (LRU ساده)
 * - در صورت نبود مدل/خطا، افتادن به بردار هش‌محور محلی (بدون قطع سرویس)
 * - هیچ‌کدام از این کدها به باندل مرورگر نمی‌رود (server-only)
 */

export const AI_MODEL_ID =
  process.env.AI_MODEL_ID || "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
export const AI_MODEL_DTYPE = process.env.AI_MODEL_DTYPE || "q8";
export const AI_EMBEDDING_DIM = 384;

const CACHE_LIMIT = 5000;
const MAX_TEXT_CHARS = 1200;
const BATCH_SIZE = 24;
const ERROR_RETRY_MS = 60_000;

type FeatureExtractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;

export type AiModelState = "idle" | "loading" | "ready" | "error";

export interface AiModelStatus {
  model: string;
  dtype: string;
  dim: number;
  cacheDir: string;
  state: AiModelState;
  error: string | null;
  loadMs: number | null;
  loadedAt: string | null;
  cachedEmbeddings: number;
}

interface AiRuntime {
  extractorPromise: Promise<FeatureExtractor> | null;
  state: AiModelState;
  lastError: string | null;
  lastErrorAt: number;
  loadMs: number | null;
  loadedAt: string | null;
  cache: Map<string, Float32Array>;
}

const holder = globalThis as typeof globalThis & {
  __libgenFaAiRuntime?: AiRuntime;
};

function runtime(): AiRuntime {
  if (!holder.__libgenFaAiRuntime) {
    holder.__libgenFaAiRuntime = {
      extractorPromise: null,
      state: "idle",
      lastError: null,
      lastErrorAt: 0,
      loadMs: null,
      loadedAt: null,
      cache: new Map(),
    };
  }
  return holder.__libgenFaAiRuntime;
}

function cacheDir() {
  return path.join(process.cwd(), ".cache", "huggingface");
}

async function loadExtractor(): Promise<FeatureExtractor> {
  const rt = runtime();
  if (rt.extractorPromise) return rt.extractorPromise;
  if (rt.state === "error" && Date.now() - rt.lastErrorAt < ERROR_RETRY_MS) {
    throw new Error(rt.lastError ?? "مدل در دسترس نیست");
  }

  rt.state = "loading";
  rt.lastError = null;
  const started = Date.now();
  rt.extractorPromise = (async () => {
    const mod = await import("@huggingface/transformers");
    mod.env.cacheDir = cacheDir();
    mod.env.allowLocalModels = true;
    mod.env.allowRemoteModels = true;
    const pipe = await mod.pipeline("feature-extraction", AI_MODEL_ID, {
      dtype: AI_MODEL_DTYPE,
    } as never);
    rt.loadMs = Date.now() - started;
    rt.loadedAt = new Date().toISOString();
    rt.state = "ready";
    return pipe as unknown as FeatureExtractor;
  })().catch((error: unknown) => {
    rt.state = "error";
    rt.lastError =
      error instanceof Error ? error.message : "خطا در بارگذاری مدل";
    rt.lastErrorAt = Date.now();
    rt.loadMs = null;
    rt.loadedAt = null;
    rt.extractorPromise = null;
    throw error;
  });
  return rt.extractorPromise;
}

function remember(rt: AiRuntime, text: string, vector: Float32Array) {
  if (rt.cache.has(text)) rt.cache.delete(text);
  else if (rt.cache.size >= CACHE_LIMIT) {
    const oldest = rt.cache.keys().next().value;
    if (oldest !== undefined) rt.cache.delete(oldest);
  }
  rt.cache.set(text, vector);
}

function normalizeInput(text: string) {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_CHARS) || "—";
}

export interface SemanticEmbeddingResult {
  vectors: Float32Array[];
  source: "model" | "fallback";
  dim: number;
  embedMs: number;
  modelLoadMs: number | null;
}

/** تبدیل متن‌ها به بردار معنایی با مدل واقعی؛ در صورت خطا، fallback هش‌محور */
export async function semanticEmbed(
  rawTexts: string[],
): Promise<SemanticEmbeddingResult> {
  const rt = runtime();
  const texts = rawTexts.map(normalizeInput);
  const started = Date.now();
  const result: Array<Float32Array | undefined> = new Array(texts.length);
  const missing = new Map<string, number[]>();

  texts.forEach((text, index) => {
    const cached = rt.cache.get(text);
    if (cached) {
      // تازه‌سازی ترتیب LRU
      rt.cache.delete(text);
      rt.cache.set(text, cached);
      result[index] = cached;
    } else {
      const list = missing.get(text) ?? [];
      list.push(index);
      missing.set(text, list);
    }
  });

  if (missing.size === 0) {
    return {
      vectors: result as Float32Array[],
      source: "model",
      dim: AI_EMBEDDING_DIM,
      embedMs: Date.now() - started,
      modelLoadMs: rt.loadMs,
    };
  }

  try {
    const pipe = await loadExtractor();
    const unique = [...missing.keys()];
    const computed: Float32Array[] = [];
    for (let offset = 0; offset < unique.length; offset += BATCH_SIZE) {
      const batch = unique.slice(offset, offset + BATCH_SIZE);
      const output = await pipe(batch, { pooling: "mean", normalize: true });
      const rows = output.tolist();
      for (const row of rows) computed.push(new Float32Array(row));
    }
    unique.forEach((text, index) => {
      const vector = computed[index];
      remember(rt, text, vector);
      for (const target of missing.get(text) ?? []) result[target] = vector;
    });
    return {
      vectors: result as Float32Array[],
      source: "model",
      dim: AI_EMBEDDING_DIM,
      embedMs: Date.now() - started,
      modelLoadMs: rt.loadMs,
    };
  } catch (error) {
    console.warn(
      "[ai] server model unavailable, using hash fallback:",
      error instanceof Error ? error.message : "unknown",
    );
    texts.forEach((text, index) => {
      if (!result[index]) result[index] = hashEmbedText(text, HASH_DIM);
    });
    return {
      vectors: result as Float32Array[],
      source: "fallback",
      dim: HASH_DIM,
      embedMs: Date.now() - started,
      modelLoadMs: null,
    };
  }
}

export function getAiModelStatus(): AiModelStatus {
  const rt = runtime();
  return {
    model: AI_MODEL_ID,
    dtype: AI_MODEL_DTYPE,
    dim: AI_EMBEDDING_DIM,
    cacheDir: ".cache/huggingface",
    state: rt.state,
    error: rt.lastError,
    loadMs: rt.loadMs,
    loadedAt: rt.loadedAt,
    cachedEmbeddings: rt.cache.size,
  };
}

/** بارگذاری گرم مدل (برای instrumentation یا اسکریپت استقرار) */
export async function warmUpAiModel(): Promise<boolean> {
  if (process.env.LIBGEN_DISABLE_AI === "1") return false;
  try {
    await loadExtractor();
    // یک استنتاج کوچک تا گراف ONNX هم گرم شود
    await semanticEmbed(["warm up"]);
    return true;
  } catch {
    return false;
  }
}
