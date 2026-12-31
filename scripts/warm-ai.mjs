/**
 * دانلود و گرم‌کردن مدل معنایی چندزبانه در کش محلی (.cache/huggingface)
 * استفاده: npm run ai:warm
 * در استقرار (Docker/سرور) این اسکریپت را قبل از بالا آوردن اپ اجرا کنید.
 */
import path from "node:path";
import { env, pipeline } from "@huggingface/transformers";

const modelId =
  process.env.AI_MODEL_ID || "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
const dtype = process.env.AI_MODEL_DTYPE || "q8";

env.cacheDir = path.join(process.cwd(), ".cache", "huggingface");

const started = Date.now();
console.log(`[ai] loading ${modelId} (${dtype})…`);
const pipe = await pipeline("feature-extraction", modelId, { dtype });
const loadMs = Date.now() - started;

const t0 = Date.now();
const out = await pipe(
  [
    "هوش مصنوعی و یادگیری ماشین",
    "artificial intelligence and machine learning",
    "تاریخ ایران باستان",
    "a Chinese cookbook",
  ],
  { pooling: "mean", normalize: true },
);
const embedMs = Date.now() - t0;
const [aiFa, aiEn, history, chinese] = out.tolist();
const dot = (a, b) =>
  a.reduce((sum, value, index) => sum + value * b[index], 0);

console.log(`[ai] ready in ${loadMs} ms (dim=${aiFa.length})`);
console.log(`[ai] warm batch of 4 in ${embedMs} ms`);
console.log(`[ai] fa↔en AI similarity: ${dot(aiFa, aiEn).toFixed(3)}`);
console.log(`[ai] fa AI ↔ history:     ${dot(aiFa, history).toFixed(3)}`);
console.log(`[ai] fa AI ↔ chinese:     ${dot(aiFa, chinese).toFixed(3)}`);
if (dot(aiFa, aiEn) < 0.7) {
  console.error("[ai] cross-lingual check failed");
  process.exit(1);
}

const translateModelId =
  process.env.TRANSLATE_MODEL_ID || "Xenova/nllb-200-distilled-600M";
const translateDtype = process.env.TRANSLATE_MODEL_DTYPE || "q8";
console.log(`[ai] loading ${translateModelId} (${translateDtype}).`);
const tTranslate = Date.now();
const translator = await pipeline("translation", translateModelId, {
  dtype: translateDtype,
  session_options: {
    intraOpNumThreads: Number(process.env.TRANSLATE_THREADS || 8),
    interOpNumThreads: 2,
  },
});
console.log(`[ai] translation ready in ${Date.now() - tTranslate} ms`);
const translated = await translator(
  "This book is a practical introduction to Python programming.",
  { src_lang: "eng_Latn", tgt_lang: "pes_Arab", max_new_tokens: 64 },
);
console.log(`[ai] en→fa: ${translated[0].translation_text}`);
