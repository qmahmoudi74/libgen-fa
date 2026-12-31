import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import { Suspense } from "react";
import { Footer } from "@/components/Footer";
import { OverlayScrollbar } from "@/components/OverlayScrollbar";
import { RouteProgress } from "@/components/RouteProgress";
import { Sidebar } from "@/components/Sidebar";
import { ToastProvider } from "@/components/Toast";
import { WebVitals } from "@/components/WebVitals";

/** فونت دست‌خط (نسخهٔ نصب‌شده روی سیستم، variable wght 100–900) برای تیترها و برند */
const dastkhat = localFont({
  src: "./fonts/Dastkhat-Variable.ttf",
  variable: "--font-dastkhat",
  weight: "100 900",
  style: "normal",
  display: "swap",
  preload: true,
  fallback: ["Vazirmatn Variable", "Tahoma", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    default: "کتابخانهٔ فارسی | Library Genesis",
    template: "%s | کتابخانهٔ فارسی",
  },
  description:
    "جست‌وجو و مرور کتاب‌ها، مقالات و مجلات لایبجن به فارسی، با رابط راست‌به‌چپ، پیشنهادهای هوشمند سروری و API رسمی JSON",
  keywords: ["لایبجن", "کتاب", "دانلود کتاب", "Libgen", "فارسی"],
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a0c0f" },
    { media: "(prefers-color-scheme: light)", color: "#f2f4f8" },
  ],
  colorScheme: "dark light",
};

// تم تیره پیش‌فرض است؛ فقط اگر کاربر صریحاً «روشن» را انتخاب کرده باشد اعمال می‌شود.
const themeScript = `
(function(){try{
  var t=localStorage.getItem('libgen-fa-theme');
  if(t!=='light'){document.documentElement.classList.add('dark')}
}catch(e){document.documentElement.classList.add('dark')}})();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="fa"
      dir="rtl"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={dastkhat.variable}
    >
      <head>
        {/* اسکریپت استاتیک و بدون ورودی کاربر: فقط تم ذخیره‌شده را قبل از رندر اعمال می‌کند. */}
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: جلوگیری از پرش تم (FOUC) نیازمند اجرای پیش از هیدراسیون است. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased">
        <ToastProvider>
          {/* پس‌زمینهٔ مدرن و انتزاعی (شبکهٔ نقطه‌ای + هالهٔ رنگی) */}
          <div aria-hidden="true" className="page-atmosphere" />
          <Sidebar />
          <div className="flex min-h-screen flex-col lg:mr-[272px]">
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
          <OverlayScrollbar />
          <Suspense fallback={null}>
            <RouteProgress />
          </Suspense>
          <WebVitals />
        </ToastProvider>
      </body>
    </html>
  );
}
