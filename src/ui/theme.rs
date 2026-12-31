use rune::tok::{Family, TextStyle};
use rune::Color;

pub const FONTS: &[&[u8]] = &[
    include_bytes!("../../assets/fonts/vazirmatn-arabic-wght-normal.woff2"),
    include_bytes!("../../assets/fonts/vazirmatn-latin-wght-normal.woff2"),
    include_bytes!("../../assets/fonts/vazirmatn-latin-ext-wght-normal.woff2"),
    include_bytes!("../../assets/fonts/Dastkhat-Variable.ttf"),
];

pub const R_PILL: f32 = 999.0;
pub const R_CARD: f32 = 14.0;
pub const R_INNER: f32 = 10.0;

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
    pub emerald: Color,
    pub gold: Color,
    pub rose: Color,
    pub on_brand: Color,
}

pub fn palette(dark: bool) -> Palette {
    if dark {
        Palette {
            bg: hexc("#0a0c0f"),
            sidebar: hexc("#0d1015"),
            surface: hexc("#121722"),
            surface2: hexc("#1a2233"),
            border: hexc("#253044"),
            text: hexc("#eef3fb"),
            muted: hexc("#8e9bb0"),
            brand: hexc("#4b8dfb"),
            brand_soft: hexc("#1d2f52"),
            violet: hexc("#9b87f5"),
            emerald: hexc("#34d399"),
            gold: hexc("#f5b942"),
            rose: hexc("#fb7185"),
            on_brand: Color::WHITE,
        }
    } else {
        Palette {
            bg: hexc("#f2f4f8"),
            sidebar: hexc("#ffffff"),
            surface: hexc("#ffffff"),
            surface2: hexc("#eef2f8"),
            border: hexc("#d7dfec"),
            text: hexc("#121722"),
            muted: hexc("#5c677d"),
            brand: hexc("#2563eb"),
            brand_soft: hexc("#e3ecff"),
            violet: hexc("#6d4de0"),
            emerald: hexc("#0f9f6e"),
            gold: hexc("#c2820a"),
            rose: hexc("#dc3d5a"),
            on_brand: Color::WHITE,
        }
    }
}

pub fn sans(size: f32, weight: f32) -> TextStyle {
    TextStyle::new(size, weight).lh(size * 1.55)
}

pub fn body(size: f32) -> TextStyle {
    sans(size, 400.0)
}

pub fn medium(size: f32) -> TextStyle {
    sans(size, 600.0)
}

pub fn bold(size: f32) -> TextStyle {
    sans(size, 700.0)
}

pub fn display(size: f32) -> TextStyle {
    TextStyle::new(size, 700.0)
        .family(Family::Named("Dastkhat"))
        .lh(size * 1.45)
}

pub fn mono(size: f32) -> TextStyle {
    TextStyle::new(size, 500.0).family(Family::Mono).lh(size * 1.5)
}
