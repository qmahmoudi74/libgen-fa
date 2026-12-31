import Link from "next/link";
import { Icon, type IconName } from "@/components/Icon";
import { PageHeader, SectionTitle } from "@/components/ui";
import { baseUrl } from "@/lib/config";

export const metadata = { title: "دربارهٔ پروژه" };

const FEATURES: Array<{
  icon: IconName;
  title: string;
  desc: string;
  tone: string;
}> = [
  {
    icon: "search",
    title: "جست‌وجوی پیشرفته",
    desc: "شش تب، فیلتر فیلد/شیء/مخزن، مرتب‌سازی رسمی لایبجن به‌علاوهٔ «محبوب‌ترین» با Open Library API، نمایش فهرستی و شبکه‌ای یکدست",
    tone: "icon-tile-brand",
  },
  {
    icon: "bookOpen",
    title: "جزئیات کامل کتاب",
    desc: "متادیتای آیکون‌دار، معرفی، برچسب‌ها، فهرست مطالب، BibTeX، آینه‌ها و دادهٔ خام API",
    tone: "icon-tile-gold",
  },
  {
    icon: "history",
    title: "تازه‌ها و تغییرات",
    desc: "یک صفحهٔ یکپارچه برای فید RSS، آخرین ورودی‌های کتابخانه (fmode:last/mode:last) و آخرین ویرایش‌ها با بازهٔ زمانی",
    tone: "icon-tile-emerald",
  },
  {
    icon: "brain",
    title: "هوش مصنوعی سرور",
    desc: "مدل چندزبانهٔ سبک روی سرور برای پیشنهاد کتاب، کتاب‌های مشابه، دستیار جست‌وجو و تحلیل کتاب — بدون فهرست موضوعی دستی",
    tone: "icon-tile-violet",
  },
  {
    icon: "sparkle",
    title: "شخصی‌سازی «پیشنهادهای من»",
    desc: "پروفایل علاقه در مرورگر ساخته می‌شود؛ مدل سرور کتاب‌های هم‌خط و نزدیک را رتبه می‌دهد و کتاب‌های نامرتبط را کنار می‌گذارد",
    tone: "icon-tile-brand",
  },
  {
    icon: "listChecks",
    title: "جست‌وجوی دسته‌ای",
    desc: "بررسی هم‌زمان چند عنوان، شابک یا MD5 با گزارش کامل و لینک مستقیم هر نتیجه",
    tone: "icon-tile-gold",
  },
  {
    icon: "globe",
    title: "تعویض خودکار دامنه",
    desc: "کشف دامنه‌های سالم از libgen.help، تلاش پلکانی هم‌زمان روی حداکثر ۴ دامنه و خنک‌سازی خودکار دامنه‌های خطادار",
    tone: "icon-tile-emerald",
  },
  {
    icon: "timer",
    title: "پایش و Web Vitals",
    desc: "وضعیت زندهٔ API، مدل هوش مصنوعی و p75 متریک‌های TTFB/FCP/LCP/CLS/INP در صفحهٔ وضعیت",
    tone: "icon-tile-violet",
  },
];

