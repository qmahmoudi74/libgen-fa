/// ابزارهای قالب‌بندی فارسی/لاتین (همهٔ اعداد نمایشی لاتین هستند).

pub fn clean(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn to_latin_digits(value: &str) -> String {
    value
        .chars()
        .map(|c| match c {
            '۰'..='۹' => char::from_u32(c as u32 - '۰' as u32 + '0' as u32).unwrap_or(c),
            '٠'..='٩' => char::from_u32(c as u32 - '٠' as u32 + '0' as u32).unwrap_or(c),
            _ => c,
        })
        .collect()
}

pub fn format_number(value: u64) -> String {
    let raw = value.to_string();
    let mut out = String::with_capacity(raw.len() + raw.len() / 3);
    for (i, c) in raw.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            out.push(',');
        }
        out.push(c);
    }
    out.chars().rev().collect()
}

pub fn format_bytes(value: u64) -> String {
    const UNITS: [&str; 4] = ["بایت", "کیلوبایت", "مگابایت", "گیگابایت"];
    let mut size = value as f64;
    let mut unit = 0;
    while size >= 1024.0 && unit < UNITS.len() - 1 {
        size /= 1024.0;
        unit += 1;
    }
    if unit == 0 {
        format!("{} {}", format_number(value), UNITS[unit])
    } else {
        let text = format!("{size:.1}");
        format!("{text} {}", UNITS[unit])
    }
}

/// حجم فایل را یکدست نمایش می‌دهد: مقدار خام بایتی (مثل خروجی json.php) به واحد
/// خوانا تبدیل می‌شود و متن‌های آمادهٔ لایبجن (مثل «3 Mb») فقط مرتب می‌شوند.
pub fn display_size(value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if trimmed.chars().all(|c| c.is_ascii_digit()) {
        if let Ok(bytes) = trimmed.parse::<u64>() {
            if bytes > 0 {
                return format_bytes(bytes);
            }
        }
    }
    let lower = trimmed.to_lowercase();
    let normalized = lower.replace("mb", "MB").replace("kb", "KB").replace("gb", "GB");
    normalized
}

pub fn format_duration(seconds: u64) -> String {
    if seconds < 60 {
        return format!("{} ثانیه", format_number(seconds));
    }
    let minutes = seconds / 60;
    if minutes < 60 {
        return format!("{} دقیقه", format_number(minutes));
    }
    format!(
        "{} ساعت و {} دقیقه",
        format_number(minutes / 60),
        format_number(minutes % 60)
    )
}

pub fn valid_year(raw: &str) -> String {
    for token in raw.split(|c: char| !c.is_ascii_digit()) {
        if token.len() == 4 {
            if let Ok(year) = token.parse::<u32>() {
                if (1500..=2100).contains(&year) {
                    return year.to_string();
                }
            }
        }
    }
    String::new()
}

pub fn language_name(code: &str) -> String {
    let key = code.trim().to_lowercase();
    let key = key.get(0..3).unwrap_or(&key);
    let name = match key {
        "eng" => "انگلیسی",
        "rus" => "روسی",
        "fas" | "per" => "فارسی",
        "ger" | "deu" => "آلمانی",
        "fre" | "fra" => "فرانسوی",
        "spa" => "اسپانیایی",
        "ita" => "ایتالیایی",
        "ara" => "عربی",
        "tur" => "ترکی",
        "chi" | "zho" => "چینی",
        "jpn" => "ژاپنی",
        "kor" => "کره‌ای",
        "ind" => "اندونزیایی",
        "por" => "پرتغالی",
        "dut" | "nld" => "هلندی",
        "pol" => "لهستانی",
        "ukr" => "اوکراینی",
        "heb" => "عبری",
        "hin" => "هندی",
        "swe" => "سوئدی",
        "lat" => "لاتین",
        "urd" => "اردو",
        "aze" => "آذری",
        _ => return clean(code),
    };
    name.to_string()
}

pub fn cover_bucket_from_id(libgen_id: &str) -> i64 {
    libgen_id
        .trim()
        .parse::<i64>()
        .ok()
        .filter(|id| *id > 0)
        .map(|id| (id / 1000) * 1000)
        .unwrap_or(0)
}

pub fn contains_persian(text: &str) -> bool {
    text.chars().any(|c| ('\u{0600}'..='\u{06FF}').contains(&c))
}
