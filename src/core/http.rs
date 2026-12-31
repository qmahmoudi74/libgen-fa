use serde_json::Value;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::format::clean;

/// ترتیب آینه‌ها بر اساس فهرست libgen.help: ابتدا آینهٔ اصلی (li) و سپس آینه‌های جایگزین.
pub const STATIC_MIRRORS: &[&str] = &[
    "https://libgen.li",
    "https://libgen.gl",
    "https://libgen.vg",
    "https://libgen.bz",
    "https://libgen.la",
    "https://libgen.is",
    "https://libgen.rs",
    "https://libgen.st",
];

/// همان API ای که https://libgen.help/ برای نمایش وضعیت آینه‌ها استفاده می‌کند.
const MIRROR_STATUS_URL: &str = "https://libgen.help/api/mirror-status";
const COOLDOWN: Duration = Duration::from_secs(180);
const HEDGE_DELAY_MS: u64 = 900;
/// همهٔ آینه‌های زنده (اصلی + جایگزین‌ها) امتحان می‌شوند؛ قبلاً سقف ۴ آینه باعث می‌شد
/// libgen.li (آینهٔ اصلی) به‌خاطر پاسخ‌زمان بیشتر هرگز امتحان نشود.
const HEDGE_MAX: usize = 6;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(12);
const TEXT_CACHE_LIMIT: usize = 240;

#[derive(Clone, Debug)]
pub struct MirrorInfo {
    pub base: String,
    pub host: String,
    pub status: String,
    pub response_time: Option<u64>,
    pub is_fallback: bool,
    pub checked_at: Option<String>,
    pub failures: u32,
    pub cooldown_until: Option<Instant>,
    pub source_ok: bool,
}

impl MirrorInfo {
    pub fn live(&self) -> bool {
        self.status == "live"
    }
    pub fn down(&self) -> bool {
        self.status == "down"
    }
}

#[derive(Clone, Debug)]
struct Snapshot {
    mirrors: Vec<MirrorInfo>,
    source_ok: bool,
    checked_at: Option<String>,
}

#[derive(Default)]
struct Failure {
    count: u32,
    until: Option<Instant>,
}

pub struct HttpCore {
    client: reqwest::blocking::Client,
    configured_base: String,
    snapshot: Mutex<Option<Snapshot>>,
    failures: Mutex<HashMap<String, Failure>>,
    text_cache: Mutex<HashMap<String, (String, Instant)>>,
    refreshing: Mutex<bool>,
}

fn host_of(base: &str) -> String {
    url::Url::parse(base)
        .ok()
        .and_then(|u| u.host_str().map(str::to_owned))
        .unwrap_or_else(|| base.to_string())
}

fn normalize_base(raw: &str) -> Option<String> {
    let raw = raw.trim();
    let full = if raw.starts_with("http") {
        raw.to_string()
    } else {
        format!("https://{raw}")
    };
    let parsed = url::Url::parse(&full).ok()?;
    let host = parsed.host_str()?;
    if !host.starts_with("libgen.") {
        return None;
    }
    Some(parsed.origin().ascii_serialization())
}

impl HttpCore {
    pub fn new() -> Arc<Self> {
        let configured_base = std::env::var("LIBGEN_BASE_URL")
            .ok()
            .map(|s| s.trim().trim_end_matches('/').to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "https://libgen.li".to_string());
        let client = reqwest::blocking::Client::builder()
            .user_agent("Mozilla/5.0 (compatible; libgen-fa/2.0; Rune)")
            .connect_timeout(Duration::from_secs(5))
            .timeout(REQUEST_TIMEOUT)
            .build()
            .unwrap_or_else(|_| reqwest::blocking::Client::new());
        Arc::new(Self {
            client,
            configured_base,
            snapshot: Mutex::new(None),
            failures: Mutex::new(HashMap::new()),
            text_cache: Mutex::new(HashMap::new()),
            refreshing: Mutex::new(false),
        })
    }

    pub fn base_url(&self) -> &str {
        &self.configured_base
    }

