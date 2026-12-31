use regex::Regex;
use std::sync::mpsc;
use std::sync::Arc;
use std::time::{Duration, Instant};

use super::http::HttpCore;

const MIN_COVER_BYTES: usize = 1000;
const MIRROR_LIMIT: usize = 10;

pub fn sniff_image(bytes: &[u8]) -> bool {
    if bytes.len() < MIN_COVER_BYTES {
        return false;
    }
    if bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff {
        return true;
    }
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        return true;
    }
    if bytes.starts_with(b"GIF") {
        return true;
    }
    if bytes.starts_with(b"RIFF") && bytes.len() > 12 && &bytes[8..12] == b"WEBP" {
        return true;
    }
    // AVIF / HEIF
    if bytes.len() > 12 && &bytes[4..8] == b"ftyp" {
        let brand = &bytes[8..12];
        if brand == b"avif" || brand == b"avis" || brand == b"heic" || brand == b"mif1" {
            return true;
        }
    }
    false
}

fn resolve_bucket(core: &Arc<HttpCore>, md5: &str) -> i64 {
    let Ok(html) = core.get_text(&format!("/ads.php?md5={md5}"), 3600, None) else {
        return 0;
    };
    Regex::new(r"/covers/(\d+)/")
        .ok()
        .and_then(|re| re.captures(&html))
        .and_then(|c| c.get(1))
        .and_then(|m| m.as_str().parse::<i64>().ok())
        .unwrap_or(0)
}

fn fetch_libgen(core: &Arc<HttpCore>, md5: &str, bucket: i64) -> Option<Vec<u8>> {
    if md5.len() != 32 || bucket <= 0 {
        return None;
    }
    let mirrors: Vec<String> = core
        .mirror_candidates()
        .into_iter()
        .take(MIRROR_LIMIT)
        .collect();
    if mirrors.is_empty() {
        return None;
    }
    let (tx, rx) = mpsc::channel::<Vec<u8>>();
    let started = Instant::now();
    for (index, mirror) in mirrors.into_iter().enumerate() {
        let tx = tx.clone();
        let client = core.client().clone();
        let md5 = md5.to_string();
        std::thread::spawn(move || {
            if index > 0 {
                std::thread::sleep(Duration::from_millis(130 * index as u64));
            }
            if started.elapsed() > Duration::from_millis(4500) {
                return;
            }
            let url = format!("{mirror}/covers/{bucket}/{md5}.jpg");
            let response = client
                .get(&url)
                .header("Referer", format!("{mirror}/"))
                .header("Accept", "image/avif,image/webp,image/*,*/*")
                .timeout(Duration::from_millis(4200))
                .send();
            if let Ok(response) = response {
                if response.status().is_success() {
                    if let Ok(bytes) = response.bytes() {
                        if sniff_image(&bytes) {
                            let _ = tx.send(bytes.to_vec());
                        }
                    }
                }
            }
        });
    }
    drop(tx);
    rx.recv_timeout(Duration::from_millis(4800)).ok()
}

fn fetch_bytes(core: &Arc<HttpCore>, url: &str) -> Option<Vec<u8>> {
    let response = core
        .client()
        .get(url)
        .header("Accept", "image/avif,image/webp,image/*,*/*")
        .timeout(Duration::from_millis(3800))
        .send()
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let bytes = response.bytes().ok()?;
    if sniff_image(&bytes) {
        Some(bytes.to_vec())
    } else {
        None
    }
}

fn open_library_isbn(core: &Arc<HttpCore>, isbn: &str) -> Option<Vec<u8>> {
    let digits: String = isbn
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == 'X' || *c == 'x')
        .collect();
    for part in digits.split(|c: char| !c.is_ascii_digit() && c != 'X' && c != 'x') {
        if part.len() == 10 || part.len() == 13 {
            let url = format!("https://covers.openlibrary.org/b/isbn/{part}-M.jpg?default=false");
            if let Some(bytes) = fetch_bytes(core, &url) {
                return Some(bytes);
            }
        }
    }
    None
}

fn open_library_title(core: &Arc<HttpCore>, title: &str) -> Option<Vec<u8>> {
    if title.chars().count() < 4 {
        return None;
    }
    let query = url::form_urlencoded::Serializer::new(String::new())
        .append_pair("q", title)
        .append_pair("limit", "1")
        .append_pair("fields", "title,cover_i")
        .finish();
    let url = format!("https://openlibrary.org/search.json?{query}");
    let response = core
        .client()
        .get(&url)
        .timeout(Duration::from_millis(3800))
        .send()
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let value: serde_json::Value = response.json().ok()?;
    let cover_id = value
        .get("docs")
        .and_then(|d| d.as_array())
        .and_then(|docs| docs.first())
        .and_then(|doc| doc.get("cover_i"))
        .and_then(|v| v.as_u64())?;
    let cover_url = format!("https://covers.openlibrary.org/b/id/{cover_id}-M.jpg?default=false");
    fetch_bytes(core, &cover_url)
}

/// تلاش برای دریافت جلد: اول همهٔ آینه‌های لایبجن، سپس Open Library (ISBN و عنوان).
pub fn fetch_cover(
    core: &Arc<HttpCore>,
    md5: &str,
    bucket: i64,
    title: &str,
    isbn: &str,
) -> Option<Vec<u8>> {
    let md5 = md5.trim().to_lowercase();
    if md5.len() != 32 || !md5.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let resolved_bucket = if bucket > 0 {
        bucket
    } else {
        resolve_bucket(core, &md5)
    };
    if let Some(bytes) = fetch_libgen(core, &md5, resolved_bucket) {
        return Some(bytes);
    }
    if let Some(bytes) = open_library_isbn(core, isbn) {
        return Some(bytes);
    }
    open_library_title(core, title)
}
