use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::pivots::PivotSpec;
use super::storage::model_cache_dir;
use super::types::ModelProgress;

pub const EMBEDDING_MODEL: &str = "Xenova/paraphrase-multilingual-MiniLM-L12-v2";
/// مدل ترجمهٔ انگلیسی → فارسی (IRIS-Translate 1.0، Apache-2.0، حدود ۲۵۰ مگابایت).
pub const TRANSLATION_MODEL: &str = "track9/IRIS-Translate-1.0";
pub const TRANSLATION_SUBDIR: &str = "en-fa";

#[derive(Clone, Copy)]
pub struct ModelFile {
    pub model: &'static str,
    pub path: &'static str,
    pub size: u64,
    pub cache_version: u32,
}

/// مدل‌های پایهٔ مورد نیاز در اولین اجرا: embedding (ONNX) + IRIS en→fa (CTranslate2).
/// مجموعاً حدود ۳۶۹ مگابایت (در مقایسه با ~۱.۰۱ گیگابایت NLLB قبلی).
pub const MODEL_FILES: &[ModelFile] = &[
    ModelFile {
        model: EMBEDDING_MODEL,
        path: "config.json",
        size: 673,
        cache_version: 0,
    },
    ModelFile {
        model: EMBEDDING_MODEL,
        path: "tokenizer.json",
        size: 17_082_913,
        cache_version: 0,
    },
    ModelFile {
        model: EMBEDDING_MODEL,
        path: "tokenizer_config.json",
        size: 496,
        cache_version: 1,
    },
    ModelFile {
        model: EMBEDDING_MODEL,
        path: "onnx/model_quantized.onnx",
        size: 118_308_126,
        cache_version: 0,
    },
    ModelFile {
        model: TRANSLATION_MODEL,
        path: "en-fa/config.json",
        size: 222,
        cache_version: 0,
    },
    ModelFile {
        model: TRANSLATION_MODEL,
        path: "en-fa/model.bin",
        size: 248_711_289,
        cache_version: 0,
    },
    ModelFile {
        model: TRANSLATION_MODEL,
        path: "en-fa/src.spm.model",
        size: 588_878,
        cache_version: 0,
    },
    ModelFile {
        model: TRANSLATION_MODEL,
        path: "en-fa/tgt.spm.model",
        size: 640_837,
        cache_version: 0,
    },
    ModelFile {
        model: TRANSLATION_MODEL,
        path: "en-fa/source_vocabulary.json",
        size: 338_638,
        cache_version: 0,
    },
    ModelFile {
        model: TRANSLATION_MODEL,
        path: "en-fa/target_vocabulary.json",
        size: 716_904,
        cache_version: 0,
    },
];

pub fn total_model_bytes() -> u64 {
    MODEL_FILES.iter().map(|f| f.size).sum()
}

fn endpoint() -> String {
    std::env::var("LIBGEN_MODEL_ENDPOINT")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            std::env::var("HF_ENDPOINT")
                .ok()
                .filter(|s| !s.trim().is_empty())
        })
        .unwrap_or_else(|| "https://huggingface.co".to_string())
        .trim_end_matches('/')
        .to_string()
}

fn final_path(spec: &ModelFile, root: &Path) -> PathBuf {
    root.join(spec.model).join(spec.path)
}

fn marker_path(spec: &ModelFile, root: &Path) -> PathBuf {
    let final_path = final_path(spec, root);
    let name = final_path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file");
    final_path.with_file_name(format!(".{name}.transformersjs_cache_version"))
}

pub fn model_file_path(model: &str, relative: &str) -> PathBuf {
    model_cache_dir().join(model).join(relative)
}