    pub fn client(&self) -> &reqwest::blocking::Client {
        &self.client
    }

    fn static_mirrors(&self) -> Vec<MirrorInfo> {
        let mut bases = vec![self.configured_base.clone()];
        for base in STATIC_MIRRORS {
            if !bases.iter().any(|b| b == base) {
                bases.push((*base).to_string());
            }
        }
        bases
            .into_iter()
            .map(|base| MirrorInfo {
                host: host_of(&base),
                base,
                status: "unknown".into(),
                response_time: None,
                is_fallback: false,
                checked_at: None,
                failures: 0,
                cooldown_until: None,
                source_ok: false,
            })
            .collect()
    }

    fn apply_failures(&self, mut mirror: MirrorInfo) -> MirrorInfo {
        if let Ok(failures) = self.failures.lock() {
            if let Some(f) = failures.get(&mirror.base) {
                mirror.failures = f.count;
                mirror.cooldown_until = f.until.filter(|until| *until > Instant::now());
            }
        }
        mirror
    }

    fn note_failure(&self, base: &str) {
        if let Ok(mut failures) = self.failures.lock() {
            let entry = failures.entry(base.to_string()).or_default();
            entry.count += 1;
            let multiplier = entry.count.min(5) as u32;
            entry.until = Some(Instant::now() + COOLDOWN * multiplier);
        }
    }

    fn note_success(&self, base: &str) {
        if let Ok(mut failures) = self.failures.lock() {
            failures.remove(base);
        }
    }

    fn load_help(&self) -> Result<(Vec<MirrorInfo>, Option<String>), String> {
        let response = self
            .client
            .get(MIRROR_STATUS_URL)
            .timeout(Duration::from_secs(5))
            .header("Accept", "application/json")
            .send()
            .map_err(|e| e.to_string())?;
        if !response.status().is_success() {
            return Err(format!("HTTP {}", response.status().as_u16()));
        }
        let value: Value = response.json().map_err(|e| e.to_string())?;
        let checked_at = value
            .get("checked_at")
            .and_then(Value::as_str)
            .map(str::to_owned);
        let mut mirrors = Vec::new();
        if let Some(results) = value.get("results").and_then(Value::as_array) {
            for item in results {
                let Some(raw) = item.get("mirror").and_then(Value::as_str) else {
                    continue;
                };
                let Some(base) = normalize_base(raw) else {
                    continue;
                };
                let status = item
                    .get("status")
                    .and_then(Value::as_str)
                    .unwrap_or("unknown")
                    .to_string();
                mirrors.push(MirrorInfo {
                    host: host_of(&base),
                    base,
                    status,
                    response_time: item.get("response_time").and_then(Value::as_u64),
                    is_fallback: item
                        .get("is_fallback")
                        .and_then(Value::as_bool)
                        .unwrap_or(false),
                    checked_at: checked_at.clone(),
                    failures: 0,
                    cooldown_until: None,
                    source_ok: true,
                });
            }
        }
        if mirrors.is_empty() {
            return Err("پاسخی از سرویس پایش دریافت نشد".into());
        }
        Ok((mirrors, checked_at))
    }

