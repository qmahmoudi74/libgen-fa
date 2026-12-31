use rune::Color;
use rune::tok::TextStyle;

pub const FONTS: &[&[u8]] = &[include_bytes!("../../assets/fonts/Dastkhat-Variable.ttf")];

pub const R_PILL: f32 = 999.0;
pub const R_CARD: f32 = 16.0;
pub const R_INNER: f32 = 11.0;

pub fn hexc(value: &str) -> Color {
    rune::hex(value).unwrap_or(Color::WHITE)
}

#[derive(Clone, Copy)]
pub struct Palette {
    pub bg: Color,
    pub sidebar: Color,
    pub surface: Color,
    pub surface2: Color,
    pub border: Color,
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
    pub shadow: Color,
}

pub fn palette(dark: bool) -> Palette {
    if dark {
        Palette {
            bg: hexc("#090c11"),
            sidebar: hexc("#0c1017"),
            surface: hexc("#111722"),
            surface2: hexc("#182131"),
            border: hexc("#243149"),
            text: hexc("#f0f5ff"),
            muted: hexc("#8f9db5"),
            brand: hexc("#4b8dfb"),
            brand_soft: hexc("#1b2d50"),
            violet: hexc("#a78bfa"),
            violet_soft: hexc("#2a2148"),
            emerald: hexc("#34d399"),
            emerald_soft: hexc("#11352b"),
            gold: hexc("#f6b83f"),
            gold_soft: hexc("#3a2e17"),
            rose: hexc("#fb7185"),
            rose_soft: hexc("#3a1b24"),
            on_brand: Color::WHITE,
            shadow: Color::BLACK.alpha(0.35),
        }
    } else {
        Palette {
            bg: hexc("#eef2f8"),
            sidebar: hexc("#ffffff"),
            surface: hexc("#ffffff"),
            surface2: hexc("#f1f5fb"),
            border: hexc("#d3ddec"),
            text: hexc("#13203a"),
            muted: hexc("#5d6d87"),
            brand: hexc("#2563eb"),
            brand_soft: hexc("#e1ebff"),
            violet: hexc("#6d4de0"),
            violet_soft: hexc("#ebe5ff"),
            emerald: hexc("#0f9f6e"),
            emerald_soft: hexc("#dcf7ee"),
            gold: hexc("#b7790a"),
            gold_soft: hexc("#fff2d6"),
            rose: hexc("#dc3d5a"),
            rose_soft: hexc("#ffe4e9"),
            on_brand: Color::WHITE,
            shadow: hexc("#13203a").alpha(0.12),
        }
    }
}

fn family_style(size: f32, weight: f32, line_factor: f32) -> TextStyle {
    TextStyle::new(size, weight)
        .family(rune::tok::Family::Named("Dastkhat"))
        .lh(size * line_factor)
}

pub fn sans(size: f32, weight: f32) -> TextStyle {
    family_style(size, weight, 1.7)
}

pub fn body(size: f32) -> TextStyle {
    family_style(size, 450.0, 1.75)
}

pub fn medium(size: f32) -> TextStyle {
    family_style(size, 600.0, 1.65)
}

pub fn bold(size: f32) -> TextStyle {
    family_style(size, 700.0, 1.6)
}

pub fn display(size: f32) -> TextStyle {
    family_style(size, 700.0, 1.55)
}

pub fn mono(size: f32) -> TextStyle {
    family_style(size, 500.0, 1.6)
}
