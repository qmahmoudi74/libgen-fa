use std::collections::HashMap;
use std::sync::Arc;
use std::sync::mpsc::{Receiver, Sender, TryRecvError};
use std::time::{Duration, Instant};

use rune::{AppSpec, Image, ImageCache, Latest, TextEdit, Tx, Waker};

use crate::core::Core;
use crate::core::ai::AiStatus;
use crate::core::http::ProbeResult;
use crate::core::lang::{SourcePlan, resolve_source};
use crate::core::storage::{Preferences, SavedBook, load_preferences, save_preferences};
use crate::core::types::{Book, LatestBook, SearchQuery, SearchResult};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Page {
    Home,
    Search,
    Latest,
    Detail,
    ForYou,
    Batch,
    Bookmarks,
    Settings,
    Status,
    About,
}

#[derive(Clone, Debug, Default)]
pub enum LoadState<T> {
    #[default]
    Idle,
    Loading,
    Ready(T),
    Error(String),
}

pub type SearchLoad = LoadState<SearchResult>;
pub type LatestLoad = LoadState<Vec<LatestBook>>;
pub type DetailLoad = LoadState<Book>;

#[derive(Clone, Debug, Default)]
pub enum TranslateState {
    #[default]
    Idle,
    Loading {
        done: usize,
        total: usize,
        text: String,
        stage: String,
    },
    Ready {
        text: String,
    },
    Skipped,
    Error(String),
}

pub enum TranslateEvent {
    Stage(String),
    Progress {
        done: usize,
        total: usize,
        text: String,
    },
    Done(String),
    Error(String),
}

#[derive(Clone, Debug, Default)]
pub struct BatchRow {
    pub query: String,
    pub found: bool,
    pub count: u32,
    pub error: Option<String>,
}

pub struct DetailState {
    pub id: String,
    pub book: DetailLoad,
    pub translation: TranslateState,
    pub mirrors_open: bool,
    pub translation_started_for: String,
}

impl Default for DetailState {
    fn default() -> Self {
        Self {
            id: String::new(),
            book: LoadState::Idle,
            translation: TranslateState::Idle,
            mirrors_open: false,
            translation_started_for: String::new(),
        }
    }
}

pub struct StatusState {
    pub probe: Option<ProbeResult>,
    pub loading: bool,
    pub attempted: bool,
    pub error: Option<String>,
}

pub struct State {
    pub core: Arc<Core>,
    pub prefs: Preferences,
    pub dark: bool,
    pub page: Page,
    pub previous_page: Page,
    pub sidebar_open: bool,

    pub query_input: TextEdit,
    pub filter_lang: String,
    pub filter_ext: String,
    pub filter_fsize: String,
    pub filter_year: TextEdit,
    pub filter_author: TextEdit,
    pub filter_publisher: TextEdit,
    pub filters_open: bool,
    pub search_tab: String,
    pub sort_order: String,
    pub sort_dir: String,
    pub search_view: String,

    pub search: SearchLoad,
    pub search_loaded_query: String,
    pub latest: LatestLoad,
    pub latest_page: u32,
    pub detail: DetailState,
    pub for_you_input: TextEdit,
    pub for_you: LoadState<Vec<Book>>,
    pub for_you_query: String,
    pub batch_input: TextEdit,
    pub batch_rows: Vec<BatchRow>,
    pub batch_running: bool,
    pub batch_rx: Option<Receiver<Vec<BatchRow>>>,
    pub status: StatusState,

    pub search_loader: Latest<Result<SearchResult, String>>,
    pub latest_loader: Latest<Result<Vec<LatestBook>, String>>,
    pub detail_loader: Latest<Result<Book, String>>,
    pub for_you_loader: Latest<Result<Vec<Book>, String>>,
    pub probe_loader: Latest<Result<ProbeResult, String>>,

    pub translate_rx: Option<Receiver<TranslateEvent>>,

    pub image_cache: Option<Arc<ImageCache>>,
    pub images: HashMap<String, Image>,

    pub pending_open: Option<String>,
    pub toast: Option<(String, Instant)>,

    pub last_model_state: String,
    pub last_model_bytes: u64,
    pub last_model_file: String,
    pub last_ai_state: String,
    pub last_ai_error: String,
    pub ai_started: bool,
    pub last_update_sig: String,
    pub download_states: HashMap<u64, String>,
}

