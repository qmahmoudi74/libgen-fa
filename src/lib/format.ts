import { LANGUAGE_NAMES } from "./constants";

/** ارقام همیشه لاتین (انگلیسی) و خوانا نمایش داده می‌شوند؛ خروجی بدون تغییر است. */
export function plainDigits(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "";
  return String(value);
}

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";

/** تبدیل ارقام فارسی/عربی به ارقام لاتین برای ورودی‌ها و پارامترهای URL */
export function toLatinDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const index = PERSIAN_DIGITS.indexOf(digit);
    if (index >= 0) return String(index);
    return String(ARABIC_DIGITS.indexOf(digit));
  });
}

export function formatNumber(
  value: string | number | null | undefined,
): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return plainDigits(String(value));
  return n.toLocaleString("en-US");
}

export function formatBytes(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return plainDigits(String(value));
  const units = ["بایت", "کیلوبایت", "مگابایت", "گیگابایت"];
  let size = n;
  let i = 0;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/** تاریخ میلادی → تاریخ شمسی با ارقام لاتین */
export function formatDate(
  value: string | null | undefined,
  withTime = false,
): string {
  if (!value) return "—";
  const date = new Date(
    value.replace(" ", "T") + (value.length <= 10 ? "T00:00:00" : ""),
  );
  if (Number.isNaN(date.getTime())) return plainDigits(value);
  return new Intl.DateTimeFormat("fa-IR-u-nu-latn", {
    calendar: "persian",
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" as const } : {}),
  }).format(date);
}

const LANGUAGE_CANONICAL: Record<string, string> = {
  انگلیسی: "english",
  فارسی: "persian",
  روسی: "russian",
  عربی: "arabic",
  ترکی: "turkish",
  آلمانی: "german",
  فرانسوی: "french",
  اسپانیایی: "spanish",
  ایتالیایی: "italian",
  چینی: "chinese",
  ژاپنی: "japanese",
  کره‌ای: "korean",
  اندونزیایی: "indonesian",
  پرتغالی: "portuguese",
  هلندی: "dutch",
  لهستانی: "polish",
  اوکراینی: "ukrainian",
  عبری: "hebrew",
  هندی: "hindi",
  سوئدی: "swedish",
  لاتین: "latin",
  آذربایجانی: "azerbaijani",
  اردو: "urdu",
  farsi: "persian",
  per: "persian",
  fas: "persian",
  ger: "german",
  deu: "german",
  fre: "french",
  fra: "french",
  spa: "spanish",
  ita: "italian",
  ara: "arabic",
  tur: "turkish",
  chi: "chinese",
  zho: "chinese",
  jpn: "japanese",
  kor: "korean",
  ind: "indonesian",
  por: "portuguese",
  dut: "dutch",
  nld: "dutch",
  pol: "polish",
  ukr: "ukrainian",
  heb: "hebrew",
  hin: "hindi",
  swe: "swedish",
  lat: "latin",
  eng: "english",
  rus: "russian",
};

/** نام زبان را به شکل کانونی انگلیسی (lowercase) برمی‌گرداند تا مقایسه‌ها یکدست باشند */
export function normalizeLanguage(value?: string | null): string | undefined {
  if (!value) return undefined;
  const raw = value.trim().toLowerCase();
  if (!raw) return undefined;
  // برچسب‌هایی مثل «Persian, Modern» یا «English;Russian» را به زبان اصلی نگاشت می‌کند
  const key = raw
    .split(/[;,/|]/)[0]
    .replace(/\([^)]*\)/g, "")
    .trim();
  if (!key) return undefined;
  return LANGUAGE_CANONICAL[key] ?? LANGUAGE_CANONICAL[raw] ?? key;
}

export function languageName(
  value: string | null | undefined,
  code?: string | null,
): string {
  if (code) {
    const key = code.toLowerCase();
    if (LANGUAGE_NAMES[key]) return LANGUAGE_NAMES[key];
  }
  if (!value) return "—";
  const key = value.toLowerCase().slice(0, 3);
  if (LANGUAGE_NAMES[key]) return LANGUAGE_NAMES[key];
  return value;
}

export function clean(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/** سال انتشار معقول (۱۵۰۰ تا سال آینده)؛ داده‌های پرت مثل ۱۲۴۵ را حذف می‌کند */
export function validYear(
  value: string | number | null | undefined,
): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  const match = text.match(/\b(1[5-9]\d{2}|20\d{2}|21\d{2})\b/);
  if (!match) return undefined;
  const year = Number(match[1]);
  return year <= new Date().getFullYear() + 1 ? match[1] : undefined;
}

export function truncate(value: string, max = 160): string {
  const text = clean(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

export function coverPath(
  md5?: string | null,
  libgenId?: string | number | null,
  meta?: { title?: string; author?: string; isbn?: string },
): string | undefined {
  if (!md5 || !/^[a-f0-9]{32}$/i.test(md5)) return undefined;
  const id = Number(libgenId || 0);
  // شاخهٔ هزارتایی (مثلاً 5880701 → 5880000)؛ بدون آن از ads.php حل می‌شود.
  const bucket =
    Number.isFinite(id) && id > 0 ? Math.floor(id / 1000) * 1000 : 0;
  const params = new URLSearchParams({ md5 });
  if (bucket) params.set("bucket", String(bucket));
  if (meta?.title) params.set("title", meta.title.slice(0, 120));
  if (meta?.author) params.set("author", meta.author.slice(0, 120));
  if (meta?.isbn) params.set("isbn", meta.isbn.slice(0, 120));
  return `/api/covers?${params.toString()}`;
}
