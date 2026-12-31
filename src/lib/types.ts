import type {
  ColumnKey,
  FilesUns,
  ObjectKey,
  OrderMode,
  TopicKey,
} from "./constants";

export interface SearchOptions {
  req: string;
  curtab: ObjectKey;
  page: number;
  columns: ColumnKey[];
  objects: ObjectKey[];
  topics: TopicKey[];
  order?: string;
  ordermode?: OrderMode;
  covers?: boolean;
  showch?: boolean;
  gmode?: boolean;
  filesuns?: FilesUns;
  /** فیلتر زبان (کد سه‌حرفی لایبجن مثل eng/fas) */
  lang?: string;
  /** فیلتر نوع فایل/پسوند (فقط تب فایل‌ها) */
  ext?: string;
  /** فیلتر سال انتشار (میلادی) */
  year?: string;
  /** فیلتر حجم فایل مثل <1 یا >20 (مگابایت) */
  fsize?: string;
  /** فیلتر نویسنده (جست‌وجوی فیلد author در حالت گوگل) */
  author?: string;
  /** فیلتر ناشر (جست‌وجوی فیلد publisher در حالت گوگل) */
  publisher?: string;
}

export interface Mirror {
  label: string;
  href: string;
}

/** یک ردیف نرمال‌شده‌ی نتیجه، مستقل از تب */
export interface ResultItem {
  type: ObjectKey;
  id: string;
  title: string;
  subtitle?: string;
  series?: string;
  authors?: string;
  publisher?: string;
  year?: string;
  language?: string;
  pages?: string;
  size?: string;
  extension?: string;
  isbn?: string;
  md5?: string;
  fileId?: string;
  editionId?: string;
  topic?: string;
  kind?: string;
  mirrors: Mirror[];
  /** لینک داخلی برنامه */
  href: string;
  /** مسیر کاور (پروکسی شده) */
  cover?: string;
  /** محبوبیت از Open Library API (فقط وقتی مرتب‌سازی بر اساس محبوبیت فعال است) */
  popularity?: {
    score: number;
    wantToRead: number;
    alreadyRead: number;
    ratingsCount: number;
    ratingsAverage: number | null;
  };
}

export interface SearchResult {
  query: string;
  tab: ObjectKey;
  page: number;
  perPage: number;
  /** تعداد واقعی نتایج (ممکن است بیش‌تر از سقف ۲۰۰۰ باشد) */
  total: number;
  /** حداکثر نتایج قابل نمایش */
  maxResults: number;
  pages: number;
  counts: Partial<Record<ObjectKey, number>>;
  items: ResultItem[];
  /** شناسه‌های لینک JSON خود سایت (تا ۲۰۰۰) */
  jsonIds: string[];
  jsonHref: string | null;
  fetchedAt: string;
}

/** رکورد خام json.php */
export interface JsonRecord {
  [field: string]:
    | string
    | number
    | null
    | JsonRecord
    | Record<string, JsonRecord>
    | undefined;
  add?: Record<string, JsonRecord>;
  files?: Record<string, JsonRecord>;
  editions?: Record<string, JsonRecord>;
  works?: Record<string, JsonRecord>;
  series?: Record<string, JsonRecord>;
}

export type JsonResponse = Record<string, JsonRecord> | JsonRecord[];

export interface AddField {
  key: string;
  name: string;
  value: string;
}

export interface DownloadInfo {
  md5: string;
  getHref: string | null;
  downloadUrl: string | null;
  title?: string;
  series?: string;
  authors?: string;
  publisher?: string;
  year?: string;
  isbn?: string;
  bibtex?: string;
  cover?: string;
}

export interface RssBook {
  id: string;
  md5: string;
  title: string;
  authors?: string;
  series?: string;
  language?: string;
  publisher?: string;
  year?: string;
  isbn?: string;
  size?: string;
  extension?: string;
  dateAdded?: string;
  cover?: string;
}

export interface BookDetail {
  id: string;
  md5?: string;
  title: string;
  series?: string;
  authors?: string;
  publisher?: string;
  year?: string;
  isbn?: string;
  language?: string;
  pages?: string;
  size?: string;
  extension?: string;
  description?: string;
  tags?: string;
  toc?: string;
  notes?: string;
  cover?: string;
  editionId?: string;
  libgenId?: string;
  topic?: string;
  timeAdded?: string;
  timeModified?: string;
  fileName?: string;
  download?: DownloadInfo;
  mirrors: Mirror[];
  addFields: AddField[];
  raw: JsonRecord;
}

export interface BatchRow {
  query: string;
  found: boolean;
  count: number;
  ids: string[];
}

export interface ApiErrorShape {
  error: string;
  detail?: string;
}