    fn snapshot(&self, allow_fetch: bool) -> Snapshot {
        // فهرست آینه‌ها در هر درخواست از libgen.help تازه گرفته می‌شود؛ کش طولانی نداریم.
        if allow_fetch {
            let should_fetch = self
                .refreshing
                .lock()
                .map(|mut flag| {
                    if *flag {
                        false
                    } else {
                        *flag = true;
                        true
                    }
                })
                .unwrap_or(true);
            if should_fetch {
                let result = self.load_help();
                if let Ok(mut guard) = self.snapshot.lock() {
                    let snapshot = match result {
                        Ok((mirrors, checked_at)) => Snapshot {
                            mirrors,
                            source_ok: true,
                            checked_at,
                        },
                        Err(_) => Snapshot {
                            mirrors: self.static_mirrors(),
                            source_ok: false,
                            checked_at: None,
                        },
                    };
                    *guard = Some(snapshot.clone());
                    if let Ok(mut flag) = self.refreshing.lock() {
                        *flag = false;
                    }
                    return snapshot;
                }
                if let Ok(mut flag) = self.refreshing.lock() {
                    *flag = false;
                }
            } else {
                // درخواست هم‌زمان دیگری در حال گرفتن فهرست تازه است؛ کمی صبر می‌کنیم تا همان نتیجه را ببینیم.
                for _ in 0..120 {
                    if self.refreshing.lock().map(|flag| !*flag).unwrap_or(true) {
                        break;
                    }
                    std::thread::sleep(Duration::from_millis(25));
                }
            }
        }
        match self.snapshot.lock().ok().and_then(|g| g.clone()) {
            Some(snapshot) => snapshot,
            None => Snapshot {
                mirrors: self.static_mirrors(),
                source_ok: false,
                checked_at: None,
            },
        }
    }

    pub fn mirror_diagnostics(&self, force: bool) -> (Vec<MirrorInfo>, bool, Option<String>) {
        if force {
            if let Ok(mut guard) = self.snapshot.lock() {
                *guard = None;
            }
        }
        let snapshot = self.snapshot(true);
        let mut mirrors: Vec<MirrorInfo> = snapshot
            .mirrors
            .iter()
            .cloned()
            .map(|m| self.apply_failures(m))
            .collect();
        // اطمینان از حضور آینه‌های ثابت در فهرست
        for static_mirror in self.static_mirrors() {
            if !mirrors.iter().any(|m| m.base == static_mirror.base) {
                mirrors.push(self.apply_failures(static_mirror));
            }
        }
        (mirrors, snapshot.source_ok, snapshot.checked_at)
    }

    fn ranked(&self, mirrors: &[MirrorInfo]) -> Vec<MirrorInfo> {
        let mut out = mirrors.to_vec();
        out.sort_by_key(|m| {
            let status_rank = match m.status.as_str() {
                "live" => 0,
                "unknown" => 1,
                _ => 2,
            };
            (
                status_rank,
                // آینهٔ اصلی (is_fallback=false) همیشه قبل از آینه‌های جایگزین می‌آید،
                // حتی اگر پاسخ‌زمان اعلام‌شده‌اش کمی بیشتر باشد.
                i32::from(m.is_fallback),
                i32::from(m.failures > 0),
                m.response_time.unwrap_or(9999),
            )
        });
        out
    }

    pub fn active_mirrors(&self) -> Vec<String> {
        let (mirrors, _ok, _checked) = self.mirror_diagnostics(false);
        let now = Instant::now();
        let live: Vec<String> = self
            .ranked(
                &mirrors
                    .iter()
                    .filter(|m| m.live() && m.cooldown_until.map_or(true, |t| t <= now))
                    .cloned()
                    .collect::<Vec<_>>(),
            )
            .into_iter()
            .map(|m| m.base)
            .collect();
        let mut list = if !live.is_empty() {
            live
        } else {
            let mut unique: Vec<String> = Vec::new();
            for m in self.ranked(&mirrors) {
                if !unique.contains(&m.base) {
                    unique.push(m.base);
                }
            }
            if !unique.contains(&self.configured_base) {
                unique.insert(0, self.configured_base.clone());
            }
            unique
        };
        if !list.iter().any(|b| b == &self.configured_base) {
            list.push(self.configured_base.clone());
        }
        list
    }

    pub fn mirror_candidates(&self) -> Vec<String> {
        let (mirrors, _ok, _checked) = self.mirror_diagnostics(false);
        let mut out = self.active_mirrors();
        for m in self.ranked(&mirrors) {
            if !out.contains(&m.base) {
                out.push(m.base);
            }
        }
        for m in self.static_mirrors() {
            if !out.contains(&m.base) {
                out.push(m.base);
            }
        }
        out
    }

