/** مقادیر معتبر API بالادستی (libgen.la/json.php و index.php) */

export const OBJECTS = ["a", "s", "p", "e", "f", "w"] as const;
export type ObjectKey = (typeof OBJECTS)[number];

export const TOPICS = ["l", "c", "m", "a", "s", "f", "r"] as const;
export type TopicKey = (typeof TOPICS)[number];

export const COLUMNS = ["t", "a", "s", "y", "p", "i"] as const;
export type ColumnKey = (typeof COLUMNS)[number];

export const ORDER_MODES = ["asc", "desc"] as const;
export type OrderMode = (typeof ORDER_MODES)[number];

export const FILESUNS = ["all", "sort", "unsort"] as const;
export type FilesUns = (typeof FILESUNS)[number];

export const ORDERS = [
  "e_id",
  "f_id",
  "time_added",
  "title",
  "series",
  "author",
  "publisher",
  "year",
  "filesize",
  "extension",
] as const;
export type OrderKey = (typeof ORDERS)[number];

export const OBJECT_LABELS: Record<ObjectKey, string> = {
  f: "فایل‌ها",
  e: "نسخه‌ها",
  s: "مجموعه‌ها",
  a: "نویسندگان",
  p: "ناشران",
  w: "آثار",
};

export const OBJECT_SINGULAR: Record<ObjectKey, string> = {
  f: "فایل",
  e: "نسخه",
  s: "مجموعه",
  a: "نویسنده",
  p: "ناشر",
  w: "اثر",
};

export const TOPIC_LABELS: Record<TopicKey, string> = {
  l: "لایبجن (کتاب)",
  c: "کمیک",
  m: "مجله",
  a: "مقالات علمی",
  s: "استاندارد‌ها",
  f: "داستانی",
  r: "داستانی روسی",
};

export const COLUMN_LABELS: Record<ColumnKey, string> = {
  t: "عنوان",
  a: "نویسنده",
  s: "مجموعه",
  y: "سال",
  p: "ناشر",
  i: "شابک",
};

/** فیلترهای زبان (کد ISO 639-2 مورد قبول حالت گوگل لایبجن) */
export const LANG_FILTERS = [
  { value: "", label: "همهٔ زبان‌ها" },
  { value: "eng", label: "انگلیسی" },
  { value: "fas", label: "فارسی" },
  { value: "ara", label: "عربی" },
  { value: "ger", label: "آلمانی" },
  { value: "fre", label: "فرانسوی" },
  { value: "spa", label: "اسپانیایی" },
  { value: "ita", label: "ایتالیایی" },
  { value: "rus", label: "روسی" },
  { value: "tur", label: "ترکی" },
  { value: "chi", label: "چینی" },
  { value: "jpn", label: "ژاپنی" },
  { value: "kor", label: "کره‌ای" },
  { value: "ind", label: "اندونزیایی" },
  { value: "por", label: "پرتغالی" },
  { value: "dut", label: "هلندی" },
  { value: "pol", label: "لهستانی" },
  { value: "ukr", label: "اوکراینی" },
  { value: "heb", label: "عبری" },
  { value: "hin", label: "هندی" },
  { value: "swe", label: "سوئدی" },
  { value: "lat", label: "لاتین" },
] as const;

/** فیلتر نوع فایل (پسوند) */
export const EXT_FILTERS = [
  { value: "", label: "همه" },
  { value: "pdf", label: "PDF" },
  { value: "epub", label: "EPUB" },
  { value: "mobi", label: "MOBI" },
  { value: "azw3", label: "AZW3" },
  { value: "djvu", label: "DJVU" },
  { value: "fb2", label: "FB2" },
  { value: "txt", label: "TXT" },
  { value: "doc", label: "DOC" },
  { value: "docx", label: "DOCX" },
  { value: "rtf", label: "RTF" },
  { value: "lit", label: "LIT" },
  { value: "chm", label: "CHM" },
  { value: "rar", label: "RAR" },
  { value: "zip", label: "ZIP" },
  { value: "cbz", label: "CBZ" },
  { value: "cbr", label: "CBR" },
] as const;

