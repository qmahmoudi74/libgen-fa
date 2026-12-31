/** مقادیری که در مرورگر هم قابل استفادهاند (بدون وابستگی سروری) */
export const PUBLIC_BASE_URL =
  process.env.NEXT_PUBLIC_LIBGEN_BASE_URL || "https://libgen.la";
export const baseUrl = () => PUBLIC_BASE_URL;
/** همخوان با MAX_BATCH_LINES در سمت سرور */
export const MAX_BATCH_VALUE = 50;
