use std::fs;
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use crate::core::storage::app_data_dir;

const LATEST_URL: &str =
    "https://github.com/qmahmoudi74/libgen-fa/releases/latest/download/latest.json";
const RELEASES_PAGE: &str = "https://github.com/qmahmoudi74/libgen-fa/releases/latest";

pub fn platform_key() -> &'static str {
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        "windows-x86_64"
    }
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    {
        "linux-x86_64"
    }
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        "darwin-aarch64"
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        "darwin-x86_64"
    }
    #[cfg(not(any(
        all(target_os = "windows", target_arch = "x86_64"),
        all(target_os = "linux", target_arch = "x86_64"),
        all(target_os = "macos", target_arch = "aarch64"),
        all(target_os = "macos", target_arch = "x86_64")
    )))]
    {
        "unknown"
    }
}

#[derive(Clone, Debug, Default)]
pub struct UpdateInfo {
    pub version: String,
    pub notes: String,
    pub url: String,
    pub page_url: String,
}

#[derive(Clone, Debug, Default)]
pub struct UpdateStatus {
    pub state: String, // idle | checking | available | downloading | installing | error | latest
    pub info: Option<UpdateInfo>,
    pub downloaded: u64,
    pub total: u64,
    pub error: Option<String>,
    pub current_version: String,
}

#[derive(Default)]
struct Runtime {
    state: String,
    info: Option<UpdateInfo>,
    downloaded: u64,
    total: u64,
    error: Option<String>,
    checking: bool,
    downloading: bool,
}

#[derive(Clone)]
pub struct UpdateManager {
    runtime: Arc<Mutex<Runtime>>,
    client: reqwest::blocking::Client,
}

impl UpdateManager {
    pub fn new() -> Self {
        let client = reqwest::blocking::Client::builder()
            .user_agent(format!("libgen-fa/{}", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(8))
            .timeout(Duration::from_secs(20))
            .build()
            .unwrap_or_else(|_| reqwest::blocking::Client::new());
        let manager = Self {
            runtime: Arc::new(Mutex::new(Runtime {
                state: "idle".into(),
                ..Default::default()
            })),
            client,
        };
        manager.check_async();
        manager
    }

    pub fn status(&self) -> UpdateStatus {
        let runtime = self.runtime.lock().ok();
        match runtime {
            Some(rt) => UpdateStatus {
                state: rt.state.clone(),
                info: rt.info.clone(),
                downloaded: rt.downloaded,
                total: rt.total,
                error: rt.error.clone(),
                current_version: env!("CARGO_PKG_VERSION").to_string(),
            },
            None => UpdateStatus::default(),
        }
    }

    pub fn releases_page() -> &'static str {
        RELEASES_PAGE
    }

    pub fn check_async(&self) {
        {
            let Ok(mut rt) = self.runtime.lock() else {
                return;
            };
            if rt.checking || rt.downloading {
                return;
            }
            rt.checking = true;
            if rt.state.is_empty() || rt.state == "idle" || rt.state == "error" {
                rt.state = "checking".into();
            }
            rt.error = None;
        }
        let client = self.client.clone();
        let runtime = Arc::clone(&self.runtime);
        std::thread::spawn(move || {
            let result = check_latest(&client);
            if let Ok(mut rt) = runtime.lock() {
                rt.checking = false;
                match result {
                    Ok(Some(info)) => {
                        rt.info = Some(info);
                        rt.state = "available".into();
                        rt.error = None;
                    }
                    Ok(None) => {
                        rt.info = None;
                        if rt.state != "downloading" && rt.state != "installing" {
                            rt.state = "latest".into();
                        }
                    }
                    Err(error) => {
                        rt.error = Some(error);
                        if rt.info.is_none() && rt.state == "checking" {
                            rt.state = "idle".into();
                        }
                    }
                }
            }
        });
    }

    pub fn download_and_install(&self) {
        let info = {
            let Ok(mut rt) = self.runtime.lock() else {
                return;
            };
            if rt.downloading {
                return;
            }
            let Some(info) = rt.info.clone() else {
                return;
            };
            rt.downloading = true;
            rt.downloaded = 0;
            rt.total = 0;
            rt.error = None;
            rt.state = "downloading".into();
            info
        };
        let client = self.client.clone();
        let runtime = Arc::clone(&self.runtime);
        std::thread::spawn(move || {
            #[cfg(windows)]
            {
                let result = download_windows_installer(&client, &runtime, &info);
                match result {
                    Ok(installer) => {
                        if let Ok(mut rt) = runtime.lock() {
                            rt.state = "installing".into();
                            rt.downloading = false;
                        }
                        match std::process::Command::new(&installer)
                            .arg("--quiet")
                            .spawn()
                        {
                            Ok(_) => {
                                // نصب‌کننده نسخهٔ جدید را نصب و اجرا می‌کند.
                                std::thread::sleep(Duration::from_millis(500));
                                std::process::exit(0);
                            }
                            Err(error) => {
                                if let Ok(mut rt) = runtime.lock() {
                                    rt.state = "error".into();
                                    rt.error = Some(format!("اجرای نصب‌کننده ناموفق بود: {error}"));
                                }
                            }
                        }
                    }
                    Err(error) => {
                        if let Ok(mut rt) = runtime.lock() {
                            rt.state = "error".into();
                            rt.downloading = false;
                            rt.error = Some(error);
                        }
                    }
                }
            }
            #[cfg(not(windows))]
            {
                let _ = (&client, &runtime, &info);
                if let Ok(mut rt) = runtime.lock() {
                    rt.downloading = false;
                    rt.state = "available".into();
                    rt.error = Some(
                        "برای این سیستم‌عامل، بستهٔ جدید را از صفحهٔ انتشار دریافت کن."
                            .into(),
                    );
                }
            }
        });
    }
}

