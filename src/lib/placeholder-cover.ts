/**
 * سازندهٔ «جلد جایگزین» برای کتاب‌هایی که کاور واقعی ندارند.
 * خروجی یک SVG قطعی (deterministic) بر اساس شناسهٔ کتاب است:
 * پالت، نقش‌مایهٔ هندسی مدرن (موج/شبکه/خطوط کتاب/مدار) و چیدمان متن از هش md5 انتخاب می‌شوند.
 */

export interface PlaceholderInput {
  title?: string;
  author?: string;
  seed: string;
}

interface Palette {
  name: string;
  bg1: string;
  bg2: string;
  accent: string;
  ink: string;
  soft: string;
}

const PALETTES: Palette[] = [
  {
    name: "شب لاجوردی",
    bg1: "#071226",
    bg2: "#1b2f63",
    accent: "#e7c27d",
    ink: "#f7f1e3",
    soft: "#d9d2c0",
  },
  {
    name: "زمرد",
    bg1: "#04231b",
    bg2: "#0e4a36",
    accent: "#f0e4c3",
    ink: "#f4fbf5",
    soft: "#c8e6d5",
  },
  {
    name: "یاقوتی",
    bg1: "#2d0814",
    bg2: "#6e1a30",
    accent: "#f3bf8f",
    ink: "#fff5ee",
    soft: "#f5cdb9",
  },
  {
    name: "بنفش سلطنتی",
    bg1: "#1a0c33",
    bg2: "#43217e",
    accent: "#f6c453",
    ink: "#f6f2ff",
    soft: "#d8ccf5",
  },
  {
    name: "فیروزه",
    bg1: "#071b2b",
    bg2: "#12495b",
    accent: "#7fe3f0",
    ink: "#ecfeff",
    soft: "#b9dde4",
  },
  {
    name: "کهربایی",
    bg1: "#2c1308",
    bg2: "#6b2a10",
    accent: "#f9d98a",
    ink: "#fff7ed",
    soft: "#ecd0b3",
  },
  {
    name: "زیتونی",
    bg1: "#0d1f16",
    bg2: "#234331",
    accent: "#d8b44e",
    ink: "#f4f1e8",
    soft: "#cdd9c8",
  },
  {
    name: "شب‌قیری",
    bg1: "#0b1018",
    bg2: "#27364f",
    accent: "#9cc4ff",
    ink: "#f8fafc",
    soft: "#c6d2e2",
  },
];

function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // آوالانش نهایی (murmur3) تا توزیع پالت و نقش‌مایه حتی برای شناسه‌های ساختاری یکنواخت باشد
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

function escapeXml(value: string): string {
  return value.replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c] ?? c,
  );
}

