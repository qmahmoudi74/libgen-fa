pub mod ai;
pub mod covers;
pub mod downloads;
pub mod format;
pub mod http;
pub mod lang;
pub mod libgen;
pub mod models;
pub mod pivots;
#[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
pub mod spm;
pub mod storage;
pub mod types;
pub mod update;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use ai::{AiEngine, AiStatus};
use downloads::DownloadManager;
use http::HttpCore;
use models::ModelManager;
use types::{Book, LatestBook, ModelProgress, SearchQuery, SearchResult};
use update::{UpdateManager, UpdateStatus};

enum CoverSlot {
    Pending,
    Ready(Arc<Vec<u8>>),
    Failed,
}

pub struct Core {
    pub http: Arc<HttpCore>,
    pub models: Arc<ModelManager>,
    pub ai: Arc<AiEngine>,
    pub downloads: Arc<DownloadManager>,
    pub updater: UpdateManager,
    covers: Arc<Mutex<HashMap<String, CoverSlot>>>,
    covers_pending: Arc<AtomicBool>,
    covers_version: Arc<AtomicU64>,
    cover_events: Arc<Mutex<Vec<(String, Arc<Vec<u8>>)>>>,
}

impl Core {
    pub fn new() -> Arc<Self> {
        let http = HttpCore::new();
        let models = ModelManager::new();
        let ai = AiEngine::new();
        let downloads = DownloadManager::new();
        let updater = UpdateManager::new();
        Arc::new(Self {
            http,
            models,
            ai,
            downloads,
            updater,
            covers: Arc::new(Mutex::new(HashMap::new())),
            covers_pending: Arc::new(AtomicBool::new(false)),
            covers_version: Arc::new(AtomicU64::new(0)),
            cover_events: Arc::new(Mutex::new(Vec::new())),
        })
    }

    pub fn search(&self, query: SearchQuery) -> Result<SearchResult, String> {
        libgen::search(&self.http, &query)
    }

    pub fn latest(&self, page: u32, limit: usize) -> Result<Vec<LatestBook>, String> {
        libgen::latest(&self.http, page, limit)
    }

    pub fn detail(&self, id: &str) -> Result<Book, String> {
        libgen::get_detail(&self.http, id)
    }

    pub fn model_status(&self) -> ModelProgress {
        self.models.status()
    }

    pub fn retry_models(&self) {
        self.models.retry();
    }

    pub fn update_status(&self) -> UpdateStatus {
        self.updater.status()
    }

    pub fn check_update(&self) {
        self.updater.check_async();
    }

    pub fn install_update(&self) {
        self.updater.download_and_install();
    }

    pub fn ai_status(&self) -> AiStatus {
        self.ai.status()
    }

    /// شروع دانلود درون‌برنامه‌ای یک کتاب (با پشتیبانی از ادامهٔ دانلود نیمه‌کاره).
    pub fn start_download(&self, book: &Book) -> Result<u64, String> {
        let id = if book.id.is_empty() {
            book.route_key()
        } else {
            book.id.clone()
        };
        let url = match &book.download_url {
            Some(url) if !url.trim().is_empty() => url.clone(),
            _ if book.md5.len() == 32 => libgen::download_url_for_md5(&self.http, &book.md5)
                .ok_or_else(|| "لینک دانلود مستقیم برای این کتاب پیدا نشد".to_string())?,
            _ => return Err("لینک دانلود مستقیم برای این کتاب پیدا نشد".into()),
        };
        self.downloads
            .start(&id, &book.title, &book.extension, &url)
    }

    pub fn download_tasks(&self) -> Vec<downloads::DownloadTask> {
        self.downloads.list()
    }

    pub fn download_task(&self, book_id: &str) -> Option<downloads::DownloadTask> {
        self.downloads.get(book_id)
    }

    pub fn downloads_dir(&self) -> std::path::PathBuf {
        self.downloads.dir()
    }

