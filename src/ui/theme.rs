use rune::Color;
use rune::tok::TextStyle;

pub const FONTS: &[&[u8]] = &[include_bytes!("../../assets/fonts/Dastkhat-Variable.ttf")];

/// واحد پایهٔ مقیاس (شبکهٔ ۴ پیکسلی). همهٔ اندازه‌ها از «ضریب × UNIT» ساخته می‌شوند.
pub const UNIT: f32 = 4.0;

/// توکن اندازه با ضریب: `sp(3.0)` یعنی ۳ × ۴ = ۱۲ پیکسل.
pub const fn sp(factor: f32) -> f32 {
    factor * UNIT
}

/// گوشه‌های تیز در کل برنامه؛ هیچ شعاع گردی استفاده نمی‌شود.
pub const R_PILL: f32 = 0.0;
pub const R_CARD: f32 = 0.0;
pub const R_INNER: f32 = 0.0;

// چیدمان اصلی
pub const SIDEBAR_W: f32 = sp(56.0);
/// عرض سایدبار جمع‌شده (حالت ریل آیکونی)؛ ۵۶ = ۱۴ × ۴.
pub const SIDEBAR_RAIL_W: f32 = sp(14.0);
pub const TITLEBAR_H: f32 = sp(9.5);
pub const TOPBAR_H: f32 = sp(10.0);
/// ستون اصلی صفحه حداکثر ۷۶۸ پیکسل؛ در پنجره‌های عریض وسط‌چین می‌شود.
pub const CONTENT_MAX: f32 = sp(192.0);
pub const CONTENT_PAD_X: f32 = sp(4.0);
pub const CONTENT_PAD_Y: f32 = sp(4.0);
pub const WINDOW_CONTROL_W: f32 = sp(10.5);
pub const TOAST_H: f32 = sp(8.0);

// فاصله‌ها (مضرب‌های UNIT)
pub const SPACE_0: f32 = 0.0;
pub const SPACE_1: f32 = sp(1.0);
pub const SPACE_2: f32 = sp(2.0);
pub const SPACE_3: f32 = sp(3.0);
pub const SPACE_4: f32 = sp(4.0);
pub const SPACE_5: f32 = sp(5.0);
pub const SPACE_6: f32 = sp(6.0);
pub const SPACE_8: f32 = sp(8.0);
pub const SPACE_10: f32 = sp(10.0);
pub const SPACE_12: f32 = sp(12.0);

// کنترل‌ها
pub const CTRL_XS: f32 = sp(6.0);
pub const CTRL_SM: f32 = sp(7.0);
pub const CTRL_MD: f32 = sp(8.0);
pub const CTRL_LG: f32 = sp(9.0);
pub const CTRL_XL: f32 = sp(10.0);

// آیکون‌ها
pub const ICON_2XS: f32 = sp(3.0);
pub const ICON_XS: f32 = sp(3.5);
pub const ICON_SM: f32 = sp(4.0);
pub const ICON_MD: f32 = sp(4.5);
pub const ICON_LG: f32 = sp(5.0);
pub const ICON_XL: f32 = sp(5.5);
pub const ICON_2XL: f32 = sp(6.0);

// شبکه و کاشی‌های محتوا
/// نسبت عرض به ارتفاع جلد کتاب (نزدیک به ۲:۳) تا جلدها بدون برش دیده شوند.
pub const COVER_ASPECT: f32 = 0.70;
/// کمینهٔ عرض ستون‌ها در نمای شبکه‌ای؛ ۱۹۲ = ۴۸ × ۴.
pub const GRID_MIN: f32 = sp(48.0);
pub const GRID_GAP: f32 = SPACE_4;
pub const ROW_COVER_W: f32 = sp(24.0);
pub const ROW_COVER_H: f32 = sp(34.0);
pub const DETAIL_COVER_W: f32 = sp(50.0);
pub const DETAIL_COVER_H: f32 = sp(71.5);
pub const HINT_W: f32 = sp(30.0);
pub const BADGE_H: f32 = sp(4.5);
pub const PROGRESS_H: f32 = sp(1.0);
pub const TEXTAREA_H: f32 = sp(33.0);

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
        let bg = hexc("#0a0b0e");
        Palette {
            dark: true,
            bg,
            sidebar: bg,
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
        let bg = hexc("#f3f4f7");
        Palette {
            dark: false,
            bg,
            sidebar: bg,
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