fn parse_version(raw: &str) -> Option<Vec<u64>> {
    let cleaned = raw.trim().trim_start_matches(['v', 'V']);
    let core = cleaned.split(['-', '+']).next().unwrap_or(cleaned);
    let parts: Option<Vec<u64>> = core.split('.').map(|p| p.parse::<u64>().ok()).collect();
    let parts = parts?;
    if parts.is_empty() || parts.len() > 4 {
        return None;
    }
    Some(parts)
}

fn is_newer(remote: &str, local: &str) -> bool {
    let Some(remote) = parse_version(remote) else {
        return false;
    };
    let Some(local) = parse_version(local) else {
        return false;
    };
    let len = remote.len().max(local.len());
    for index in 0..len {
        let r = remote.get(index).copied().unwrap_or(0);
        let l = local.get(index).copied().unwrap_or(0);
        if r != l {
            return r > l;
        }
    }
    false
}

fn check_latest(client: &reqwest::blocking::Client) -> Result<Option<UpdateInfo>, String> {
    let response = client
        .get(LATEST_URL)
        .header("Accept", "application/json")
        .header("Cache-Control", "no-cache")
        .send()
        .map_err(|e| format!("بررسی به‌روزرسانی ناموفق بود: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status().as_u16()));
    }
    let value: serde_json::Value = response
        .json()
        .map_err(|e| format!("پاسخ به‌روزرسانی نامعتبر بود: {e}"))?;
    let version = value
        .get("version")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("")
        .to_string();
    if version.is_empty() || !is_newer(&version, env!("CARGO_PKG_VERSION")) {
        return Ok(None);
    }
    let platform = platform_key();
    let platform_entry = value
        .get("platforms")
        .and_then(|p| p.get(platform))
        .or_else(|| value.get("platforms").and_then(|p| p.get("windows-x86_64")));
    let url = platform_entry
        .and_then(|p| p.get("url"))
        .and_then(serde_json::Value::as_str)
        .unwrap_or("")
        .to_string();
    if url.is_empty() {
        return Ok(None);
    }
    let notes = value
        .get("notes")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("")
        .to_string();
    Ok(Some(UpdateInfo {
        version,
        notes,
        url,
        page_url: RELEASES_PAGE.to_string(),
    }))
}

#[cfg(windows)]
fn download_windows_installer(
    client: &reqwest::blocking::Client,
    runtime: &Arc<Mutex<Runtime>>,
    info: &UpdateInfo,
) -> Result<PathBuf, String> {
    let dir = app_data_dir().join("updates");
    fs::create_dir_all(&dir).map_err(|e| format!("ساخت پوشهٔ به‌روزرسانی ناموفق بود: {e}"))?;
    let filename = info
        .url
        .rsplit('/')
        .next()
        .filter(|name| name.ends_with(".exe") && !name.contains(".."))
        .unwrap_or("libgen-fa-setup.exe")
        .to_string();
    let target = dir.join(format!("{}-{}", info.version.replace(['/', '\\'], "_"), filename));
    let mut response = client
        .get(&info.url)
        .timeout(Duration::from_secs(30 * 60))
        .send()
        .map_err(|e| format!("دانلود به‌روزرسانی ناموفق بود: {e}"))?;
    if !response.status().is_success() {
        return Err(format!("دانلود به‌روزرسانی: HTTP {}", response.status().as_u16()));
    }
    let total = response.content_length().unwrap_or(0);
    if let Ok(mut rt) = runtime.lock() {
        rt.total = total;
    }
    let part = target.with_extension("exe.part");
    let mut file = fs::File::create(&part).map_err(|e| e.to_string())?;
    let mut downloaded = 0_u64;
    let mut last_update = Instant::now();
    let mut buffer = vec![0_u8; 256 * 1024];
    loop {
        let read = response.read(&mut buffer).map_err(|e| e.to_string())?;
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read]).map_err(|e| e.to_string())?;
        downloaded += read as u64;
        if last_update.elapsed() >= Duration::from_millis(200) {
            if let Ok(mut rt) = runtime.lock() {
                rt.downloaded = downloaded;
            }
            last_update = Instant::now();
        }
    }
    file.flush().map_err(|e| e.to_string())?;
    drop(file);
    if total > 0 && downloaded != total {
        return Err("دانلود به‌روزرسانی کامل نشد".into());
    }
    if target.exists() {
        let _ = fs::remove_file(&target);
    }
    fs::rename(&part, &target).map_err(|e| e.to_string())?;
    if let Ok(mut rt) = runtime.lock() {
        rt.downloaded = downloaded;
        rt.total = downloaded;
    }
    Ok(target)
}
