/**
 * ابزارهای سبک زبان فارسی/انگلیسی که هم در مرورگر و هم روی سرور قابل استفاده‌اند:
 * یکسان‌سازی متن، حذف کلمات پرکننده، کلیدواژه‌یابی آماری، تشخیص خط/زبان و شباهت کسینوسی.
 *
 * مدل معنایی واقعی روی سرور در `ai-server.ts` بارگذاری می‌شود
 * (Xenova/paraphrase-multilingual-MiniLM-L12-v2، ۳۸۴ بُعد، چندزبانه).
 * تابع `embedText` این فایل فقط پشتیبانِ اضطراری وقتی مدل سرور در دسترس نیست است.
 */

const STOP_WORDS = new Set(
  (
    "و در به از که این آن با را برای تا یا هم نیز بر است هست بود شد شده می نمی های ها یک یه " +
    "چه چی کجا چگونه چطور چرا اگر اما ولی بعد قبل درباره راجع مورد بین بدون روی " +
    "زیر میان پیش همه هر چند خیلی بسیار فقط دیگر خودشان خودم خودت ما شما آنها ایشان او من تو " +
    "می‌شود میشود میشود نمی‌شود نمیشود کتاب کتاب‌ها کتابها دانلود پیدا بگرد بده کن بکن " +
    "می‌خواهم میخواهم لطفا جدید بهترین بهترین‌های ویرایش چاپ جلد " +
    "the a an of and or to in on for with without about from by is are was were be been " +
    "this that these those it its as at into over under after before new best book books " +
    "find download please pdf epub edition volume vol series part"
  ).split(/\s+/),
);

/** کلمات پرکنندهٔ عبارت جست‌وجو (برای پیشنهاد عبارت تمیزتر) */
const FILLER_WORDS = new Set(
  "کتاب کتابهای کتاب‌های کتابها دانلود پیدا بگرد بده کن بکن میخواهم می‌خواهم لطفا درباره درباره‌ی راجع مورد یک یه بهترین بهترین‌های book books download find please about pdf epub the a an of for on in to".split(
    /\s+/,
  ),
);

/** یکسان‌سازی نویسه‌های فارسی/عربی و حذف اعراب (نیم‌فاصله حفظ می‌شود) */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ةۀ]/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, " ")
    .trim();
}

/** شکل تاشده برای مقایسه و هش‌کردن: نیم‌فاصله حذف می‌شود تا «می‌شود» و «میشود» یکی شوند */
export function foldText(input: string): string {
  return normalizeText(input).replace(/\u200c/g, "");
}

export function tokenize(text: string, keepStopwords = false): string[] {
  const tokens = normalizeText(text).split(/[^\p{L}\p{N}\u200c]+/u);
  const out: string[] = [];
  for (const raw of tokens) {
    const token = raw.replace(/^\u200c+|\u200c+$/g, "");
    const folded = token.replace(/\u200c/g, "");
    if (folded.length < 2) continue;
    if (!keepStopwords && (STOP_WORDS.has(folded) || STOP_WORDS.has(token)))
      continue;
    if (/^\d+$/.test(folded)) continue;
    out.push(token);
  }
  return out;
}

/** کلیدواژه‌های معنادار متن (آماری؛ برای برچسب‌ها و پیشنهاد جست‌وجو) */
export function extractKeywords(text: string, limit = 8): string[] {
  const tokens = tokenize(text);
  const freq = new Map<string, number>();
  for (const token of tokens) {
    const folded = token.replace(/\u200c/g, "");
    if (folded.length < 3) continue;
    freq.set(token, (freq.get(token) ?? 0) + 1);
  }
  return [...freq.entries()]
    .map(([token, count]) => {
      const folded = token.replace(/\u200c/g, "");
      return {
        token,
        score: count * (1 + Math.min(folded.length, 12) / 24),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.token);
}

export type TextScript =
  "arabic" | "latin" | "cjk" | "cyrillic" | "other" | "none";

function countScripts(text: string): Record<TextScript, number> {
  const counts: Record<TextScript, number> = {
    arabic: 0,
    latin: 0,
    cjk: 0,
    cyrillic: 0,
    other: 0,
    none: 0,
  };
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (
      (code >= 0x0600 && code <= 0x06ff) ||
      (code >= 0x0750 && code <= 0x077f) ||
      (code >= 0xfb50 && code <= 0xfeff)
    ) {
      counts.arabic += 1;
    } else if (
      (code >= 0x0041 && code <= 0x005a) ||
      (code >= 0x0061 && code <= 0x007a) ||
      (code >= 0x00c0 && code <= 0x024f)
    ) {
      counts.latin += 1;
    } else if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3040 && code <= 0x30ff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0x3400 && code <= 0x4dbf)
    ) {
      counts.cjk += 1;
    } else if (code >= 0x0400 && code <= 0x04ff) {
      counts.cyrillic += 1;
    } else if (/[\p{L}]/u.test(char)) {
      counts.other += 1;
    } else {
      counts.none += 1;
    }
  }
  return counts;
}

