import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PageHeader, SectionTitle } from "@/components/ui";
import { baseUrl } from "@/lib/config";

export const metadata = { title: "مستندات API" };

const ENDPOINTS: Array<[string, string, string, string]> = [
  [
    "GET",
    "brand",
    "/api/search",
    "جست‌وجوی متنی با پارامترهای index.php؛ فیلترهای زبان (lang)، نوع فایل (ext)، سال (year)، حجم (fsize)، نویسنده (author) و ناشر (publisher) با حالت گوگل لایبجن اعمال می‌شوند",
  ],
  [
    "GET",
    "brand",
    "/api/json",
    "پروکسی اعتبارسنجی‌شدهٔ json.php رسمی با فهرست سفید پارامترها",
  ],
  [
    "GET",
    "brand",
    "/api/detail/:id",
    "جزئیات کامل فایل: متادیتا، فیلدهای اضافه، لینک دانلود و آینه‌ها",
  ],
  [
    "GET",
    "emerald",
    "/api/download?md5=",
    "لینک دانلود تازه (get.php) به‌همراه BibTeX",
  ],
  [
    "GET",
    "gold",
    "/api/covers?md5=&bucket=&title=&author=&isbn=",
    "زنجیرهٔ کاور: لایبجن ← Open Library (شابک/عنوان) ← جلد هنری تولیدی",
  ],
  [
    "GET",
    "violet",
    "/api/trending",
    "کتاب‌های داغ امروز از Open Library API (و در صورت خطا، کلیدواژه‌های مفید فید RSS)",
  ],
  [
    "GET",
    "violet",
    "/api/assist?q=",
    "دستیار جست‌وجو: پاک‌سازی عبارت، تشخیص زبان/خط، کلیدواژه‌ها و مفاهیم مرتبط با مدل معنایی",
  ],
  [
    "POST",
    "violet",
    "/api/recommend",
    "پیشنهاد کتاب با مدل چندزبانهٔ سرور؛ ورودی seedText/queries/language/excludeIds/limit",
  ],
  [
    "POST",
    "violet",
    "/api/translate",
    "ترجمهٔ کامل توضیحات کتاب به فارسی با مدل NLLB سرور؛ ورودی text/language/target/stream و خروجی شامل ترجمهٔ کامل (یا NDJSON بخش‌به‌بخش)، تعداد بخش‌ها و کش",
  ],
  [
    "GET",
    "brand",
    "/api/latest?page=&limit=",
    "آخرین کتاب‌ها از فید RSS به‌صورت JSON",
  ],
  [
    "GET",
    "brand",
    "/api/entity/:type/:id",
    "رکورد خام اشیا (a, s, p, e, w) همراه زیرآرایه‌ها",
  ],
  ["GET", "brand", "/api/export", "دانلود خروجی JSON شناسه‌های نتایج جست‌وجو"],
  [
    "POST",
    "gold",
    "/api/batch",
    "جست‌وجوی دسته‌ای (strings, objects, searchin و…)",
  ],
  [
    "GET",
    "brand",
    "/api/mirrors?refresh=1",
    "وضعیت دامنه‌ها و ترتیب تعویض خودکار",
  ],
  [
    "GET",
    "emerald",
    "/api/health",
    "سلامت واقعی سرویس: probe زندهٔ بالادست، پایش دامنه‌ها و وضعیت مدل هوش مصنوعی",
  ],
  [
    "POST/GET",
    "emerald",
    "/api/vitals",
    "ثبت و خلاصهٔ p75 متریک‌های Web Vitals (TTFB/FCP/LCP/CLS/INP) بدون داده شخصی",
  ],
];

const SAMPLE = `# search with filters and official Libgen sorting
GET /api/search?req=python&curtab=f&topics[]=l&order=title&ordermode=asc&page=2

# "most popular" preset (enriched with Open Library API)
GET /api/search?req=python&curtab=f&order=popular&ordermode=desc

# language / file type / year / size / author / publisher filters (Libgen Google mode)
GET /api/search?req=python&curtab=f&lang=eng&ext=pdf&year=2020&fsize=%3E5
GET /api/search?req=harry&curtab=f&author=rowling&publisher=bloomsbury

# official json.php proxy (validated params)
GET /api/json?object=e&ids=149352601&fields=*&addkeys=101,308,996
GET /api/json?object=f&md5=56be2a6f3f21391fcc03c6cb452e208f&topic=l
GET /api/json?object=e&mode=modified&timefirst=2026-12-23&timelast=2026-12-30&limit1=100

# semantic assistant + recommendations (server model)
GET  /api/assist?q=artificial%20intelligence
POST /api/recommend
{ "seedText": "artificial intelligence and machine learning",
  "queries": ["artificial intelligence", "machine learning"],
  "language": "english", "limit": 12, "mode": "personal" }

# complete book description translation (Persian target; original text is kept client-side)
POST /api/translate
{ "text": "This book is a practical introduction to Python...",
  "language": "English", "target": "fa" }

# progressive full translation (NDJSON events: start, chunk, done/skipped/error)
POST /api/translate
{ "text": "This book is a practical introduction to Python...",
  "language": "English", "target": "fa", "stream": true }

# batch search
POST /api/batch
{ "strings": ["Python Crash Course", "9780596513986"],
  "objects": "e", "searchin": "auto" }`;