fn is_complete(spec: &ModelFile, root: &Path) -> bool {
    let Ok(metadata) = fs::metadata(final_path(spec, root)) else {
        return false;
    };
    // حجم دقیق ممکن است با به‌روزرسانی کوچک فایل‌های متنی روی Hugging Face کمی تغییر کند؛
    // حداقل حجم مورد انتظار کافی است و کامل‌بودن هنگام دانلود با Content-Length بررسی می‌شود.
    if metadata.len() < spec.size {
        return false;
    }
    if spec.cache_version > 0 {
        match fs::read_to_string(marker_path(spec, root)) {
            Ok(value) if value.trim().parse::<u32>().ok() == Some(spec.cache_version) => {}
            _ => return false,
        }
    }
    true
}

pub struct ModelManager {
    status: Arc<Mutex<ModelProgress>>,
    running: Arc<AtomicBool>,
    client: reqwest::blocking::Client,
}

impl ModelManager {
    pub fn new() -> Arc<Self> {
        let client = reqwest::blocking::Client::builder()
            .user_agent("libgen-fa-desktop/2.0")
            .connect_timeout(Duration::from_secs(15))
            .build()
            .unwrap_or_else(|_| reqwest::blocking::Client::new());
        let progress = ModelProgress {
            state: "idle".into(),
            total_bytes: total_model_bytes(),
            downloaded_bytes: 0,
            current_file: String::new(),
            speed_bps: 0,
            eta_seconds: None,
            error: None,
            cache_dir: model_cache_dir().to_string_lossy().to_string(),
        };
        let manager = Arc::new(Self {
            status: Arc::new(Mutex::new(progress)),
            running: Arc::new(AtomicBool::new(false)),
            client,
        });
        manager.start();
        manager
    }

    pub fn status(&self) -> ModelProgress {
        self.status.lock().map(|s| s.clone()).unwrap_or_default()
    }

    pub fn start(self: &Arc<Self>) {
        #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
        {
            if let Ok(mut status) = self.status.lock() {
                status.state = "ready".into();
                status.downloaded_bytes = total_model_bytes();
            }
            return;
        }
        if self.running.swap(true, Ordering::SeqCst) {
            return;
        }
        let manager = Arc::clone(self);
        std::thread::Builder::new()
            .name("model-downloader".into())
            .spawn(move || {
                manager.run();
                manager.running.store(false, Ordering::SeqCst);
            })
            .ok();
    }

    pub fn retry(self: &Arc<Self>) {
        if let Ok(mut status) = self.status.lock() {
            if status.state == "downloading" || status.state == "checking" {
                return;
            }
            status.state = "checking".into();
            status.error = None;
        }
        self.start();
    }

    /// آیا همهٔ فایل‌های یک مدل محوری QuickMT روی دیسک آماده‌اند؟
    pub fn pivot_ready(spec: &PivotSpec) -> bool {
        let root = model_cache_dir();
        spec.files
            .iter()
            .all(|file| is_complete(&pivot_model_file(spec, file), &root))
    }

    /// دانلود (در صورت نیاز) مدل محوری QuickMT برای زبان‌های غیرانگلیسی.
    /// `on_progress(downloaded_bytes, total_bytes)` پس از هر تکه صدا زده می‌شود.
    /// این متد وضعیت دانلود اولیهٔ مدل‌های پایه را تغییر نمی‌دهد.
    pub fn ensure_pivot(
        &self,
        spec: &PivotSpec,
        mut on_progress: impl FnMut(u64, u64),
    ) -> Result<(), String> {
        let root = model_cache_dir();
        let _ = fs::create_dir_all(&root);
        let total = spec.total_bytes.max(1);
        let mut completed = 0_u64;
        for file in spec.files {
            let item = pivot_model_file(spec, file);
            if is_complete(&item, &root) {
                completed = completed.saturating_add(file.size);
                on_progress(completed.min(total), total);
                continue;
            }
            let mut last_error = String::new();
            let mut ok = false;
            for attempt in 1..=4 {
                let base = completed;
                match self.download_one(&item, &root, &self.status, &mut |written| {
                    let now = base.saturating_add(written.min(file.size));
                    on_progress(now.min(total), total);
                }) {
                    Ok(()) => {
                        ok = true;
                        break;
                    }
                    Err(error) => {
                        last_error = error;
                        if attempt < 4 {
                            std::thread::sleep(Duration::from_secs(1 << (attempt - 1)));
                        }
                    }
                }
            }
            if !ok {
                return Err(format!(
                    "دانلود مدل ترجمهٔ {} ناموفق بود: {last_error}",
                    spec.name_fa
                ));
            }
            completed = completed.saturating_add(file.size);
            on_progress(completed.min(total), total);
        }
        Ok(())
    }