function isPersian(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  const words = clean.split(" ").filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > maxChars && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) {
        line = "";
        break;
      }
    } else {
      line = candidate;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  const consumed = lines.join(" ").length;
  if (clean.length > consumed + 1 && lines.length) {
    const last = lines.length - 1;
    lines[last] =
      `${lines[last].slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
  }
  return lines;
}

/** نقش‌مایه‌های مدرن و انتزاعی؛ هر کدام یک pattern بی‌درز با رنگ لهجه */
function patternDef(id: string, family: number, accent: string): string {
  switch (family % 4) {
    case 0:
      // موج‌های لایه‌ای (اورورا)
      return `<pattern id="${id}" width="120" height="120" patternUnits="userSpaceOnUse">
  <g fill="none" stroke="${accent}" stroke-width="1.15" opacity="0.46">
    <path d="M0 34C22 14 40 54 62 34s40 20 58 0"/>
    <path d="M0 62C22 42 40 82 62 62s40 20 58 0"/>
    <path d="M0 90C22 70 40 110 62 90s40 20 58 0"/>
    <path d="M0 118C22 98 40 138 62 118s40 20 58 0"/>
  </g>
</pattern>`;
    case 1:
      // شبکهٔ مهندسی نقطه‌دار (نقشهٔ آبی)
      return `<pattern id="${id}" width="44" height="44" patternUnits="userSpaceOnUse">
  <g fill="none" stroke="${accent}" stroke-width="1">
    <path d="M0 22h44M22 0v44" opacity="0.28"/>
    <path d="M0 0l44 44" opacity="0.14"/>
    <circle cx="22" cy="22" r="2.3" fill="${accent}" stroke="none" opacity="0.75"/>
    <circle cx="0" cy="0" r="1.4" fill="${accent}" stroke="none" opacity="0.45"/>
    <circle cx="44" cy="0" r="1.4" fill="${accent}" stroke="none" opacity="0.45"/>
    <circle cx="0" cy="44" r="1.4" fill="${accent}" stroke="none" opacity="0.45"/>
  </g>
</pattern>`;
    case 2:
      // خطوط عمودی مانند عطف/قفسهٔ کتاب با لهجه‌های نقطه‌ای
      return `<pattern id="${id}" width="52" height="84" patternUnits="userSpaceOnUse">
  <g fill="none" stroke="${accent}" stroke-width="1.1">
    <path d="M9 0v84M26 0v84M43 0v84" opacity="0.28"/>
    <path d="M17 18v38M34 34v26" opacity="0.5"/>
    <circle cx="9" cy="20" r="2.2" fill="${accent}" stroke="none" opacity="0.65"/>
    <circle cx="43" cy="58" r="2.2" fill="${accent}" stroke="none" opacity="0.65"/>
    <path d="M0 68h52" opacity="0.18"/>
  </g>
</pattern>`;
    default:
      // مدارهای تودرتو و قطرهای هندسی
      return `<pattern id="${id}" width="104" height="104" patternUnits="userSpaceOnUse">
  <g fill="none" stroke="${accent}" stroke-width="1.1" opacity="0.44">
    <circle cx="52" cy="52" r="42"/>
    <circle cx="52" cy="52" r="26"/>
    <circle cx="52" cy="52" r="9"/>
    <path d="M0 0l104 104M104 0L0 104" opacity="0.3"/>
    <circle cx="52" cy="10" r="2.4" fill="${accent}" stroke="none" opacity="0.8"/>
    <circle cx="10" cy="52" r="2" fill="${accent}" stroke="none" opacity="0.6"/>
    <circle cx="94" cy="52" r="2" fill="${accent}" stroke="none" opacity="0.6"/>
  </g>
</pattern>`;
  }
}

/** جلد جایگزین ۴۰۰×۶۰۰ به‌صورت SVG */
export function buildPlaceholderCover(input: PlaceholderInput): string {
  const seed = hashString(input.seed || input.title || "libgen");
  const palette = PALETTES[seed % PALETTES.length];
  const family = (seed >>> 7) % 4;
  const rawTitle =
    (input.title || "").replace(/\s+/g, " ").trim() || "بدون عنوان";
  const titleLinesForMeasure = rawTitle.length;
  const fontSize =
    titleLinesForMeasure <= 24
      ? 35
      : titleLinesForMeasure <= 58
        ? 29
        : titleLinesForMeasure <= 110
          ? 24
          : 20;
  const maxChars = Math.max(10, Math.floor(305 / (fontSize * 0.55)));
  const lines = wrapText(rawTitle, maxChars, 6);
  const rtl = isPersian(rawTitle);
  const titleFont = rtl
    ? "Tahoma, 'Segoe UI', 'IRANSans', sans-serif"
    : "Georgia, 'Times New Roman', serif";
  const lh = Math.round(fontSize * 1.55);
  const author = (input.author || "").replace(/\s+/g, " ").trim();
  const authorLines = author ? wrapText(author, 34, 2) : [];

  const CX = 208;
  const titleBlockHeight = lines.length * lh;
  const authorBlockHeight = authorLines.length
    ? authorLines.length * 22 + 20
    : 0;
  const totalHeight = titleBlockHeight + authorBlockHeight;
  const blockTop = Math.round(300 - totalHeight / 2);
  const firstBaseline = blockTop + fontSize;
  const ornamentY = blockTop - 26;

  const titleSvg = lines
    .map(
      (line, index) =>
        `<text x="${CX}" y="${firstBaseline + index * lh}" font-size="${fontSize}" font-weight="700">${escapeXml(line)}</text>`,
    )
    .join("\n    ");

  const authorTop = firstBaseline + (lines.length - 1) * lh + 34;
  const authorSvg = authorLines.length
    ? `<path d="M${CX - 46} ${authorTop - 14}h28M${CX + 18} ${authorTop - 14}h28" stroke="${palette.accent}" stroke-width="1.2" opacity="0.65"/>
    <circle cx="${CX}" cy="${authorTop - 14}" r="3" fill="${palette.accent}" opacity="0.9"/>
    <g font-family="${rtl ? titleFont : "Tahoma, 'Segoe UI', sans-serif"}" font-size="14" font-weight="500" fill="${palette.soft}" opacity="0.92" text-anchor="middle">
      ${authorLines.map((line, index) => `<text x="${CX}" y="${authorTop + 10 + index * 22}">${escapeXml(line)}</text>`).join("")}
    </g>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600" role="img" aria-label="${escapeXml(rawTitle)}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="${palette.bg1}"/>
      <stop offset="1" stop-color="${palette.bg2}"/>
    </linearGradient>
    <radialGradient id="glow" cx="52%" cy="40%" r="58%">
      <stop offset="0" stop-color="${palette.accent}" stop-opacity="0.3"/>
      <stop offset="0.55" stop-color="${palette.accent}" stop-opacity="0.06"/>
      <stop offset="1" stop-color="${palette.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.3" stop-color="#000" stop-opacity="0"/>
      <stop offset="0.72" stop-color="#000" stop-opacity="0.3"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.55"/>
    </linearGradient>
    <linearGradient id="spine" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#000" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.08"/>
    </linearGradient>
    ${patternDef("pat", family, palette.accent)}
  </defs>

  <rect width="400" height="600" fill="url(#bg)"/>
  <rect x="14" y="0" width="386" height="600" fill="url(#pat)" opacity="0.9"/>
  <rect width="400" height="600" fill="url(#glow)"/>
  <rect width="400" height="600" fill="url(#scrim)"/>

  <!-- عطف کتاب -->
  <rect x="0" y="0" width="14" height="600" fill="url(#spine)"/>
  <rect x="14" y="0" width="3" height="600" fill="${palette.accent}" opacity="0.55"/>

  <!-- قاب و حاشیه -->
  <rect x="27" y="22" width="351" height="556" rx="10" fill="none" stroke="${palette.accent}" stroke-opacity="0.42" stroke-width="1.2"/>
  <rect x="35" y="30" width="335" height="540" rx="7" fill="none" stroke="${palette.accent}" stroke-opacity="0.18"/>

  <!-- سرصفحه -->
  <text x="${CX}" y="62" text-anchor="middle" font-family="Tahoma, 'Segoe UI', sans-serif" font-size="9.5" letter-spacing="2.4" fill="${palette.accent}" opacity="0.85">LIBRARY GENESIS</text>
  <text x="${CX}" y="80" text-anchor="middle" font-family="Tahoma, 'Segoe UI', sans-serif" font-size="9.5" fill="${palette.soft}" opacity="0.7">کتابخانهٔ فارسی</text>

  <!-- نقش بالای عنوان -->
  <g opacity="0.9">
    <path d="M${CX - 92} ${ornamentY}h74M${CX + 18} ${ornamentY}h74" stroke="${palette.accent}" stroke-width="1.2" opacity="0.6"/>
    <circle cx="${CX}" cy="${ornamentY}" r="3.4" fill="${palette.accent}"/>
    <circle cx="${CX - 98}" cy="${ornamentY}" r="1.8" fill="${palette.accent}" opacity="0.8"/>
    <circle cx="${CX + 98}" cy="${ornamentY}" r="1.8" fill="${palette.accent}" opacity="0.8"/>
  </g>

  <!-- عنوان -->
  <g font-family="${titleFont}" fill="${palette.ink}" text-anchor="middle" direction="${rtl ? "rtl" : "ltr"}">
    ${titleSvg}
  </g>

  ${authorSvg}

  <!-- برچسب پایین -->
  <g>
    <rect x="${CX - 52}" y="532" width="104" height="24" rx="12" fill="${palette.accent}" fill-opacity="0.12" stroke="${palette.accent}" stroke-opacity="0.55"/>
    <text x="${CX}" y="548" text-anchor="middle" font-family="Tahoma, 'Segoe UI', sans-serif" font-size="10" fill="${palette.accent}">جلد جایگزین</text>
    <text x="${CX}" y="573" text-anchor="middle" font-family="Tahoma, 'Segoe UI', sans-serif" font-size="8" letter-spacing="2" fill="${palette.soft}" opacity="0.5">LIBGEN.FA</text>
  </g>
</svg>`;
}