/** خط غالب متن (برای تشخیص سریع زبان/فیلتر پیشنهادها) */
export function detectScript(text: string): TextScript {
  const counts = countScripts(text);
  const entries = (
    ["arabic", "latin", "cjk", "cyrillic", "other"] as const
  ).map((key) => [key, counts[key]] as const);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  if (total === 0) return "none";
  const [best, bestCount] = entries.sort((a, b) => b[1] - a[1])[0];
  return bestCount / total >= 0.45 ? best : "other";
}

/** زبان تقریبی برای نمایش در دستیار (فارسی/انگلیسی/ترکیبی) */
export function detectLanguage(text: string): "fa" | "en" | "mixed" | null {
  const counts = countScripts(text);
  const fa = counts.arabic;
  const en = counts.latin;
  if (!fa && !en) return null;
  if (fa > 0 && en > 0)
    return fa > en * 2 ? "fa" : en > fa * 2 ? "en" : "mixed";
  return fa ? "fa" : "en";
}

export interface QueryInsight {
  original: string;
  cleaned: string;
  keywords: string[];
  language: "fa" | "en" | "mixed" | null;
  script: TextScript;
}

/** تحلیل سریع عبارت جست‌وجو در مرورگر: حذف کلمات پرکننده + کلیدواژه‌ها */
export function analyzeQuery(query: string): QueryInsight {
  const original = query.replace(/\s+/g, " ").trim();
  const allTokens = original
    .split(/\s+/)
    .map((token) => token.replace(/[.,،؛:!؟?()"'«»[\]]/g, ""))
    .filter((token) => token.length > 0);
  const kept = allTokens.filter((token) => !FILLER_WORDS.has(foldText(token)));
  const cleaned = (kept.length ? kept : allTokens).join(" ").trim();
  return {
    original,
    cleaned,
    keywords: extractKeywords(original, 6),
    language: detectLanguage(original),
    script: detectScript(original),
  };
}

/* ------------------------------------------------------------------ */
/* بردار هش‌محور پشتیبان (فقط وقتی مدل سرور بارگذاری نشده/خطا داده)     */
/* ------------------------------------------------------------------ */

function hash32(text: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export const EMBEDDING_DIM = 192;

export function embedText(text: string, dim = EMBEDDING_DIM): Float32Array {
  const vector = new Float32Array(dim);
  const tokens = tokenize(text).map((token) => token.replace(/\u200c/g, ""));
  const add = (feature: string, weight: number) => {
    const hash = hash32(feature, 0x9e3779b1);
    const index = hash % dim;
    const sign = hash & 0x80000000 ? -1 : 1;
    vector[index] += sign * weight;
  };

  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  for (const [token, count] of counts) {
    add(`w:${token}`, 1 + Math.log(count));
    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i++) {
        add(`c:${token.slice(i, i + 3)}`, 0.22);
      }
    }
  }
  for (let i = 0; i + 1 < tokens.length; i++) {
    add(`b:${tokens[i]} ${tokens[i + 1]}`, 0.55);
  }

  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vector[i] * vector[i];
  norm = Math.sqrt(norm);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) vector[i] /= norm;
  }
  return vector;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) sum += a[i] * b[i];
  return sum;
}