    pub fn download_failed(&self, md5: &str) -> bool {
        let key = md5.trim().to_lowercase();
        match self.covers.lock() {
            Ok(guard) => matches!(guard.get(&key), Some(CoverSlot::Failed)),
            Err(_) => false,
        }
    }

    /// اگر رمزگشایی تصویر جلد در برنامه شکست خورد، آن را برای همیشه «جایگزین» علامت بزن
    /// تا اسکلت متحرک بی‌پایان روی آن باقی نماند.
    pub fn mark_cover_failed(&self, md5: &str) {
        let key = md5.trim().to_lowercase();
        if let Ok(mut guard) = self.covers.lock() {
            if !matches!(guard.get(&key), Some(CoverSlot::Pending)) {
                guard.insert(key, CoverSlot::Failed);
                self.covers_version.fetch_add(1, Ordering::Relaxed);
            }
        }
    }

    pub fn ensure_ai_ready(&self) {
        let status = self.ai.status();
        if status.state == "idle" && self.model_status().state == "ready" {
            self.ai.start_loading();
        }
    }

    pub fn cover_bytes(&self, md5: &str) -> Option<Arc<Vec<u8>>> {
        let key = md5.to_lowercase();
        let guard = self.covers.lock().ok()?;
        match guard.get(&key) {
            Some(CoverSlot::Ready(bytes)) => Some(Arc::clone(bytes)),
            _ => None,
        }
    }

    pub fn covers_version(&self) -> u64 {
        self.covers_version.load(Ordering::Relaxed)
    }

    /// درخواست دریافت جلد در پس‌زمینه؛ اگر از قبل در حال دانلود یا آماده باشد کاری نمی‌کند.
    pub fn request_cover(&self, md5: &str, bucket: i64, title: &str, isbn: &str) {
        let key = md5.trim().to_lowercase();
        if key.len() != 32 || !key.chars().all(|c| c.is_ascii_hexdigit()) {
            return;
        }
        {
            let Ok(mut guard) = self.covers.lock() else {
                return;
            };
            if guard.contains_key(&key) {
                return;
            }
            guard.insert(key.clone(), CoverSlot::Pending);
            self.covers_pending.store(true, Ordering::Relaxed);
            self.covers_version.fetch_add(1, Ordering::Relaxed);
        }
        let http = Arc::clone(&self.http);
        let covers = Arc::clone(&self.covers);
        let version = Arc::clone(&self.covers_version);
        let pending = Arc::clone(&self.covers_pending);
        let events = Arc::clone(&self.cover_events);
        let title = title.to_string();
        let isbn = isbn.to_string();
        let md5_for_thread = key.clone();
        std::thread::spawn(move || {
            let result = covers::fetch_cover(&http, &md5_for_thread, bucket, &title, &isbn);
            if let Ok(mut guard) = covers.lock() {
                match result {
                    Some(bytes) => {
                        let bytes = Arc::new(bytes);
                        guard.insert(md5_for_thread.clone(), CoverSlot::Ready(Arc::clone(&bytes)));
                        if let Ok(mut events) = events.lock() {
                            events.push((md5_for_thread.clone(), bytes));
                        }
                    }
                    None => {
                        guard.insert(md5_for_thread.clone(), CoverSlot::Failed);
                    }
                }
                let still_pending = guard
                    .values()
                    .any(|slot| matches!(slot, CoverSlot::Pending));
                pending.store(still_pending, Ordering::Relaxed);
                version.fetch_add(1, Ordering::Relaxed);
            }
        });
    }

    pub fn has_pending_covers(&self) -> bool {
        self.covers_pending.load(Ordering::Relaxed)
    }

    pub fn take_cover_events(&self) -> Vec<(String, Arc<Vec<u8>>)> {
        match self.cover_events.lock() {
            Ok(mut events) => std::mem::take(&mut *events),
            Err(_) => Vec::new(),
        }
    }
}
