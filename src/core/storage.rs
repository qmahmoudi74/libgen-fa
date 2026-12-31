use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

use super::types::SearchQuery;

pub fn app_data_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("LIBGEN_FA_DATA_DIR") {
        if !dir.trim().is_empty() {
            return PathBuf::from(dir);
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(dir) = std::env::var("APPDATA") {
            return PathBuf::from(dir).join("libgen-fa");
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join("libgen-fa");
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Ok(dir) = std::env::var("XDG_DATA_HOME") {
            return PathBuf::from(dir).join("libgen-fa");
        }
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("libgen-fa");
        }
    }
    std::env::temp_dir().join("libgen-fa")
}

pub fn model_cache_dir() -> PathBuf {
    if let Ok(dir) = std::env::var("LIBGEN_MODEL_CACHE") {
        if !dir.trim().is_empty() {
            return PathBuf::from(dir);
        }
    }
    app_data_dir().join("models").join("huggingface")
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Preferences {
    pub dark: bool,
    pub sidebar_open: bool,
    pub bookmarks: Vec<SavedBook>,
    pub recent_searches: Vec<SavedSearch>,
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            dark: false,
            sidebar_open: true,
            bookmarks: Vec::new(),
            recent_searches: Vec::new(),
        }
    }
}

impl Preferences {
    pub fn default_dark() -> Self {
        Self {
            dark: true,
            sidebar_open: true,
            ..Default::default()
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SavedBook {
    pub id: String,
    pub title: String,
    pub authors: String,
    pub year: String,
    pub extension: String,
    pub size: String,
    pub md5: String,
    pub edition_id: String,
    pub cover_bucket: i64,
}

impl From<&super::types::Book> for SavedBook {
    fn from(book: &super::types::Book) -> Self {
        Self {
            id: book.route_key(),
            title: book.title.clone(),
            authors: book.authors.clone(),
            year: book.year.clone(),
            extension: book.extension.clone(),
            size: book.size.clone(),
            md5: book.md5.clone(),
            edition_id: book.edition_id.clone(),
            cover_bucket: book.cover_bucket,
        }
    }
}

impl From<&SavedBook> for super::types::Book {
    fn from(saved: &SavedBook) -> Self {
        super::types::Book {
            kind: if saved.edition_id.is_empty() { "f".into() } else { "e".into() },
            id: saved.id.clone(),
            file_id: if saved.edition_id.is_empty() { saved.id.clone() } else { String::new() },
            edition_id: saved.edition_id.clone(),
            title: saved.title.clone(),
            authors: saved.authors.clone(),
            year: saved.year.clone(),
            extension: saved.extension.clone(),
            size: saved.size.clone(),
            md5: saved.md5.clone(),
            cover_bucket: saved.cover_bucket,
            ..Default::default()
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SavedSearch {
    pub req: String,
    pub lang: String,
    pub ext: String,
    pub year: String,
    pub fsize: String,
    pub author: String,
    pub publisher: String,
    pub curtab: String,
}

impl From<&SearchQuery> for SavedSearch {
    fn from(q: &SearchQuery) -> Self {
        Self {
            req: q.req.clone(),
            lang: q.lang.clone(),
            ext: q.ext.clone(),
            year: q.year.clone(),
            fsize: q.fsize.clone(),
            author: q.author.clone(),
            publisher: q.publisher.clone(),
            curtab: q.curtab.clone(),
        }
    }
}

pub fn prefs_path() -> PathBuf {
    app_data_dir().join("preferences.json")
}

pub fn load_preferences() -> Preferences {
    match fs::read_to_string(prefs_path()) {
        Ok(raw) => serde_json::from_str::<Preferences>(&raw).unwrap_or_else(|_| Preferences::default_dark()),
        Err(_) => Preferences::default_dark(),
    }
}

pub fn save_preferences(prefs: &Preferences) {
    let path = prefs_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(raw) = serde_json::to_string_pretty(prefs) {
        let tmp = path.with_extension("json.tmp");
        if fs::write(&tmp, raw).is_ok() {
            let _ = fs::rename(tmp, path);
        }
    }
}