impl State {
    pub fn new() -> Self {
        let core = Core::new();
        let prefs = load_preferences();
        let dark = prefs.dark;
        let sidebar_open = prefs.sidebar_open;
        Self {
            core,
            prefs,
            dark,
            page: Page::Home,
            previous_page: Page::Home,
            sidebar_open,
            query_input: TextEdit::new(""),
            filter_lang: String::new(),
            filter_ext: String::new(),
            filter_fsize: String::new(),
            filter_year: TextEdit::new(""),
            filter_author: TextEdit::new(""),
            filter_publisher: TextEdit::new(""),
            filters_open: false,
            search_tab: "f".into(),
            sort_order: String::new(),
            sort_dir: String::new(),
            search_view: "grid".into(),
            search: LoadState::Idle,
            search_loaded_query: String::new(),
            latest: LoadState::Idle,
            latest_page: 1,
            detail: DetailState::default(),
            for_you_input: TextEdit::new(""),
            for_you: LoadState::Idle,
            for_you_query: String::new(),
            batch_input: TextEdit::new(""),
            batch_rows: Vec::new(),
            batch_running: false,
            batch_rx: None,
            status: StatusState {
                probe: None,
                loading: false,
                attempted: false,
                error: None,
            },
            search_loader: Latest::default(),
            latest_loader: Latest::default(),
            detail_loader: Latest::default(),
            for_you_loader: Latest::default(),
            probe_loader: Latest::default(),
            translate_rx: None,
            image_cache: None,
            images: HashMap::new(),
            pending_open: None,
            toast: None,
            last_model_state: String::new(),
            last_model_bytes: u64::MAX,
            last_model_file: String::new(),
            last_ai_state: String::new(),
            last_ai_error: String::new(),
            ai_started: false,
            last_update_sig: String::new(),
            download_states: HashMap::new(),
        }
    }

    pub fn notify(&mut self, message: impl Into<String>) {
        self.toast = Some((message.into(), Instant::now() + Duration::from_secs(4)));
    }

    pub fn pal(&self) -> crate::ui::theme::Palette {
        crate::ui::theme::palette(self.dark)
    }

    pub fn navigate(&mut self, page: Page) {
        if page != Page::Detail {
            self.previous_page = self.page;
        }
        self.page = page;
    }

    pub fn toggle_bookmark(&mut self, book: &Book) {
        let id = book.route_key();
        if let Some(pos) = self.prefs.bookmarks.iter().position(|b| b.id == id) {
            self.prefs.bookmarks.remove(pos);
            self.notify("از نشان‌شده‌ها حذف شد");
        } else {
            self.prefs.bookmarks.push(SavedBook::from(book));
            self.notify("به نشان‌شده‌ها اضافه شد");
        }
        save_preferences(&self.prefs);
    }

    pub fn is_bookmarked(&self, book: &Book) -> bool {
        let id = book.route_key();
        self.prefs.bookmarks.iter().any(|b| b.id == id)
    }

    pub fn load_latest(&mut self, page: u32) {
        self.latest_page = page.max(1);
        self.latest = LoadState::Loading;
        let core = Arc::clone(&self.core);
        let page = self.latest_page;
        self.latest_loader
            .request(page, move |page| core.latest(page, 24));
    }