    fn run(&self) {
        let root = model_cache_dir();
        let _ = fs::create_dir_all(&root);
        if let Ok(mut status) = self.status.lock() {
            status.state = "checking".into();
            status.error = None;
            status.current_file.clear();
            status.speed_bps = 0;
            status.eta_seconds = None;
        }

        let mut completed_bytes: u64 = 0;
        let mut pending: Vec<&ModelFile> = Vec::new();
        for spec in MODEL_FILES {
            if is_complete(spec, &root) {
                completed_bytes += spec.size;
            } else {
                pending.push(spec);
            }
        }
        if let Ok(mut status) = self.status.lock() {
            status.downloaded_bytes = completed_bytes;
        }
        if pending.is_empty() {
            if let Ok(mut status) = self.status.lock() {
                status.state = "ready".into();
                status.downloaded_bytes = total_model_bytes();
                status.eta_seconds = Some(0);
            }
            return;
        }
        if let Ok(mut status) = self.status.lock() {
            status.state = "downloading".into();
        }

        let total = total_model_bytes();
        let mut window_start = Instant::now();
        let mut window_bytes = completed_bytes;
        let mut speed = 0.0_f64;
        let mut last_sample = Instant::now();

        for spec in pending {
            if let Ok(mut status) = self.status.lock() {
                status.current_file = format!("{}/{}", spec.model, spec.path);
            }
            let mut last_error = String::new();
            let mut success = false;
            for attempt in 1..=4 {
                match self.download_one(spec, &root, &self.status, &mut |written| {
                    let current = completed_bytes + written;
                    if let Ok(mut status) = self.status.lock() {
                        status.downloaded_bytes = current.min(total);
                    }
                    if last_sample.elapsed() >= Duration::from_millis(500) {
                        let now = Instant::now();
                        let elapsed = now.duration_since(window_start).as_secs_f64();
                        if elapsed > 0.25 {
                            let total_now = completed_bytes + written;
                            let delta = total_now.saturating_sub(window_bytes) as f64;
                            let instant = delta / elapsed;
                            speed = if speed <= 0.0 {
                                instant
                            } else {
                                speed * 0.65 + instant * 0.35
                            };
                            if let Ok(mut status) = self.status.lock() {
                                status.speed_bps = speed.max(0.0) as u64;
                                if speed > 1024.0 {
                                    let remaining = total.saturating_sub(total_now);
                                    status.eta_seconds =
                                        Some((remaining as f64 / speed).round() as u64);
                                }
                            }
                        }
                        window_start = now;
                        window_bytes = completed_bytes + written;
                        last_sample = now;
                    }
                }) {
                    Ok(()) => {
                        success = true;
                        break;
                    }
                    Err(error) => {
                        last_error = error;
                        if attempt < 4 {
                            std::thread::sleep(Duration::from_secs(1 << (attempt - 1)));
                        }
                    }
                }
            }
            if !success {
                if let Ok(mut status) = self.status.lock() {
                    status.state = "error".into();
                    status.error = Some(format!("دانلود {} ناموفق بود: {last_error}", spec.path));
                    status.speed_bps = 0;
                    status.eta_seconds = None;
                }
                return;
            }
            completed_bytes += spec.size;
            if let Ok(mut status) = self.status.lock() {
                status.downloaded_bytes = completed_bytes.min(total);
            }
            window_start = Instant::now();
            window_bytes = completed_bytes;
            last_sample = Instant::now();
            speed = 0.0;
        }

        if let Ok(mut status) = self.status.lock() {
            status.state = "ready".into();
            status.downloaded_bytes = total;
            status.current_file.clear();
            status.speed_bps = 0;
            status.eta_seconds = Some(0);
        }
    }