const TONE_BADGE: Record<string, string> = {
  brand: "badge-brand",
  violet: "badge-violet",
  emerald: "badge-emerald",
  gold: "badge-gold",
};

export default function DocsPage() {
  return (
    <div className="container-page max-w-5xl space-y-8 py-8">
      <PageHeader
        eyebrow="برای توسعه‌دهندگان"
        icon={<Icon name="code" size={21} />}
        title="مستندات API"
        description={
          <>
            این پروژه یک لایهٔ سروری امن روی APIهای{" "}
            <span dir="ltr" className="font-mono text-ink">
              {baseUrl()}
            </span>{" "}
            است. چون سایت اصلی هدر CORS ارسال نمی‌کند، همهٔ درخواست‌ها از بک‌اند
            Next.js عبور می‌کنند، اعتبارسنجی و کش می‌شوند و هنگام خطای یک دامنه به
            دامنهٔ بعدی می‌روند.
          </>
        }
      />

      <section className="card p-6 md:p-7">
        <SectionTitle
          eyebrow="مقاوم‌سازی"
          icon={<Icon name="shieldCheck" size={18} />}
          title="تعویض خودکار دامنه (Hedged Failover)"
        />
        <div className="space-y-4 text-sm leading-8">
          <p className="flex items-start gap-3">
            <Icon
              name="waves"
              size={19}
              className="mt-1.5 shrink-0 text-emerald"
            />
            <span>
              فهرست دامنه‌های سالم از{" "}
              <span dir="ltr" className="font-mono text-xs">
                libgen.help/api/mirror-status
              </span>{" "}
              خوانده می‌شود (کش ۶۰ ثانیه‌ای و بدون کش Next.js)، بر اساس زمان پاسخ
              مرتب می‌گردد و دامنه‌های{" "}
              <span dir="ltr" className="font-mono text-xs">
                down
              </span>{" "}
              حذف می‌شوند. اگر همه down باشند، همهٔ کاندیدها و فهرست ایستای داخلی
              امتحان می‌شوند.
            </span>
          </p>
          <p className="flex items-start gap-3">
            <Icon
              name="timer"
              size={19}
              className="mt-1.5 shrink-0 text-brand"
            />
            <span>
              درخواست‌های GET به‌صورت پلکانی (hedged) انجام می‌شوند: دامنهٔ اول شروع
              می‌شود و اگر تا ۱٫۸ ثانیه پاسخ نداد یا خطا داد، دامنهٔ بعدی هم‌زمان
              شروع می‌شود؛ حداکثر ۴ دامنه و اولین پاسخ موفق برنده است. دامنهٔ
              خطادار ۳ دقیقه در حالت خنکی (cooldown) می‌ماند.
            </span>
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/status" className="btn btn-sm btn-soft">
              <Icon name="pulse" size={14} /> صفحهٔ وضعیت
            </Link>
            <a
              href="/api/health"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm font-mono"
              dir="ltr"
            >
              /api/health
            </a>
            <a
              href="/api/mirrors"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm font-mono"
              dir="ltr"
            >
              /api/mirrors
            </a>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle
          eyebrow="مرجع"
          icon={<Icon name="database" size={18} />}
          title="اندپوینت‌های داخلی"
        />
        <div className="card-flat overflow-hidden">
          <div className="table-wrap !rounded-none !border-0">
            <table className="data">
              <thead>
                <tr>
                  <th className="w-24">متد</th>
                  <th className="w-72">مسیر</th>
                  <th>توضیح</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map(([method, tone, path, desc]) => (
                  <tr key={path}>
                    <td>
                      <span
                        className={`badge font-mono text-[10px] ${TONE_BADGE[tone] ?? "badge-brand"}`}
                        dir="ltr"
                      >
                        {method}
                      </span>
                    </td>
                    <td
                      className="text-right font-mono text-[11.5px]"
                      dir="ltr"
                    >
                      {path}
                    </td>
                    <td className="text-xs leading-6 muted">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section>
        <SectionTitle
          eyebrow="نمونه"
          icon={<Icon name="terminal" size={18} />}
          title="درخواست‌های نمونه"
        />
        <pre
          className="card scroll-thin overflow-x-auto p-5 text-[12px] leading-7"
          dir="ltr"
        >
          {SAMPLE}
        </pre>
      </section>

      <section className="card p-6 md:p-7">
        <SectionTitle
          eyebrow="هوش مصنوعی"
          icon={<Icon name="brain" size={18} />}
          title="مدل‌های هوش مصنوعی روی سرور"
        />
        <div className="space-y-4 text-sm leading-8 muted">
          <p>
            برای پیشنهادها، کتاب‌های مشابه، دستیار جست‌وجو و تحلیل کتاب از یک مدل
            embedding واقعی و سبک روی سرور استفاده می‌شود:{" "}
            <span dir="ltr" className="font-mono text-xs text-ink">
              Xenova/paraphrase-multilingual-MiniLM-L12-v2
            </span>{" "}
            (نسخهٔ quantized{" "}
            <span dir="ltr" className="font-mono text-xs text-ink">
              q8
            </span>
            ، خروجی ۳۸۴ بُعدی، چندزبانه شامل فارسی و انگلیسی) با ONNX Runtime از
            طریق{" "}
            <span dir="ltr" className="font-mono text-xs text-ink">
              @huggingface/transformers
            </span>
            . هیچ فهرست دستی از موضوعات وجود ندارد؛ دسته‌بندی‌ها از خود داده و
            شباهت معنایی استخراج می‌شوند.
          </p>
          <ul className="list-inside list-disc space-y-1.5 text-xs leading-7">
            <li>
              <b className="text-ink">بارگذاری و کش:</b> مدل هنگام راه‌اندازی
              سرور در پس‌زمینه گرم می‌شود (
              <span dir="ltr" className="font-mono">
                src/instrumentation.ts
              </span>
              )، یک‌بار در هر پروسه بارگذاری می‌شود و بردارها در حافظه (LRU تا
              ۵۰۰۰ متن) کش می‌شوند. فایل‌های مدل در{" "}
              <span dir="ltr" className="font-mono">
                .cache/huggingface
              </span>{" "}
              ذخیره می‌شوند؛ برای دانلود از قبل:{" "}
              <span dir="ltr" className="font-mono">
                npm run ai:warm
              </span>
              .
            </li>
            <li>
              <b className="text-ink">پیشنهاد کتاب:</b> کاندیدها از جست‌وجوی
              واقعی index.php (عبارت‌های پروفایل/کتاب) و در صورت کمبود از فید RSS
              می‌آیند؛ سپس با شباهت کسینوسی رتبه می‌گیرند. آستانهٔ شباهت ۰٫۳۰ است و
              کتاب‌هایی با خط غیرمجاز (چینی/ژاپنی/کره‌ای/سیریلیک وقتی ورودی فارسی
              یا انگلیسی است) پیش از رتبه‌بندی حذف می‌شوند.
            </li>
            <li>
              <b className="text-ink">دستیار جست‌وجو:</b> عبارت پاک‌سازی می‌شود،
              نتایج واقعی همان جست‌وجو گرفته و عبارت‌های نامزد از عنوان‌های آن‌ها
              استخراج و با مدل در برابر عبارت کاربر رتبه‌بندی می‌شوند.
            </li>
            <li>
              <b className="text-ink">افتادن به موتور جایگزین:</b> اگر مدل در
              دسترس نباشد، بردار هش‌محور ۱۹۲بعدی (n-gram) بدون خطا جایگزین می‌شود
              و پاسخ API با{" "}
              <span dir="ltr" className="font-mono">
                model.source = &quot;fallback&quot;
              </span>{" "}
              مشخص می‌گردد.
            </li>
            <li>
              <b className="text-ink">ترجمهٔ توضیحات کتاب:</b> مدل embedding قبلی
              فقط بردار تولید می‌کند و توان ترجمه ندارد؛ برای همین مدل ترجمهٔ{" "}
              <span dir="ltr" className="font-mono text-xs text-ink">
                Xenova/nllb-200-distilled-600M
              </span>{" "}
              (چندزبانه به فارسی، quantized q8) اضافه شده است. توضیحات غیرفارسی
              به‌صورت کامل و غیرمسدودکننده در صفحهٔ کتاب ترجمه می‌شوند، متن اصلی
              کامل همیشه بدون تغییر نمایش داده می‌شود و ترجمه‌ها در حافظه (LRU) کش
              می‌شوند. متن کامل به بخش‌های جمله‌محور (پیش‌فرض ۴۲۰ نویسه برای کیفیت
              مدل) تقسیم می‌شود، بخش‌ها با هم‌زمانی ۲ روی CPU ترجمه می‌شوند و از
              طریق استریم NDJSON به‌محض آماده‌شدن هر بخش در صفحه ظاهر می‌شوند؛ هیچ
              برش یا محدودیت طولی روی متن اعمال نمی‌شود.
            </li>
            <li>
              <b className="text-ink">حریم خصوصی:</b> پروفایل (جست‌وجوها،
              بازدیدها، نشانک‌ها و علاقه‌ها) فقط در{" "}
              <span dir="ltr" className="font-mono">
                localStorage
              </span>{" "}
              مرورگر می‌ماند؛ به سرور فقط خلاصهٔ متنی علاقه‌ها و عبارت‌های جست‌وجو
              فرستاده می‌شود، نه شناسهٔ کاربر.
            </li>
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/for-you" className="btn btn-sm btn-violet">
              <Icon name="cpu" size={14} /> صفحهٔ «پیشنهادهای من»
            </Link>
            <a
              href="/api/health"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm font-mono"
              dir="ltr"
            >
              /api/health (checks.ai)
            </a>
            <a
              href="/api/trending"
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm font-mono"
              dir="ltr"
            >
              /api/trending
            </a>
          </div>
        </div>
      </section>

      <section className="card p-6 text-sm leading-8 muted md:p-7">
        <SectionTitle
          eyebrow="بالادستی و مرتب‌سازی"
          icon={<Icon name="code" size={18} />}
          title="API رسمی لایبجن"
        />
        <p>
          <span dir="ltr" className="font-mono text-ink">
            /json.php
          </span>
          : پارامتر اجباری{" "}
          <span dir="ltr" className="font-mono text-ink">
            object=a|s|p|e|f|w
          </span>
          ؛ پارامترهای{" "}
          <span dir="ltr" className="font-mono text-ink">
            ids, md5, doi, isbn, mode=last|modified, timefirst, timelast,
            fields, addkeys, topic, limit1, limit2
          </span>{" "}
          و حداکثر ۱۰٬۰۰۰ رکورد.
        </p>
        <p className="mt-3">
          <span dir="ltr" className="font-mono text-ink">
            /index.php
          </span>
          : جست‌وجوی متنی HTML با{" "}
          <span dir="ltr" className="font-mono text-ink">
            req, curtab, columns[], objects[], topics[], page, order, ordermode
          </span>{" "}
          (۲۵ رکورد در صفحه، حداکثر ۲۰۰۰ نتیجه). فیلدهای مرتب‌سازی خود لایبجن
          محدودند به:{" "}
          <span dir="ltr" className="font-mono text-xs text-ink">
            f_id / e_id, time_added, title, series, author, publisher, year,
            filesize, extension
          </span>
          .
        </p>
        <p className="mt-3 flex items-start gap-2">
          <Icon
            name="sparkle"
            size={16}
            className="mt-1.5 shrink-0 text-violet"
          />
          <span>
            <b className="text-ink">مرتب‌سازی «محبوب‌ترین»:</b> لایبجن هیچ فیلد
            محبوبیت یا تعداد دانلودی ندارد. گزینهٔ{" "}
            <span dir="ltr" className="font-mono text-xs">
              order=popular
            </span>{" "}
            ابتدا نتایج پیش‌فرض همان صفحه را از لایبجن می‌گیرد، سپس برای ISBNهای
            موجود، تعداد «می‌خواهم بخوانم»، «خوانده‌شده» و امتیازها را از{" "}
            <span dir="ltr" className="font-mono text-xs">
              openlibrary.org/search.json
            </span>{" "}
            (کش ۲۴ساعته) می‌خواند و بر همان اساس مرتب می‌کند. کتاب‌های بدون شابک یا
            بدون رکورد Open Library در انتها و با ترتیب اصلی می‌مانند؛ هیچ عدد
            ساختگی تولید نمی‌شود.
          </span>
        </p>
        <p className="mt-3 text-xs">
          جزئیات کامل‌تر در فایل{" "}
          <span dir="ltr" className="font-mono text-ink">
            README.md
          </span>{" "}
          و{" "}
          <a
            href="https://libgen.help/"
            target="_blank"
            rel="noreferrer"
            className="link"
          >
            libgen.help
          </a>
          .
        </p>
      </section>
    </div>
  );
}