export default function AboutPage() {
  return (
    <div className="container-page max-w-4xl space-y-8 py-8">
      <PageHeader
        eyebrow="معرفی"
        icon={<Icon name="bookOpen" size={21} />}
        title="دربارهٔ کتابخانهٔ فارسی"
        description={
          <>
            یک رابط کاربری فارسی، راست‌به‌چپ و واکنش‌گرا برای جست‌وجو در داده‌های{" "}
            <span dir="ltr">Library Genesis</span>. تمام اطلاعات از APIهای عمومی{" "}
            <span dir="ltr" className="font-mono text-ink">
              json.php
            </span>{" "}
            و{" "}
            <span dir="ltr" className="font-mono text-ink">
              index.php
            </span>{" "}
            و فید RSS سایت اصلی گرفته می‌شود؛ این پروژه هیچ کتابی میزبانی، آپلود
            یا توزیع نمی‌کند و فقط لینک‌های ارائه‌شده توسط منبع را نمایش می‌دهد.
          </>
        }
      />

      <section>
        <SectionTitle
          eyebrow="قابلیت‌ها"
          icon={<Icon name="sparkle" size={18} />}
          title="چه چیزهایی آماده است؟"
        />
        <div className="grid gap-3 sm:grid-cols-2">
          {FEATURES.map(({ icon, title, desc, tone }) => (
            <div
              key={title}
              className="card-flat hover-lift flex items-start gap-3.5 p-4"
            >
              <span className={`icon-tile size-10 rounded-xl ${tone}`}>
                <Icon name={icon} size={19} />
              </span>
              <div>
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="mt-1 text-xs leading-6 muted">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card p-6 md:p-7">
        <SectionTitle
          eyebrow="فنی"
          icon={<Icon name="cpu" size={18} />}
          title="پشت صحنه"
        />
        <div className="space-y-3 text-sm leading-8 muted">
          <p className="flex items-start gap-3">
            <Icon
              name="shieldCheck"
              size={18}
              className="mt-1.5 shrink-0 text-emerald"
            />
            <span>
              سایت مقصد هدر CORS ارسال نمی‌کند و{" "}
              <span dir="ltr" className="font-mono text-ink">
                robots.txt
              </span>{" "}
              آن محدودکننده است؛ بنابراین یک پروکسی سمت سرور با کش، محدودیت
              هم‌زمانی و تایم‌اوت ضروری است. تمام آدرس‌ها فقط به دامنه‌های{" "}
              <span dir="ltr" className="font-mono text-ink">
                libgen.*
              </span>{" "}
              فهرست‌شده اجازه داده می‌شوند، کاورها علاوه بر لایبجن از Open Library
              تکمیل و در نهایت با جلد هنری تولیدی جایگزین می‌شوند.
            </span>
          </p>
          <p className="flex items-start gap-3">
            <Icon
              name="brain"
              size={18}
              className="mt-1.5 shrink-0 text-violet"
            />
            <span>
              مدل هوش مصنوعی سرور{" "}
              <span dir="ltr" className="font-mono text-xs text-ink">
                Xenova/paraphrase-multilingual-MiniLM-L12-v2
              </span>{" "}
              (quantized q8، ۳۸۴ بُعد) با ONNX Runtime روی همین سرور اجرا می‌شود،
              هنگام راه‌اندازی گرم می‌شود و بردارها را در حافظه کش می‌کند. اگر مدل
              در دسترس نباشد، موتور برداری جایگزین بدون قطعی سرویس فعال می‌ماند.
              بخش «مستندات API» جزئیات کامل مدل و اندپوینت‌ها را توضیح می‌دهد.
            </span>
          </p>
          <p className="flex items-start gap-3">
            <Icon
              name="pulse"
              size={18}
              className="mt-1.5 shrink-0 text-brand"
            />
            <span>
              صفحهٔ وضعیت با probe زندهٔ واقعی (نه مقدار ثابت) کار می‌کند، ترتیب
              دقیق fallback را نشان می‌دهد و Web Vitals بازدیدکنندگان را به‌صورت
              p75 و بدون داده شخصی گزارش می‌کند.
            </span>
          </p>
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/docs" className="btn btn-sm btn-primary">
          <Icon name="code" size={14} /> مستندات API
        </Link>
        <Link href="/status" className="btn btn-sm btn-soft">
          <Icon name="pulse" size={14} /> وضعیت سامانه
        </Link>
        <a
          href={baseUrl()}
          target="_blank"
          rel="noreferrer"
          className="btn btn-sm"
          dir="ltr"
        >
          {baseUrl().replace("https://", "")}
        </a>
      </div>

      <p className="flex items-center gap-1.5 text-xs muted">
        <Icon name="heart" size={13} className="text-rose" /> ساخته‌شده با
        Next.js، TypeScript، Tailwind CSS و مدل معنایی محلی روی سرور
      </p>
    </div>
  );
}