    fn download_one(
        &self,
        spec: &ModelFile,
        root: &Path,
        _status: &Arc<Mutex<ModelProgress>>,
        on_progress: &mut dyn FnMut(u64),
    ) -> Result<(), String> {
        let final_path = final_path(spec, root);
        if let Some(parent) = final_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        // فایل نهایی ناقص یا بدون نشانگر نسخه نباید مانع دانلود تازه شود.
        let _ = fs::remove_file(&final_path);
        let part_path = final_path.with_extension(format!(
            "{}.part",
            final_path
                .extension()
                .and_then(|e| e.to_str())
                .unwrap_or("bin")
        ));
        let offset = fs::metadata(&part_path).map(|m| m.len()).unwrap_or(0);

        let encoded_path = spec
            .path
            .split('/')
            .map(|part| url::form_urlencoded::byte_serialize(part.as_bytes()).collect::<String>())
            .collect::<Vec<_>>()
            .join("/");
        let url = format!(
            "{}/{}/resolve/main/{}",
            endpoint(),
            spec.model,
            encoded_path
        );
        let mut request = self
            .client
            .get(&url)
            .header("Accept", "*/*")
            .header("User-Agent", "libgen-fa-desktop/2.0")
            .timeout(Duration::from_secs(20 * 60));
        if offset > 0 {
            request = request.header("Range", format!("bytes={offset}-"));
        }
        let response = request.send().map_err(|e| format!("خطای شبکه: {e}"))?;
        if response.status().as_u16() == 416 && offset > 0 {
            let _ = fs::remove_file(&part_path);
            return Err("بازهٔ دانلود نامعتبر بود".into());
        }
        if !response.status().is_success() {
            return Err(format!("HTTP {}", response.status().as_u16()));
        }
        let resuming = offset > 0 && response.status().as_u16() == 206;
        let start_offset = if resuming { offset } else { 0 };
        let response_total = response.content_length().map(|len| start_offset + len);
        let mut file = if resuming {
            OpenOptions::new()
                .create(true)
                .append(true)
                .open(&part_path)
                .map_err(|e| e.to_string())?
        } else {
            File::create(&part_path).map_err(|e| e.to_string())?
        };

        let mut reader = response;
        let mut buffer = vec![0_u8; 256 * 1024];
        let mut received = start_offset;
        loop {
            let read = reader
                .read(&mut buffer)
                .map_err(|e| format!("قطع اتصال: {e}"))?;
            if read == 0 {
                break;
            }
            file.write_all(&buffer[..read]).map_err(|e| e.to_string())?;
            received += read as u64;
            on_progress(received);
        }
        file.flush().map_err(|e| e.to_string())?;
        drop(file);
        let finished = fs::metadata(&part_path).map_err(|e| e.to_string())?;
        let complete = finished.len() >= spec.size
            && response_total
                .map(|total| finished.len() == total)
                .unwrap_or(true);
        if !complete {
            return Err(format!(
                "حجم فایل کامل نیست ({} بایت دریافت شد)",
                finished.len()
            ));
        }
        fs::rename(&part_path, &final_path).map_err(|e| e.to_string())?;
        if spec.cache_version > 0 {
            let marker = marker_path(spec, root);
            fs::write(marker, spec.cache_version.to_string()).map_err(|e| e.to_string())?;
        }
        on_progress(spec.size);
        Ok(())
    }
}

fn pivot_model_file(spec: &PivotSpec, file: &super::pivots::PivotFile) -> ModelFile {
    ModelFile {
        model: spec.repo,
        path: file.path,
        size: file.size,
        cache_version: 0,
    }
}