/** فیلتر حجم فایل (مگابایت) با عملگرهای مورد قبول حالت گوگل لایبجن */
export const FSIZE_FILTERS = [
  { value: "", label: "همه" },
  { value: "<1", label: "کمتر از 1 مگابایت" },
  { value: ">1", label: "بیش از 1 مگابایت" },
  { value: ">5", label: "بیش از 5 مگابایت" },
  { value: ">20", label: "بیش از 20 مگابایت" },
  { value: ">50", label: "بیش از 50 مگابایت" },
  { value: ">100", label: "بیش از 100 مگابایت" },
] as const;

export function isFsizeFilter(value: string): boolean {
  return FSIZE_FILTERS.some((item) => item.value === value);
}

export function fsizeFilterLabel(value?: string): string | undefined {
  if (!value) return undefined;
  return FSIZE_FILTERS.find((item) => item.value === value)?.label;
}

export const YEAR_FILTER_MIN = 1950;

export function isLangFilter(value: string): boolean {
  return LANG_FILTERS.some((item) => item.value === value);
}

export function isExtFilter(value: string): boolean {
  return EXT_FILTERS.some((item) => item.value === value);
}

export function langFilterLabel(value?: string): string | undefined {
  if (!value) return undefined;
  return LANG_FILTERS.find((item) => item.value === value)?.label;
}

export function extFilterLabel(value?: string): string | undefined {
  if (!value) return undefined;
  return EXT_FILTERS.find((item) => item.value === value)?.label;
}

export const ORDER_LABELS: Record<OrderKey, string> = {
  e_id: "شناسه",
  f_id: "شناسه",
  time_added: "تاریخ افزودن",
  title: "عنوان",
  series: "مجموعه",
  author: "نویسنده",
  publisher: "ناشر",
  year: "سال",
  filesize: "حجم",
  extension: "پسوند",
};

/** فیلد‌های توضیحی پرکاربرد (addkeys) */
export const ADD_KEYS = {
  language: 101,
  languageOriginal: 102,
  authorId: 402,
  publisherId: 308,
  tags: 990,
  toc: 995,
  description: 996,
  notes: 999,
  ipfs: 877,
  asin: 908,
  goodreads: 915,
  openLibrary: 920,
  googleBooks: 945,
  arxiv: 905,
  doiPrefix: 120,
} as const;

export const DETAIL_ADD_KEYS = [
  ADD_KEYS.language,
  ADD_KEYS.languageOriginal,
  ADD_KEYS.publisherId,
  ADD_KEYS.tags,
  ADD_KEYS.toc,
  ADD_KEYS.description,
  ADD_KEYS.notes,
].join(",");

/** نام فارسی زبان‌های پرتکرار (کد‌های ISO 639-2/3 سایت) */
export const LANGUAGE_NAMES: Record<string, string> = {
  eng: "انگلیسی",
  rus: "روسی",
  fas: "فارسی",
  per: "فارسی",
  ger: "آلمانی",
  deu: "آلمانی",
  fre: "فرانسوی",
  fra: "فرانسوی",
  spa: "اسپانیایی",
  ita: "ایتالیایی",
  ara: "عربی",
  tur: "ترکی",
  chi: "چینی",
  zho: "چینی",
  jpn: "ژاپنی",
  kor: "کره‌ای",
  ind: "اندونزیایی",
  por: "پرتغالی",
  dut: "هلندی",
  nld: "هلندی",
  pol: "لهستانی",
  ukr: "اوکراینی",
  heb: "عبری",
  hin: "هندی",
  swe: "سوئدی",
  lat: "لاتین",
};

export const PER_PAGE = 25;
export const MAX_RESULTS = 2000;
export const DEFAULT_TOPICS: TopicKey[] = [...TOPICS];
export const DEFAULT_OBJECTS: ObjectKey[] = [...OBJECTS];
export const DEFAULT_COLUMNS: ColumnKey[] = [...COLUMNS];

export function isObject(v: unknown): v is ObjectKey {
  return typeof v === "string" && (OBJECTS as readonly string[]).includes(v);
}
export function isTopic(v: unknown): v is TopicKey {
  return typeof v === "string" && (TOPICS as readonly string[]).includes(v);
}
export function isColumn(v: unknown): v is ColumnKey {
  return typeof v === "string" && (COLUMNS as readonly string[]).includes(v);
}
