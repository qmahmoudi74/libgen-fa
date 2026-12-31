#[derive(Clone, Debug, Default, PartialEq)]
pub struct Mirror {
    pub label: String,
    pub href: String,
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Book {
    pub kind: String,
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub authors: String,
    pub publisher: String,
    pub year: String,
    pub language: String,
    pub pages: String,
    pub size: String,
    pub extension: String,
    pub isbn: String,
    pub md5: String,
    pub series: String,
    pub file_id: String,
    pub edition_id: String,
    pub cover_bucket: i64,
    pub description: String,
    pub tags: String,
    pub toc: String,
    pub download_url: Option<String>,
    pub mirrors: Vec<Mirror>,
    pub detail_loaded: bool,
}

impl Book {
    pub fn route_key(&self) -> String {
        if !self.file_id.is_empty() {
            self.file_id.clone()
        } else if !self.id.is_empty() {
            self.id.clone()
        } else {
            self.md5.clone()
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct SearchQuery {
    pub req: String,
    pub curtab: String,
    pub page: u32,
    pub lang: String,
    pub ext: String,
    pub year: String,
    pub fsize: String,
    pub author: String,
    pub publisher: String,
    pub gmode: bool,
    pub order: String,
    pub ordermode: String,
}

impl SearchQuery {
    pub fn with_req(req: impl Into<String>) -> Self {
        Self {
            req: req.into(),
            curtab: "f".into(),
            page: 1,
            ..Default::default()
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct SearchResult {
    pub query: String,
    pub tab: String,
    pub page: u32,
    pub total: u32,
    pub pages: u32,
    pub items: Vec<Book>,
    pub counts: Vec<(String, u32)>,
}

#[derive(Clone, Debug, Default)]
pub struct LatestBook {
    pub id: String,
    pub md5: String,
    pub title: String,
    pub authors: String,
    pub series: String,
    pub language: String,
    pub publisher: String,
    pub year: String,
    pub isbn: String,
    pub size: String,
    pub extension: String,
    pub cover_bucket: i64,
}

#[derive(Clone, Debug, Default)]
pub struct DownloadInfo {
    pub get_href: Option<String>,
    pub download_url: Option<String>,
    pub cover_bucket: i64,
}

#[derive(Clone, Debug, Default)]
pub struct Talent {
    pub suggestions: Vec<Book>,
    pub matched_titles: Vec<String>,
    pub source: String,
}

/// وضعیت دانلود مدل‌های هوش مصنوعی
#[derive(Clone, Debug, Default)]
pub struct ModelProgress {
    pub state: String, // idle | checking | downloading | ready | error
    pub total_bytes: u64,
    pub downloaded_bytes: u64,
    pub current_file: String,
    pub speed_bps: u64,
    pub eta_seconds: Option<u64>,
    pub error: Option<String>,
    pub cache_dir: String,
}

impl ModelProgress {
    pub fn percent(&self) -> f32 {
        if self.total_bytes == 0 {
            return 0.0;
        }
        ((self.downloaded_bytes as f64 / self.total_bytes as f64) * 100.0).min(100.0) as f32
    }
}
