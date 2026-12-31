//! تشخیص زبان مبدأ توضیحات کتاب برای انتخاب مسیر ترجمه.
//!
//! انگلیسی مستقیماً با IRIS (en→fa) ترجمه می‌شود؛ برای زبان‌های دیگر یک مدل
//! محوری QuickMT (X→en) فقط در صورت نیاز دانلود و سپس متن با IRIS به فارسی
//! برگردانده می‌شود. زبان‌هایی که مدل محوری ندارند صریحاً نام‌گذاری می‌شوند.

use super::pivots::{PivotSpec, pivot};

#[derive(Clone, Copy, Debug)]
pub enum SourcePlan {
    Persian,
    English,
    Pivot(&'static PivotSpec),
    Unsupported(&'static str),
}

impl SourcePlan {
    pub fn pivot_spec(&self) -> Option<&'static PivotSpec> {
        match self {
            SourcePlan::Pivot(spec) => Some(spec),
            _ => None,
        }
    }
}

/// نام‌های فارسی زبان‌هایی که خروجی `format::language_name` هستند.
fn code_for_language(language: &str) -> Option<&'static str> {
    let value = language.trim().to_lowercase();
    if value.is_empty() {
        return None;
    }
    let code = match value.as_str() {
        "انگلیسی" | "english" | "eng" | "en" => "en",
        "فارسی" | "persian" | "farsi" | "fas" | "per" | "pes" | "fa" => "fa",
        "عربی" | "arabic" | "ara" | "ar" | "arb" => "ar",
        "آلمانی" | "german" | "ger" | "deu" | "de" | "deutsch" => "de",
        "فرانسوی" | "french" | "fre" | "fra" | "fr" | "français" | "francais" => "fr",
        "اسپانیایی" | "spanish" | "spa" | "es" | "español" | "espanol" => "es",
        "ایتالیایی" | "italian" | "ita" | "it" | "italiano" => "it",
        "روسی" | "russian" | "rus" | "ru" => "ru",
        "ترکی" | "turkish" | "tur" | "tr" => "tr",
        "چینی" | "chinese" | "chi" | "zho" | "zh" | "cmn" => "zh",
        "ژاپنی" | "japanese" | "jpn" | "ja" => "ja",
        "کره‌ای" | "کره ای" | "korean" | "kor" | "ko" => "ko",
        "اندونزیایی" | "indonesian" | "ind" | "id" => "id",
        "پرتغالی" | "portuguese" | "por" | "pt" => "pt",
        "هلندی" | "dutch" | "dut" | "nld" | "nl" => "nl",
        "لهستانی" | "polish" | "pol" | "pl" => "pl",
        "اوکراینی" | "ukrainian" | "ukr" | "uk" => "uk",
        "عبری" | "hebrew" | "heb" | "he" | "iw" => "he",
        "هندی" | "hindi" | "hin" | "hi" => "hi",
        "سوئدی" | "swedish" | "swe" | "sv" => "sv",
        "لاتین" | "latin" | "lat" | "la" => "la",
        "اردو" | "urdu" | "urd" | "ur" => "ur",
        "آذری" | "آذربایجانی" | "azerbaijani" | "aze" | "az" => "az",
        "بنگالی" | "bengali" | "ben" | "bn" => "bn",
        "چکی" | "چک" | "czech" | "ces" | "cze" | "cs" => "cs",
        "دانمارکی" | "danish" | "dan" | "da" => "da",
        "یونانی" | "greek" | "ell" | "gre" | "el" => "el",
        "مجاری" | "مجارستانی" | "hungarian" | "hun" | "hu" => "hu",
        "ایسلندی" | "icelandic" | "isl" | "ice" | "is" => "is",
        "لتونیایی" | "لاتویایی" | "latvian" | "lav" | "lv" => "lv",
        "رومانیایی" | "romanian" | "ron" | "rum" | "ro" => "ro",
        "تایلندی" | "thai" | "tha" | "th" => "th",
        "ویتنامی" | "vietnamese" | "vie" | "vi" => "vi",
        _ => return None,
    };
    Some(code)
}

fn unsupported_name(code: &str) -> &'static str {
    match code {
        "nl" => "هلندی",
        "la" => "لاتین",
        "az" => "آذری",
        _ => "این زبان",
    }
}

pub fn is_persian_language(language: &str) -> bool {
    code_for_language(language) == Some("fa")
}