    /// دریافت متن از آینه‌ها به‌صورت پلکانی (hedged): آینه‌های بعدی با تأخیر شروع می‌شوند
    /// و اولین پاسخ موفق برنده است.
    pub fn get_text(
        self: &Arc<Self>,
        relative: &str,
        ttl_secs: u64,
        max_mirrors: Option<usize>,
    ) -> Result<String, String> {
        self.get_text_inner(relative, ttl_secs, max_mirrors, true)
    }

    fn get_text_inner(
        self: &Arc<Self>,
        relative: &str,
        ttl_secs: u64,
        max_mirrors: Option<usize>,
        allow_fetch_mirrors: bool,
    ) -> Result<String, String> {
        if ttl_secs > 0 {
            if let Ok(cache) = self.text_cache.lock() {
                if let Some((text, at)) = cache.get(relative) {
                    if at.elapsed() < Duration::from_secs(ttl_secs) {
                        return Ok(text.clone());
                    }
                }
            }
        }
        let mut mirrors = if allow_fetch_mirrors {
            self.active_mirrors()
        } else {
            let snapshot = self.snapshot(false);
            snapshot.mirrors.iter().map(|m| m.base.clone()).collect()
        };
        if let Some(limit) = max_mirrors {
            mirrors.truncate(limit.max(1));
        }
        if mirrors.is_empty() {
            return Err("هیچ آینه‌ای در دسترس نیست".into());
        }

        let (tx, rx) = std::sync::mpsc::channel::<(usize, String, Result<String, (Option<u16>, String)>)>();
        let total = mirrors.len().min(HEDGE_MAX.max(1));
        let started = Instant::now();
        for (index, base) in mirrors.into_iter().take(total).enumerate() {
            let core = Arc::clone(self);
            let relative = relative.to_string();
            let tx = tx.clone();
            std::thread::spawn(move || {
                if index > 0 {
                    let delay = HEDGE_DELAY_MS * index as u64;
                    std::thread::sleep(Duration::from_millis(delay));
                }
                if started.elapsed() > Duration::from_millis(10_500) {
                    return;
                }
                let url = format!("{}{}", base, relative);
                let result = match core.client.get(&url).send() {
                    Ok(response) => {
                        let status = response.status();
                        if status == reqwest::StatusCode::NOT_FOUND {
                            Err((Some(404), "یافت نشد".to_string()))
                        } else if !status.is_success() {
                            Err((
                                Some(status.as_u16()),
                                format!("خطای سرور {}", status.as_u16()),
                            ))
                        } else {
                            response
                                .text()
                                .map_err(|e| (None, format!("خواندن پاسخ ناموفق: {e}")))
                        }
                    }
                    Err(error) => Err((None, format!("خطای شبکه: {error}"))),
                };
                let _ = tx.send((index, base, result));
            });
        }
        drop(tx);

        let deadline = Instant::now() + Duration::from_millis(11_500);
        let mut errors = Vec::new();
        let mut not_found = false;
        let mut finished = 0;
        while finished < total {
            let remaining = deadline.saturating_duration_since(Instant::now());
            if remaining.is_zero() {
                break;
            }
            match rx.recv_timeout(remaining) {
                Ok((_index, base, result)) => {
                    finished += 1;
                    match result {
                        Ok(text) => {
                            self.note_success(&base);
                            if ttl_secs > 0 {
                                if let Ok(mut cache) = self.text_cache.lock() {
                                    if cache.len() >= TEXT_CACHE_LIMIT {
                                        if let Some(oldest) = cache
                                            .iter()
                                            .min_by_key(|(_, (_, at))| *at)
                                            .map(|(key, _)| key.clone())
                                        {
                                            cache.remove(&oldest);
                                        }
                                    }
                                    cache.insert(
                                        relative.to_string(),
                                        (text.clone(), Instant::now()),
                                    );
                                }
                            }
                            return Ok(text);
                        }
                        Err((Some(404), message)) => {
                            not_found = true;
                            errors.push(format!("{}: {message}", host_of(&base)));
                        }
                        Err((_status, message)) => {
                            self.note_failure(&base);
                            errors.push(format!("{}: {message}", host_of(&base)));
                        }
                    }
                }
                Err(std::sync::mpsc::RecvTimeoutError::Timeout) => break,
                Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
            }
        }
        if not_found && errors.len() == 1 {
            Err(errors.remove(0))
        } else if errors.is_empty() {
            Err("پاسخی از آینه‌ها دریافت نشد".into())
        } else {
            Err(format!("هیچ آینه‌ای پاسخ نداد ({})", errors.join(" | ")))
        }
    }