    pub fn run_search(&mut self, query: Option<SearchQuery>) {
        let q = match query {
            Some(q) => {
                self.query_input.replace_text(q.req.clone());
                self.filter_lang = q.lang.clone();
                self.filter_ext = q.ext.clone();
                self.filter_fsize = q.fsize.clone();
                self.filter_year.replace_text(q.year.clone());
                self.filter_author.replace_text(q.author.clone());
                self.filter_publisher.replace_text(q.publisher.clone());
                self.sort_order = q.order.clone();
                self.sort_dir = q.ordermode.clone();
                q
            }
            None => {
                let year_text = crate::core::format::to_latin_digits(self.filter_year.text.trim());
                let author = self.filter_author.text.trim().replace('"', "");
                let publisher = self.filter_publisher.text.trim().replace('"', "");
                let year = if year_text.len() == 4
                    && year_text
                        .parse::<u32>()
                        .map(|y| (1950..=2100).contains(&y))
                        .unwrap_or(false)
                {
                    year_text
                } else {
                    String::new()
                };
                SearchQuery {
                    req: self.query_input.text.trim().to_string(),
                    curtab: self.search_tab.clone(),
                    page: 1,
                    lang: self.filter_lang.clone(),
                    ext: if self.search_tab == "f" {
                        self.filter_ext.clone()
                    } else {
                        String::new()
                    },
                    year,
                    fsize: if self.search_tab == "f" {
                        self.filter_fsize.clone()
                    } else {
                        String::new()
                    },
                    author: if author.chars().count() >= 2 {
                        author
                    } else {
                        String::new()
                    },
                    publisher: if publisher.chars().count() >= 2 {
                        publisher
                    } else {
                        String::new()
                    },
                    gmode: false,
                    order: self.sort_order.clone(),
                    ordermode: self.sort_dir.clone(),
                }
            }
        };
        if q.req.trim().is_empty() {
            self.notify("عبارت جست‌وجو را وارد کن");
            return;
        }
        self.previous_page = self.page;
        self.page = Page::Search;
        self.search_loaded_query = q.req.clone();
        self.search = LoadState::Loading;
        let core = Arc::clone(&self.core);
        self.search_loader
            .request(q, move |query| core.search(query));
    }

    pub fn change_search_page(&mut self, delta: i32) {
        let LoadState::Ready(result) = &self.search else {
            return;
        };
        let next = (result.page as i32 + delta).max(1) as u32;
        if next == result.page || next > result.pages.max(1) {
            return;
        }
        let year = crate::core::format::to_latin_digits(self.filter_year.text.trim());
        let author = self.filter_author.text.trim().replace('"', "");
        let publisher = self.filter_publisher.text.trim().replace('"', "");
        let query = SearchQuery {
            req: self.search_loaded_query.clone(),
            curtab: self.search_tab.clone(),
            page: next,
            lang: self.filter_lang.clone(),
            ext: if self.search_tab == "f" {
                self.filter_ext.clone()
            } else {
                String::new()
            },
            year,
            fsize: if self.search_tab == "f" {
                self.filter_fsize.clone()
            } else {
                String::new()
            },
            author,
            publisher,
            gmode: false,
            order: self.sort_order.clone(),
            ordermode: self.sort_dir.clone(),
        };
        self.search = LoadState::Loading;
        let core = Arc::clone(&self.core);
        self.search_loader
            .request(query, move |query| core.search(query));
    }

    pub fn toggle_sidebar(&mut self) {
        self.sidebar_open = !self.sidebar_open;
        self.prefs.sidebar_open = self.sidebar_open;
        save_preferences(&self.prefs);
    }

    pub fn set_sort(&mut self, order: &str) {
        if self.sort_order == order {
            return;
        }
        self.sort_order = order.to_string();
        self.sort_dir = if order.is_empty() {
            String::new()
        } else if order == "time_added" {
            "desc".into()
        } else {
            "asc".into()
        };
        if self.page == Page::Search && !self.query_input.text.trim().is_empty() {
            self.run_search(None);
        }
    }

    pub fn toggle_sort_dir(&mut self) {
        if self.sort_order.is_empty() {
            return;
        }
        self.sort_dir = if self.sort_dir == "asc" {
            "desc".into()
        } else {
            "asc".into()
        };
        if self.page == Page::Search && !self.query_input.text.trim().is_empty() {
            self.run_search(None);
        }
    }

    pub fn set_search_view(&mut self, view: &str) {
        self.search_view = view.to_string();
    }

    pub fn start_book_download(&mut self, book: &Book) {
        match self.core.start_download(book) {
            Ok(_) => self.notify("دانلود کتاب در برنامه شروع شد"),
            Err(error) => self.notify(error),
        }
    }

    pub fn retry_download(&mut self, id: u64) {
        if !self.core.downloads.retry(id) {
            self.notify("تلاش دوباره برای دانلود آغاز نشد");
        }
    }

    pub fn open_downloads(&mut self, path: Option<String>) {
        if let Err(error) = self.core.downloads.open_dir(path.as_deref()) {
            self.notify(error);
        }
    }

