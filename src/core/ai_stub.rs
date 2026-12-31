use std::sync::Arc;

#[derive(Clone, Debug, Default)]
pub struct AiStatus {
    pub state: String,
    pub error: Option<String>,
    pub load_ms: u64,
    pub dim: usize,
}

pub struct AiEngine;

pub fn unsupported_message() -> String {
    "مدل‌های هوش مصنوعی روی مک‌های Intel پشتیبانی نمی‌شوند؛ جست‌وجو، جلدها، دانلود و مرور کتاب‌ها کامل فعال است. برای ترجمه و پیشنهاد معنایی از مک Apple Silicon یا ویندوز/لینوکس استفاده کن.".to_string()
}

impl AiEngine {
    pub fn new() -> Arc<Self> {
        Arc::new(Self)
    }

    pub fn status(&self) -> AiStatus {
        AiStatus {
            state: "error".into(),
            error: Some(unsupported_message()),
            load_ms: 0,
            dim: 384,
        }
    }

    pub fn models_present(&self) -> bool {
        false
    }

    pub fn start_loading(self: &Arc<Self>) {}

    pub fn embed(&self, _texts: &[String]) -> Result<Vec<Vec<f32>>, String> {
        Err(unsupported_message())
    }

    pub fn translate(
        &self,
        _text: &str,
        _source: crate::core::lang::SourcePlan,
        _on_progress: impl FnMut(usize, usize, String),
    ) -> Result<String, String> {
        Err(unsupported_message())
    }

    pub fn translate_cached(&self, _text: &str) -> Result<String, String> {
        Err(unsupported_message())
    }
}
