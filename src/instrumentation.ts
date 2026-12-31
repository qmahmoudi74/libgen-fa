/**
 * هوک راه‌اندازی سرور Next.js: مدل هوش مصنوعی را در پس‌زمینه (بدون بلاک‌کردن
 * پاسخ‌دهی اولیه) گرم می‌کند تا اولین درخواست پیشنهادها منتظر بارگذاری نماند.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.LIBGEN_DISABLE_AI === "1") return;
  void import("./lib/ai-server")
    .then((mod) => mod.warmUpAiModel())
    .catch(() => false);
  if (process.env.LIBGEN_WARM_TRANSLATE !== "0") {
    void import("./lib/translate-server")
      .then((mod) => mod.warmUpTranslationModel())
      .catch(() => false);
  }
}