    pub fn open_detail(&mut self, id: String) {
        if !id.chars().all(|c| c.is_ascii_digit()) || id.is_empty() {
            self.notify("شناسهٔ کتاب نامعتبر است");
            return;
        }
        if self.page != Page::Detail {
            self.previous_page = self.page;
        }
        self.page = Page::Detail;
        self.detail = DetailState {
            id: id.clone(),
            book: LoadState::Loading,
            translation: TranslateState::Idle,
            mirrors_open: false,
            translation_started_for: String::new(),
        };
        let core = Arc::clone(&self.core);
        self.detail_loader.request(id, move |id| core.detail(&id));
    }

    pub fn retry_detail(&mut self) {
        if !self.detail.id.is_empty() {
            let id = self.detail.id.clone();
            self.detail.book = LoadState::Loading;
            self.detail.translation = TranslateState::Idle;
            self.detail.translation_started_for.clear();
            let core = Arc::clone(&self.core);
            self.detail_loader.request(id, move |id| core.detail(&id));
        }
    }

    pub fn start_translation(&mut self) {
        let LoadState::Ready(book) = &self.detail.book else {
            return;
        };
        if self.detail.translation_started_for == book.id {
            return;
        }
        let description = book.description.trim().to_string();
        let language = book.language.clone();
        if description.is_empty() {
            self.detail.translation = TranslateState::Skipped;
            return;
        }
        let source = resolve_source(&description, &language);
        if matches!(source, SourcePlan::Persian) {
            self.detail.translation = TranslateState::Skipped;
            return;
        }
        self.detail.translation_started_for = book.id.clone();
        if let SourcePlan::Unsupported(name) = source {
            self.detail.translation = TranslateState::Error(format!(
                "ترجمهٔ خودکار برای زبان «{name}» هنوز پشتیبانی نمی‌شود؛ متن اصلی در پایین در دسترس است."
            ));
            return;
        }
        self.detail.translation = TranslateState::Loading {
            done: 0,
            total: 0,
            text: String::new(),
            stage: String::new(),
        };
        let core = Arc::clone(&self.core);
        let pivot_spec = source.pivot_spec().copied();
        let (tx, rx): (Sender<TranslateEvent>, Receiver<TranslateEvent>) =
            std::sync::mpsc::channel();
        self.translate_rx = Some(rx);
        std::thread::Builder::new()
            .name("translate-book".into())
            .spawn(move || {
                if let Some(spec) = pivot_spec {
                    if !crate::core::models::ModelManager::pivot_ready(&spec) {
                        let stage_tx = tx.clone();
                        let mut last_percent = u32::MAX;
                        let result = core.models.ensure_pivot(&spec, |downloaded, total| {
                            let percent = if total > 0 {
                                ((downloaded as f64 / total as f64) * 100.0) as u32
                            } else {
                                0
                            };
                            if percent != last_percent {
                                last_percent = percent;
                                let _ = stage_tx.send(TranslateEvent::Stage(format!(
                                    "در حال دریافت مدل زبان {} · {}٪",
                                    spec.name_fa, percent
                                )));
                            }
                        });
                        if let Err(error) = result {
                            let _ = tx.send(TranslateEvent::Error(error));
                            return;
                        }
                    }
                }
                let progress_tx = tx.clone();
                let result = core
                    .ai
                    .translate(&description, source, move |done, total, text| {
                        let _ = progress_tx.send(TranslateEvent::Progress { done, total, text });
                    });
                match result {
                    Ok(text) => {
                        let _ = tx.send(TranslateEvent::Done(text));
                    }
                    Err(error) => {
                        let _ = tx.send(TranslateEvent::Error(error));
                    }
                }
            })
            .ok();
    }

    pub fn start_for_you(&mut self) {
        let seed = self.for_you_input.text.trim().to_string();
        if seed.is_empty() {
            self.notify("یک موضوع یا توضیح کوتاه وارد کن");
            return;
        }
        self.for_you_query = seed.clone();
        self.for_you = LoadState::Loading;
        let core = Arc::clone(&self.core);
        self.for_you_loader
            .request(seed.clone(), move |seed| recommend(&core, &seed));
    }