    pub fn get_json(
        self: &Arc<Self>,
        relative: &str,
        ttl_secs: u64,
        max_mirrors: Option<usize>,
    ) -> Result<Value, String> {
        let text = self.get_text(relative, ttl_secs, max_mirrors)?;
        serde_json::from_str::<Value>(&text)
            .map_err(|e| format!("پاسخ JSON نامعتبر بود: {e}"))
    }

    pub fn probe(&self, refresh: bool) -> ProbeResult {
        let mirrors = {
            let (mirrors, _, _) = self.mirror_diagnostics(refresh);
            let live: Vec<String> = self
                .ranked(&mirrors)
                .into_iter()
                .map(|m| m.base)
                .filter(|b| !b.is_empty())
                .collect();
            live.into_iter().take(4).collect::<Vec<_>>()
        };
        let (tx, rx) = std::sync::mpsc::channel::<ProbeAttempt>();
        for base in mirrors {
            let client = self.client.clone();
            let tx = tx.clone();
            std::thread::spawn(move || {
                let started = Instant::now();
                let url = format!("{base}/json.php?object=e&ids=1&fields=title");
                let attempt = match client
                    .get(&url)
                    .timeout(Duration::from_millis(4500))
                    .send()
                {
                    Ok(res) if res.status().is_success() => match res.text() {
                        Ok(text) if text.trim_start().starts_with('{') => ProbeAttempt {
                            base: base.clone(),
                            host: host_of(&base),
                            ok: true,
                            latency_ms: Some(started.elapsed().as_millis() as u64),
                            error: None,
                        },
                        _ => ProbeAttempt {
                            base: base.clone(),
                            host: host_of(&base),
                            ok: false,
                            latency_ms: None,
                            error: Some("پاسخ نامعتبر".into()),
                        },
                    },
                    Ok(res) => ProbeAttempt {
                        base: base.clone(),
                        host: host_of(&base),
                        ok: false,
                        latency_ms: None,
                        error: Some(format!("HTTP {}", res.status().as_u16())),
                    },
                    Err(error) => ProbeAttempt {
                        base: base.clone(),
                        host: host_of(&base),
                        ok: false,
                        latency_ms: None,
                        error: Some(if error.is_timeout() {
                            "مهلت تمام شد".into()
                        } else {
                            "اتصال برقرار نشد".into()
                        }),
                    },
                };
                let _ = tx.send(attempt);
            });
        }
        let mut attempts = Vec::new();
        for _ in 0..4 {
            match rx.recv_timeout(Duration::from_millis(5200)) {
                Ok(attempt) => attempts.push(attempt),
                Err(_) => break,
            }
        }
        let winner = attempts
            .iter()
            .filter(|a| a.ok)
            .min_by_key(|a| a.latency_ms.unwrap_or(u64::MAX))
            .cloned();
        ProbeResult {
            reachable: winner.is_some(),
            attempts,
        }
    }
}

#[derive(Clone, Debug)]
pub struct ProbeAttempt {
    pub base: String,
    pub host: String,
    pub ok: bool,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Default)]
pub struct ProbeResult {
    pub reachable: bool,
    pub attempts: Vec<ProbeAttempt>,
}

pub fn encode_query(params: &[(&str, String)]) -> String {
    let mut serializer = url::form_urlencoded::Serializer::new(String::new());
    for (key, value) in params {
        if !value.is_empty() {
            serializer.append_pair(key, value);
        }
    }
    serializer.finish()
}

pub fn clean_text(raw: &str) -> String {
    clean(raw)
}
