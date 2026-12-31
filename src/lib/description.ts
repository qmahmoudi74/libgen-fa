/** ابزارهای مشترک سرور/مرورگر برای پاک‌سازی و نمایش توضیحات کتاب */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

/** حذف تگ‌های HTML و یکدست‌سازی فاصله‌ها/خطوط توضیحات لایبجن */
export function cleanDescriptionText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
      if (entity.startsWith("#")) {
        const hex = entity[1]?.toLowerCase() === "x";
        const code = Number.parseInt(
          hex ? entity.slice(2) : entity.slice(1),
          hex ? 16 : 10,
        );
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : " ";
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    })
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** برش متن در مرز جمله/کلمه (بدون شکستن وسط کلمه) */
function cutAtBoundary(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const boundary = Math.max(
    slice.lastIndexOf(". "),
    slice.lastIndexOf("! "),
    slice.lastIndexOf("? "),
    slice.lastIndexOf(".\n"),
    slice.lastIndexOf("!\n"),
    slice.lastIndexOf("?\n"),
    slice.lastIndexOf("\n\n"),
  );
  if (boundary >= max * 0.55) return slice.slice(0, boundary + 1).trim();
  const space = slice.lastIndexOf(" ");
  if (space >= max * 0.75) return slice.slice(0, space).trim();
  return slice.trim();
}

/** برش متن بلند برای نمایش (با سه‌نقطه در صورت کوتاه‌شدن) */
export function clipDescriptionText(
  text: string,
  max: number,
  ellipsis = true,
): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  const cut = cutAtBoundary(trimmed, max);
  return ellipsis ? `${cut}…` : cut;
}

export function isPersianLanguageLabel(language?: string | null): boolean {
  if (!language) return false;
  const value = language.trim().toLowerCase();
  return (
    /(^|[^a-z])(fa|fas|per|pes)([^a-z]|$)/.test(value) ||
    value.includes("persian") ||
    value.includes("farsi") ||
    value.includes("فارسی")
  );
}

/** تشخیص سریع فارسی‌بودن توضیحات بر اساس برچسب زبان یا خط غالب */
export function looksPersianDescription(
  text: string,
  language?: string | null,
): boolean {
  if (isPersianLanguageLabel(language)) return true;
  const sample = text.slice(0, 1500);
  const arabic = (sample.match(/[\u0600-\u06FF]/g) ?? []).length;
  const other = (
    sample.match(
      /[A-Za-z\u0400-\u04FF\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g,
    ) ?? []
  ).length;
  if (arabic < 6 || arabic < other * 1.5) return false;
  const persianChars = (sample.match(/[پچژگکی]/g) ?? []).length;
  const arabicForms = (sample.match(/[يكةى]/g) ?? []).length;
  return persianChars > 0 && persianChars >= arabicForms;
}