    pub fn start_batch(&mut self) {
        let lines: Vec<String> = self
            .batch_input
            .text
            .lines()
            .map(|l| l.trim().to_string())
            .filter(|l| !l.is_empty())
            .take(20)
            .collect();
        if lines.is_empty() {
            self.notify("هر خط یک عبارت جست‌وجو بنویس");
            return;
        }
        self.batch_running = true;
        self.batch_rows.clear();
        let core = Arc::clone(&self.core);
        let (tx, rx) = std::sync::mpsc::channel();
        self.batch_rx = Some(rx);
        std::thread::Builder::new()
            .name("batch-search".into())
            .spawn(move || {
                let mut rows = Vec::new();
                for line in lines {
                    let query = SearchQuery::with_req(&line);
                    match core.search(query) {
                        Ok(result) => rows.push(BatchRow {
                            query: line,
                            found: !result.items.is_empty(),
                            count: result.total,
                            error: None,
                        }),
                        Err(error) => rows.push(BatchRow {
                            query: line,
                            found: false,
                            count: 0,
                            error: Some(error),
                        }),
                    }
                    let _ = tx.send(rows.clone());
                }
            })
            .ok();
    }

    pub fn refresh_probe(&mut self) {
        if self.status.loading {
            return;
        }
        self.status.loading = true;
        self.status.attempted = true;
        self.status.error = None;
        let http = Arc::clone(&self.core.http);
        self.probe_loader
            .request(true, move |refresh| Ok(http.probe(refresh)));
    }

    pub fn model_status(&self) -> crate::core::types::ModelProgress {
        self.core.model_status()
    }

    pub fn ai_status(&self) -> AiStatus {
        self.core.ai_status()
    }
}

fn recommend(core: &Arc<Core>, seed: &str) -> Result<Vec<Book>, String> {
    let mut query = SearchQuery::with_req(seed);
    query.page = 1;
    let result = core.search(query.clone())?;
    let mut items = result.items;
    if items.is_empty() {
        // اگر عبارت دقیق نتیجه نداد، از چند کلمهٔ اول استفاده کن
        let words: Vec<&str> = seed.split_whitespace().take(2).collect();
        if !words.is_empty() && words.join(" ") != seed {
            query.req = words.join(" ");
            if let Ok(fallback) = core.search(query) {
                items = fallback.items;
            }
        }
    }
    if items.is_empty() {
        return Ok(items);
    }
    let status = core.ai_status();
    if status.state != "ready" {
        return Ok(items.into_iter().take(12).collect());
    }
    let texts: Vec<String> = items
        .iter()
        .map(|b| format!("{} {}", b.title, b.authors))
        .collect();
    if let Ok(mut vectors) = core.ai.embed(&texts) {
        if let Ok(mut seed_vec) = core.ai.embed(&[seed.to_string()]) {
            if let Some(seed_vec) = seed_vec.pop() {
                let mut scored: Vec<(f32, Book)> = items
                    .into_iter()
                    .zip(vectors.drain(..))
                    .map(|(book, vector)| (cosine(&seed_vec, &vector), book))
                    .collect();
                scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
                return Ok(scored.into_iter().take(12).map(|(_, b)| b).collect());
            }
        }
    }
    Ok(items.into_iter().take(12).collect())
}

