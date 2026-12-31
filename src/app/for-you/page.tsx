import Link from "next/link";
import { ForYouSection } from "@/components/ForYouSection";
import { Icon, type IconName } from "@/components/Icon";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "پیشنهادهای من" };

const STEPS: Array<{
  icon: IconName;
  tone: string;
  title: string;
  desc: string;
}> = [
  {
    icon: "database",
    tone: "icon-tile-brand",
    title: "پروفایل محلی",
    desc: "جست‌وجوها، بازدیدها، نشانک‌ها و علاقه‌های تو فقط در localStorage همین مرورگر ذخیره می‌شود.",
  },
  {
    icon: "cpu",
    tone: "icon-tile-violet",
    title: "مدل معنایی سرور",
    desc: "عبارت‌های تو به بردار ۳۸۴بعدی تبدیل و با کاندیدهای واقعی جست‌وجوی لایبجن مقایسه می‌شوند (Xenova/paraphrase-multilingual-MiniLM-L12-v2).",
  },
  {
    icon: "shieldCheck",
    tone: "icon-tile-emerald",
    title: "فیلتر خط و زبان",
    desc: "کتاب‌های غیرهم‌خط (مثلاً چینی وقتی فارسی/انگلیسی می‌خوانی) قبل از رتبه‌بندی کنار گذاشته می‌شوند.",
  },
];

export default function ForYouPage() {
  return (
    <div className="container-page py-8">
      <PageHeader
        eyebrow="هوش مصنوعی روی سرور"
        icon={<Icon name="brain" size={20} />}
        title="پیشنهادهای من"
        description={
          <>
            پیشنهاد کتاب‌ها بر اساس جست‌وجوها، بازدیدها، نشانک‌ها و علاقه‌های تو.
            پروفایل فقط در مرورگر خودت ساخته می‌شود و برای رتبه‌بندی معنایی، خلاصهٔ
            علاقه‌ها به مدل سبک روی همین سرور فرستاده می‌شود؛ هیچ حسابی لازم نیست.
          </>
        }
        action={
          <Link href="/docs" className="btn btn-sm btn-outline">
            <Icon name="sparkle" size={14} /> جزئیات فنی
          </Link>
        }
      />

      <ForYouSection variant="page" />

      <section className="card mt-8 p-5 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title flex items-center gap-2 text-base">
            <Icon name="cpu" size={17} className="text-violet" /> این پیشنهادها
            چطور ساخته می‌شوند؟
          </h2>
          <span className="badge badge-violet">مدل چندزبانه · ۳۸۴ بعد</span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon, tone, title, desc }) => (
            <div key={title} className="soft flex items-start gap-3 p-4">
              <span className={`icon-tile size-9 rounded-xl ${tone}`}>
                <Icon name={icon} size={17} />
              </span>
              <div>
                <h3 className="text-xs font-bold">{title}</h3>
                <p className="mt-1 text-[11px] leading-6 muted">{desc}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] leading-6 muted">
          خروجی مدل با آستانهٔ شباهت کسینوسی فیلتر می‌شود؛ اگر کتاب نزدیکی پیدا
          نشود، پیشنهاد الکی نشان داده نمی‌شود. برای پاک‌کردن کامل پروفایل از دکمهٔ
          «پاک کردن پروفایل» استفاده کن.
        </p>
      </section>
    </div>
  );
}