/// تشخیص متن فارسی بر اساس نشانه‌های خط فارسی؛ برای جلوگیری از اشتباه با عربی،
/// اگر زبان متادیتا مشخص باشد به آن تکیه می‌شود.
pub fn looks_persian(text: &str, language: &str) -> bool {
    if is_persian_language(language) {
        return true;
    }
    if let Some(code) = code_for_language(language) {
        if code != "fa" {
            return false;
        }
    }
    let sample: String = text.chars().take(1500).collect();
    let mut arabic = 0usize;
    let mut other = 0usize;
    let mut persian_chars = 0usize;
    let mut arabic_forms = 0usize;
    for ch in sample.chars() {
        match ch {
            '\u{0600}'..='\u{06FF}' => {
                arabic += 1;
                if matches!(ch, 'پ' | 'چ' | 'ژ' | 'گ' | 'ک' | 'ی') {
                    persian_chars += 1;
                }
                if matches!(ch, 'ي' | 'ك' | 'ة' | 'ى') {
                    arabic_forms += 1;
                }
            }
            'A'..='Z'
            | 'a'..='z'
            | '\u{0400}'..='\u{04FF}'
            | '\u{4E00}'..='\u{9FFF}'
            | '\u{3040}'..='\u{30FF}'
            | '\u{AC00}'..='\u{D7AF}' => other += 1,
            _ => {}
        }
    }
    if arabic < 6 || arabic < other * 3 / 2 {
        return false;
    }
    persian_chars > 0 && persian_chars >= arabic_forms
}

fn script_language(text: &str) -> &'static str {
    let sample: String = text.chars().take(2000).collect();
    let mut latin = 0usize;
    let mut cyrillic = 0usize;
    let mut arabic = 0usize;
    let mut han = 0usize;
    let mut kana = 0usize;
    let mut hangul = 0usize;
    let mut hebrew = 0usize;
    let mut devanagari = 0usize;
    let mut greek = 0usize;
    let mut thai = 0usize;
    let mut bengali = 0usize;
    for ch in sample.chars() {
        match ch {
            'A'..='Z' | 'a'..='z' | '\u{00C0}'..='\u{024F}' => latin += 1,
            '\u{0400}'..='\u{04FF}' => cyrillic += 1,
            '\u{0600}'..='\u{06FF}' => arabic += 1,
            '\u{4E00}'..='\u{9FFF}' | '\u{3400}'..='\u{4DBF}' => han += 1,
            '\u{3040}'..='\u{30FF}' => kana += 1,
            '\u{AC00}'..='\u{D7AF}' | '\u{1100}'..='\u{11FF}' => hangul += 1,
            '\u{0590}'..='\u{05FF}' => hebrew += 1,
            '\u{0900}'..='\u{097F}' => devanagari += 1,
            '\u{0370}'..='\u{03FF}' => greek += 1,
            '\u{0E00}'..='\u{0E7F}' => thai += 1,
            '\u{0980}'..='\u{09FF}' => bengali += 1,
            _ => {}
        }
    }
    let counts = [
        ("en", latin),
        ("ru", cyrillic),
        ("ar", arabic),
        ("zh", han),
        ("ja", kana),
        ("ko", hangul),
        ("he", hebrew),
        ("hi", devanagari),
        ("el", greek),
        ("th", thai),
        ("bn", bengali),
    ];
    let (mut best, mut best_count) = ("en", 0usize);
    for (code, count) in counts {
        if count > best_count {
            best = code;
            best_count = count;
        }
    }
    // Japanese mixes kanji with kana; if even a little kana is present alongside
    // Han characters, treat it as Japanese.
    if kana > 0 && kana * 5 >= han {
        best = "ja";
    }
    best
}

/// انتخاب مسیر ترجمه بر اساس زبان کتاب و در صورت نبود آن، خط متن.
pub fn resolve_source(text: &str, language: &str) -> SourcePlan {
    if looks_persian(text, language) {
        return SourcePlan::Persian;
    }
    let code = code_for_language(language).unwrap_or_else(|| script_language(text));
    if code == "fa" {
        return SourcePlan::Persian;
    }
    if code == "en" {
        return SourcePlan::English;
    }
    if let Some(spec) = pivot(code) {
        return SourcePlan::Pivot(spec);
    }
    SourcePlan::Unsupported(unsupported_name(code))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_english_and_french() {
        assert!(matches!(
            resolve_source("A practical introduction to Python.", "انگلیسی"),
            SourcePlan::English
        ));
        assert!(matches!(
            resolve_source("Une introduction pratique à Python.", "فرانسوی"),
            SourcePlan::Pivot(_)
        ));
        assert!(matches!(
            resolve_source("این یک توضیح فارسی است.", "فارسی"),
            SourcePlan::Persian
        ));
        assert!(matches!(
            resolve_source("Een boek over programmeren.", "هلندی"),
            SourcePlan::Unsupported("هلندی")
        ));
    }

    #[test]
    fn script_fallback_handles_cyrillic_and_arabic() {
        assert!(matches!(
            resolve_source("Практическое руководство по Python.", ""),
            SourcePlan::Pivot(_)
        ));
        assert!(matches!(
            resolve_source("كتاب عربي عن البرمجة", ""),
            SourcePlan::Pivot(_)
        ));
        assert!(matches!(
            resolve_source("این توضیح فارسی بدون متادیتا است.", ""),
            SourcePlan::Persian
        ));
    }
}