fn cosine(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

pub fn setup(state: &mut State, waker: Waker) {
    state.search_loader.set_waker(waker.clone());
    state.latest_loader.set_waker(waker.clone());
    state.detail_loader.set_waker(waker.clone());
    state.for_you_loader.set_waker(waker.clone());
    state.probe_loader.set_waker(waker.clone());
    state.image_cache = Some(Arc::new(ImageCache::new(waker)));
    match state.page {
        Page::Detail if !state.detail.id.is_empty() => {
            let id = state.detail.id.clone();
            state.open_detail(id);
        }
        Page::Search if !state.query_input.text.trim().is_empty() => {
            state.run_search(None);
        }
        Page::ForYou if !state.for_you_input.text.trim().is_empty() => {
            state.start_for_you();
        }
        Page::Batch if !state.batch_input.text.trim().is_empty() => {
            state.start_batch();
        }
        _ => {}
    }
    state.load_latest(1);
    state.core.ensure_ai_ready();
    if state.page == Page::Status {
        state.refresh_probe();
    }
}

pub fn poll(state: &mut State, _now: f64, tx: &mut Tx) -> bool {
    let mut changed = false;

    // جلدهای آماده‌شده
    if let Some(cache) = state.image_cache.clone() {
        let events = state.core.take_cover_events();
        if !events.is_empty() {
            for (md5, bytes) in events {
                let image = cache.load(bytes.as_slice().to_vec());
                state.images.insert(md5, image);
            }
            changed = true;
        }
    }
    if state.core.has_pending_covers() {
        tx.wake_after(Duration::from_millis(150));
    }
    // تصاویر در حال رمزگشایی ممکن است پس از چند فریم آماده شوند
    if !state.images.is_empty() {
        let pending_decode = state
            .images
            .values()
            .any(|image| image.size().is_none() && image.error().is_none());
        if pending_decode {
            tx.wake_after(Duration::from_millis(120));
        }
        // اگر رمزگشایی جلدی شکست خورد، به جلد جایگزین ثابت تبدیل شود (بدون انیمیشن بی‌پایان)
        let failed_covers: Vec<String> = state
            .images
            .iter()
            .filter(|(_, image)| image.error().is_some())
            .map(|(md5, _)| md5.clone())
            .collect();
        if !failed_covers.is_empty() {
            for md5 in failed_covers {
                state.images.remove(&md5);
                state.core.mark_cover_failed(&md5);
            }
            changed = true;
        }
    }

    // وضعیت مدل‌ها
    let model = state.core.model_status();
    if model.state != state.last_model_state
        || model.downloaded_bytes != state.last_model_bytes
        || model.current_file != state.last_model_file
    {
        state.last_model_state = model.state.clone();
        state.last_model_bytes = model.downloaded_bytes;
        state.last_model_file = model.current_file.clone();
        changed = true;
    }
    if model.state == "downloading" || model.state == "checking" {
        tx.wake_after(Duration::from_millis(500));
    }
    if model.state == "ready" {
        let ai = state.core.ai_status();
        if ai.state == "idle" {
            state.core.ensure_ai_ready();
            changed = true;
        }
    }

    // وضعیت هوش مصنوعی
    let ai = state.core.ai_status();
    if ai.state != state.last_ai_state || ai.error.as_deref().unwrap_or("") != state.last_ai_error {
        state.last_ai_state = ai.state.clone();
        state.last_ai_error = ai.error.clone().unwrap_or_default();
        state.ai_started = ai.state == "loading" || ai.state == "ready";
        changed = true;
    }
    if ai.state == "loading" {
        tx.wake_after(Duration::from_millis(500));
    }

    // وضعیت به‌روزرسانی
    let update = state.core.update_status();
    let update_sig = format!(
        "{}|{}|{}|{}|{}",
        update.state,
        update.downloaded / 64 / 1024,
        update.total / 1024,
        update
            .info
            .as_ref()
            .map(|i| i.version.as_str())
            .unwrap_or(""),
        update.error.as_deref().unwrap_or("")
    );
    if update_sig != state.last_update_sig {
        state.last_update_sig = update_sig;
        changed = true;
    }
    if update.state == "checking" {
        tx.wake_after(Duration::from_millis(1200));
    } else if update.state == "downloading" {
        tx.wake_after(Duration::from_millis(400));
    }

    // نتایج جست‌وجو
    if let Some(result) = state.search_loader.take() {
        state.search = match result {
            Ok(result) => LoadState::Ready(result),
            Err(error) => LoadState::Error(error),
        };
        changed = true;
    }
    // آخرین کتاب‌ها
    if let Some(result) = state.latest_loader.take() {
        state.latest = match result {
            Ok(items) => LoadState::Ready(items),
            Err(error) => LoadState::Error(error),
        };
        changed = true;
    }
    // جزئیات کتاب
    if let Some(result) = state.detail_loader.take() {
        match result {
            Ok(book) => {
                state.detail.book = LoadState::Ready(book);
                state.detail.translation = TranslateState::Idle;
                state.detail.translation_started_for.clear();
            }
            Err(error) => {
                state.detail.book = LoadState::Error(error);
            }
        }
        changed = true;
    }
    // پیشنهاد هوشمند
    if let Some(result) = state.for_you_loader.take() {
        state.for_you = match result {
            Ok(items) => LoadState::Ready(items),
            Err(error) => LoadState::Error(error),
        };
        changed = true;
    }
    // بررسی زنده آینه‌ها
    if let Some(result) = state.probe_loader.take() {
        state.status.loading = false;
        match result {
            Ok(probe) => {
                state.status.probe = Some(probe);
                state.status.error = None;
            }
            Err(error) => {
                state.status.probe = None;
                state.status.error = Some(error);
            }
        }
        changed = true;
    }

    // شروع خودکار ترجمهٔ توضیحات کتاب در صفحهٔ جزئیات
    if state.page == Page::Detail
        && matches!(state.detail.book, LoadState::Ready(_))
        && matches!(state.detail.translation, TranslateState::Idle)
    {
        let ai_state = state.core.ai_status().state;
        let model_state = state.core.model_status().state;
        if ai_state == "ready" {
            state.start_translation();
            changed = true;
        } else if ai_state == "error" {
            state.detail.translation = TranslateState::Error(
                state
                    .core
                    .ai_status()
                    .error
                    .unwrap_or_else(|| "مدل ترجمه آماده نیست".into()),
            );
            changed = true;
        } else {
            // منتظر آماده‌شدن مدل‌ها یا بارگذاری مدل بمان
            if model_state == "downloading" || model_state == "checking" || ai_state == "loading" {
                tx.wake_after(Duration::from_millis(500));
            }
        }
    }

    // رویدادهای ترجمهٔ جاری
    if let Some(rx) = &state.translate_rx {
        let mut disconnected = false;
        loop {
            match rx.try_recv() {
                Ok(TranslateEvent::Stage(stage)) => {
                    state.detail.translation = TranslateState::Loading {
                        done: 0,
                        total: 0,
                        text: String::new(),
                        stage,
                    };
                    changed = true;
                }
                Ok(TranslateEvent::Progress { done, total, text }) => {
                    state.detail.translation = TranslateState::Loading {
                        done,
                        total,
                        text,
                        stage: String::new(),
                    };
                    changed = true;
                }
                Ok(TranslateEvent::Done(text)) => {
                    state.detail.translation = TranslateState::Ready { text };
                    changed = true;
                }
                Ok(TranslateEvent::Error(error)) => {
                    state.detail.translation = TranslateState::Error(error);
                    changed = true;
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => {
                    disconnected = true;
                    break;
                }
            }
        }
        if disconnected {
            state.translate_rx = None;
        } else {
            tx.wake_after(Duration::from_millis(120));
        }
    }

    // نتایج جست‌وجوی دسته‌ای
    if let Some(rx) = &state.batch_rx {
        let mut disconnected = false;
        loop {
            match rx.try_recv() {
                Ok(rows) => {
                    state.batch_rows = rows;
                    changed = true;
                }
                Err(TryRecvError::Empty) => break,
                Err(TryRecvError::Disconnected) => {
                    disconnected = true;
                    break;
                }
            }
        }
        if disconnected {
            state.batch_rx = None;
            state.batch_running = false;
            changed = true;
        } else {
            tx.wake_after(Duration::from_millis(150));
        }
    }

    // باز کردن لینک‌ها
    if let Some(url) = state.pending_open.take() {
        if let Err(error) = tx.open_url(&url) {
            state.notify(format!("باز کردن لینک ناموفق بود: {error}"));
            changed = true;
        }
    }

    // پاک‌کردن پیام موقت
    if let Some((_, until)) = &state.toast {
        if Instant::now() >= *until {
            state.toast = None;
            changed = true;
        } else {
            tx.wake_after(Duration::from_millis(300));
        }
    }

    // اگر روی صفحهٔ تنظیمات/وضعیت هستیم و بررسی هنوز شروع نشده، یک‌بار شروع کن
    if matches!(state.page, Page::Status | Page::Settings)
        && !state.status.attempted
        && !state.status.loading
    {
        state.refresh_probe();
        changed = true;
    }

    // پیشرفت و پایان دانلودهای درون‌برنامه‌ای
    let download_tasks = state.core.download_tasks();
    let mut downloads_changed = false;
    let mut download_notice: Option<String> = None;
    for task in &download_tasks {
        let previous = state.download_states.get(&task.id).cloned();
        if previous.as_deref() != Some(task.state.as_str()) {
            state.download_states.insert(task.id, task.state.clone());
            downloads_changed = true;
            if previous.as_deref() == Some("downloading") {
                match task.state.as_str() {
                    "done" => {
                        download_notice =
                            Some(format!("دانلود «{}» کامل شد و ذخیره شد", task.title));
                    }
                    "error" => {
                        download_notice = Some(format!(
                            "دانلود «{}» ناموفق بود: {}",
                            task.title,
                            task.error
                                .clone()
                                .unwrap_or_else(|| "خطای شبکه".to_string())
                        ));
                    }
                    _ => {}
                }
            }
        }
    }
    if downloads_changed {
        changed = true;
        if let Some(message) = download_notice {
            state.notify(message);
        }
    }
    if state.core.downloads.active_count() > 0 {
        tx.wake_after(Duration::from_millis(250));
        changed = true;
    }

    changed
}

const APP_ICON_PNG: &[u8] = include_bytes!("../assets/icon.png");

pub fn run() {
    // آیکون واقعی برنامه را به پنجره/نوار وظیفه بده؛ Rune به‌صورت پیش‌فرض آیکون exe را بارگذاری نمی‌کند.
    let _ = rune::set_app_icon(APP_ICON_PNG.to_vec());
    let mut spec = AppSpec::new(
        "کتابخانهٔ فارسی — Library Genesis",
        (1320.0, 880.0),
        State::new,
        crate::ui::view,
    );
    spec.min_size = Some((980.0, 640.0));
    spec.fonts = crate::ui::theme::FONTS;
    spec.families = ("Dastkhat", "Dastkhat");
    spec.setup = Some(setup);
    spec.poll = Some(poll);
    spec.scenes = &[
        ("search", |s: &mut State| {
            s.query_input.replace_text("python");
            s.page = Page::Search;
        }),
        ("search-filters", |s: &mut State| {
            s.query_input.replace_text("python");
            s.filters_open = true;
            s.filter_lang = "eng".into();
            s.filter_ext = "pdf".into();
            s.filter_year.replace_text("2020");
            s.page = Page::Search;
        }),
        ("detail", |s: &mut State| {
            s.detail.id = "104838884".into();
            s.page = Page::Detail;
        }),
        ("detail-ar", |s: &mut State| {
            s.detail.id = "3309005".into();
            s.page = Page::Detail;
        }),
        ("latest", |s: &mut State| {
            s.page = Page::Latest;
        }),
        ("bookmarks", |s: &mut State| {
            s.page = Page::Bookmarks;
        }),
        ("for-you", |s: &mut State| {
            s.page = Page::ForYou;
        }),
        ("batch", |s: &mut State| {
            s.page = Page::Batch;
        }),
        ("for-you-run", |s: &mut State| {
            s.page = Page::ForYou;
            s.for_you_input
                .replace_text("artificial intelligence and machine learning");
        }),
        ("batch-run", |s: &mut State| {
            s.page = Page::Batch;
            s.batch_input
                .replace_text("python\nmachine learning\nthe great gatsby");
        }),
        ("bookmarks-seeded", |s: &mut State| {
            s.page = Page::Bookmarks;
            s.prefs.bookmarks.push(SavedBook {
                id: "104838884".into(),
                title:
                    "Python Essentials 1: The Official OpenEDG Python Institute beginners course"
                        .into(),
                authors: "The OpenEDG Python Institute".into(),
                year: "2022".into(),
                extension: "epub".into(),
                size: "3 MB".into(),
                md5: "abed2924cd3eedf0fac0c8d94a22620a".into(),
                edition_id: "147748488".into(),
                cover_bucket: 3625000,
            });
        }),
        ("status", |s: &mut State| {
            s.page = Page::Status;
        }),
        ("settings", |s: &mut State| {
            s.page = Page::Settings;
        }),
        ("about", |s: &mut State| {
            s.page = Page::About;
        }),
        ("light", |s: &mut State| {
            s.dark = false;
        }),
        ("sidebar-closed", |s: &mut State| {
            s.sidebar_open = false;
        }),
        ("search-list", |s: &mut State| {
            s.query_input.replace_text("python");
            s.page = Page::Search;
            s.search_view = "list".into();
            s.sort_order = "year".into();
            s.sort_dir = "desc".into();
        }),
    ];
    let titlebar = rune::Titlebar::new(crate::ui::theme::TITLEBAR_H)
        .controls(false)
        .own_frame(true);
    rune::App::new(spec).titlebar(titlebar).run();
}
