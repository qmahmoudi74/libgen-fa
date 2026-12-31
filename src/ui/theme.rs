use rune::Color;
use rune::tok::TextStyle;

pub const FONTS: &[&[u8]] = &[include_bytes!("../../assets/fonts/Dastkhat-Variable.ttf")];

/// گوشه‌های تیز در کل برنامه؛ هیچ شعاع گردی استفاده نمی‌شود.
pub const R_PILL: f32 = 0.0;
pub const R_CARD: f32 = 0.0;
pub const R_INNER: f32 = 0.0;

// توکن‌های چیدمان و فاصله
pub const SIDEBAR_W: f32 = 228.0;
pub const TITLEBAR_H: f32 = 38.0;
pub const TOPBAR_H: f32 = 40.0;
pub const CONTENT_MAX: f32 = 1240.0;

pub const SPACE_1: f32 = 4.0;
pub const SPACE_2: f32 = 8.0;
pub const SPACE_3: f32 = 12.0;
pub const SPACE_4: f32 = 16.0;
pub const SPACE_5: f32 = 20.0;
pub const SPACE_6: f32 = 24.0;
pub const SPACE_8: f32 = 32.0;

pub const CTRL_SM: f32 = 28.0;
pub const CTRL_MD: f32 = 32.0;
pub const CTRL_LG: f32 = 38.0;

/// نسبت عرض به ارتفاع جلد کتاب (نزدیک به ۲:۳) تا جلدها بدون برش دیده شوند.
pub const COVER_ASPECT: f32 = 0.70;
/// کمینهٔ عرض ستون‌ها در نمای شبکه‌ای؛ با جلدهای عمودی و بزرگ‌تر.
pub const GRID_MIN: f32 = 186.0;

pub fn hexc(value: &str) -> Color {
    rune::hex(value).unwrap_or(Color::WHITE)
}

#[derive(Clone, Copy)]
pub struct Palette {
    pub dark: bool,
    pub bg: Color,
    pub sidebar: Color,
    pub surface: Color,
    pub surface2: Color,
    /// خط مویی ساختاری: مشتق از رنگ متن با آلفای کم (۸٪ روشن، ۱۲٪ تیره).
    pub border: Color,
    /// مرز کنترل‌های تعاملی (ورودی/دکمه) با کنتراست کافی طبق WCAG 1.4.11.
    pub control: Color,
    pub text: Color,
    pub muted: Color,
    pub brand: Color,
    pub brand_soft: Color,
    pub violet: Color,
    pub violet_soft: Color,
    pub emerald: Color,
    pub emerald_soft: Color,
    pub gold: Color,
    pub gold_soft: Color,
    pub rose: Color,
    pub rose_soft: Color,
    pub on_brand: Color,
}

pub fn palette(dark: bool) -> Palette {
    if dark {
        let text = hexc("#f0f2f5");
        Palette {
            dark: true,
            bg: hexc("#0a0b0e"),
            sidebar: hexc("#0d0f13"),
            surface: hexc("#121419"),
            surface2: hexc("#191c22"),
            border: text.alpha(0.12),
            control: text.alpha(0.45),
            text,
            muted: hexc("#8b929e"),
            brand: hexc("#5b93ff"),
            brand_soft: hexc("#17253f"),
            violet: hexc("#a78bfa"),
            violet_soft: hexc("#241f3d"),
            emerald: hexc("#3ddc97"),
            emerald_soft: hexc("#103226"),
            gold: hexc("#f0b13e"),
            gold_soft: hexc("#332912"),
            rose: hexc("#f87171"),
            rose_soft: hexc("#371a1c"),
            on_brand: Color::WHITE,
        }
    } else {
        let text = hexc("#12151c");
        Palette {
            dark: false,
            bg: hexc("#f3f4f7"),
            sidebar: hexc("#ffffff"),
            surface: hexc("#ffffff"),
            surface2: hexc("#f1f3f6"),
            border: text.alpha(0.08),
            control: text.alpha(0.50),
            text,
            muted: hexc("#667085"),
            brand: hexc("#2563eb"),
            brand_soft: hexc("#e8efff"),
            violet: hexc("#6d4de0"),
            violet_soft: hexc("#eee9ff"),
            emerald: hexc("#0f9f6e"),
            emerald_soft: hexc("#e0f6ee"),
            gold: hexc("#b7790a"),
            gold_soft: hexc("#fff1d6"),
            rose: hexc("#dc3d5a"),
            rose_soft: hexc("#ffe5ea"),
            on_brand: Color::WHITE,
        }
    }
}

/// حالت «افزایش کنتراست» سیستم‌عامل (macOS Increase Contrast و مشابه آن): خطوط مویی پررنگ‌تر.
pub fn palette_increased_contrast(dark: bool) -> Palette {
    let mut p = palette(dark);
    p.border = p.text.alpha(0.32);
    p.control = p.text.alpha(0.72);
    p
}

/// حالت «کنتراست بالا / forced-colors» سیستم‌عامل: رنگ‌های سیستم جای پالت برنامه را می‌گیرند.
pub fn palette_system_contrast(dark: bool, sc: &rune::SystemContrast) -> Palette {
    let mut p = palette(dark);
    p.bg = sc.window;
    p.sidebar = sc.window;
    p.surface = sc.window;
    p.surface2 = sc.button;
    p.border = sc.text;
    p.control = sc.text;
    p.text = sc.text;
    p.muted = sc.disabled;
    p.brand = sc.highlight;
    p.brand_soft = sc.button;
    p.on_brand = sc.highlight_text;
    p.violet = sc.text;
    p.violet_soft = sc.button;
    p.emerald = sc.text;
    p.emerald_soft = sc.button;
    p.gold = sc.text;
    p.gold_soft = sc.button;
    p.rose = sc.text;
    p.rose_soft = sc.button;
    p
}

fn family_style(size: f32, weight: f32, line_factor: f32) -> TextStyle {
    TextStyle::new(size, weight)
        .family(rune::tok::Family::Named("Dastkhat"))
        .lh(size * line_factor)
}

pub fn sans(size: f32, weight: f32) -> TextStyle {
    family_style(size, weight, 1.62)
}

pub fn body(size: f32) -> TextStyle {
    family_style(size, 450.0, 1.62)
}

pub fn medium(size: f32) -> TextStyle {
    family_style(size, 600.0, 1.55)
}

pub fn bold(size: f32) -> TextStyle {
    family_style(size, 700.0, 1.5)
}

pub fn display(size: f32) -> TextStyle {
    family_style(size, 700.0, 1.42)
}

pub fn mono(size: f32) -> TextStyle {
    family_style(size, 500.0, 1.5)
}

pub fn eyebrow(size: f32) -> TextStyle {
    family_style(size, 600.0, 1.4)
}
