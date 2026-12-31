use std::collections::{HashMap, VecDeque};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use ct2rs::{ComputeType, Config as CtConfig, TranslationOptions, Translator as CtTranslator};
use ort::session::Session;
use ort::value::Tensor;
use tokenizers::{EncodeOptions, Tokenizer};

use super::lang::SourcePlan;
use super::models::{EMBEDDING_MODEL, TRANSLATION_MODEL, TRANSLATION_SUBDIR};
use super::spm::SpmPairTokenizer;
use super::storage::model_cache_dir;

const MAX_EMBED_TOKENS: usize = 256;
const CHUNK_CHARS: usize = 360;
const MAX_NEW_TOKENS: usize = 256;
const EMBED_CACHE_LIMIT: usize = 2000;

type Translator = CtTranslator<SpmPairTokenizer>;

#[derive(Clone, Debug, Default)]
pub struct AiStatus {
    pub state: String, // idle | loading | ready | error
    pub error: Option<String>,
    pub load_ms: u64,
    pub dim: usize,
}

struct Embedder {
    tokenizer: Tokenizer,
    session: Session,
}

struct Inner {
    status: AiStatus,
    embedder: Option<Embedder>,
    translator: Option<Arc<Translator>>,
    pivots: HashMap<String, Arc<Translator>>,
    cache: HashMap<String, Vec<f32>>,
    cache_order: VecDeque<String>,
}

pub struct AiEngine {
    inner: Arc<Mutex<Inner>>,
    loading: Arc<AtomicBool>,
}

fn lock_error() -> String {
    "قفل مدل هوش مصنوعی باز نشد".to_string()
}

fn translation_dir() -> std::path::PathBuf {
    model_cache_dir()
        .join(TRANSLATION_MODEL)
        .join(TRANSLATION_SUBDIR)
}

fn pivot_dir(repo: &str) -> std::path::PathBuf {
    model_cache_dir().join(repo)
}

impl AiEngine {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            inner: Arc::new(Mutex::new(Inner {
                status: AiStatus {
                    state: "idle".into(),
                    dim: 384,
                    ..Default::default()
                },
                embedder: None,
                translator: None,
                pivots: HashMap::new(),
                cache: HashMap::new(),
                cache_order: VecDeque::new(),
            })),
            loading: Arc::new(AtomicBool::new(false)),
        })
    }

    pub fn status(&self) -> AiStatus {
        self.inner
            .lock()
            .map(|inner| inner.status.clone())
            .unwrap_or_default()
    }

    pub fn models_present(&self) -> bool {
        let embed = model_cache_dir()
            .join(EMBEDDING_MODEL)
            .join("onnx/model_quantized.onnx");
        let dir = translation_dir();
        embed.exists()
            && dir.join("model.bin").exists()
            && dir.join("config.json").exists()
            && dir.join("src.spm.model").exists()
            && dir.join("tgt.spm.model").exists()
            && dir.join("source_vocabulary.json").exists()
            && dir.join("target_vocabulary.json").exists()
    }

    pub fn start_loading(self: &Arc<Self>) {
        let current_state = self.status().state;
        if current_state == "ready" || current_state == "loading" {
            return;
        }
        if self.loading.swap(true, Ordering::SeqCst) {
            return;
        }
        if !self.models_present() {
            self.loading.store(false, Ordering::SeqCst);
            if let Ok(mut inner) = self.inner.lock() {
                inner.status.state = "idle".into();
            }
            return;
        }
        if let Ok(mut inner) = self.inner.lock() {
            inner.status.state = "loading".into();
            inner.status.error = None;
        }
        let engine = Arc::clone(self);
        std::thread::Builder::new()
            .name("ai-loader".into())
            .spawn(move || {
                let started = std::time::Instant::now();
                let result = load_models();
                match result {
                    Ok((embedder, translator)) => {
                        if let Ok(mut inner) = engine.inner.lock() {
                            inner.embedder = Some(embedder);
                            inner.translator = Some(Arc::new(translator));
                            inner.status.state = "ready".into();
                            inner.status.load_ms = started.elapsed().as_millis() as u64;
                            inner.status.error = None;
                        }
                    }
                    Err(error) => {
                        if let Ok(mut inner) = engine.inner.lock() {
                            inner.status.state = "error".into();
                            inner.status.error = Some(error);
                        }
                    }
                }
                engine.loading.store(false, Ordering::SeqCst);
            })
            .ok();
    }

    pub fn embed(&self, texts: &[String]) -> Result<Vec<Vec<f32>>, String> {
        let mut inner = self.inner.lock().map_err(|_| lock_error())?;
        if inner.embedder.is_none() {
            return Err(inner
                .status
                .error
                .clone()
                .unwrap_or_else(|| "مدل معنایی هنوز آماده نیست".into()));
        }
        let mut outputs: Vec<Option<Vec<f32>>> = vec![None; texts.len()];
        let mut pending: Vec<(usize, String)> = Vec::new();
        for (index, text) in texts.iter().enumerate() {
            let normalized = normalize_text(text);
            if let Some(vector) = inner.cache.get(&normalized) {
                outputs[index] = Some(vector.clone());
                if let Some(order) = inner.cache_order.iter().position(|k| k == &normalized) {
                    inner.cache_order.remove(order);
                    inner.cache_order.push_back(normalized);
                }
            } else {
                pending.push((index, normalized));
            }
        }
        if !pending.is_empty() {
            let inputs: Vec<String> = pending.iter().map(|(_, text)| text.clone()).collect();
            let computed = {
                let embedder = inner.embedder.as_mut().unwrap();
                run_embedding(embedder, &inputs)?
            };
            for ((index, text), vector) in pending.into_iter().zip(computed.into_iter()) {
                if inner.cache.len() >= EMBED_CACHE_LIMIT {
                    if let Some(oldest) = inner.cache_order.pop_front() {
                        inner.cache.remove(&oldest);
                    }
                }
                inner.cache.insert(text.clone(), vector.clone());
                inner.cache_order.push_back(text);
                outputs[index] = Some(vector);
            }
        }
        Ok(outputs.into_iter().map(|v| v.unwrap_or_default()).collect())
    }

    /// ترجمهٔ کامل متن به فارسی با حفظ پاراگراف‌ها. `source` مسیر ترجمه را تعیین
    /// می‌کند: انگلیسی مستقیم با IRIS، زبان‌های دیگر از طریق مدل محوری QuickMT
    /// (X→English) و سپس IRIS (English→Persian).
    /// `on_progress(done, total, partial)` پس از هر بخش صدا زده می‌شود.
    pub fn translate(
        &self,
        text: &str,
        source: SourcePlan,
        mut on_progress: impl FnMut(usize, usize, String),
    ) -> Result<String, String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Ok(String::new());
        }
        match source {
            SourcePlan::Persian => return Ok(trimmed.to_string()),
            SourcePlan::Unsupported(name) => {
                return Err(format!(
                    "ترجمهٔ خودکار برای زبان «{name}» هنوز پشتیبانی نمی‌شود؛ متن اصلی در دسترس است."
                ));
            }
            SourcePlan::English | SourcePlan::Pivot(_) => {}
        }
        let chunks = split_description(trimmed);
        if chunks.is_empty() {
            return Ok(String::new());
        }
        let pivot_repo = source.pivot_spec().map(|spec| spec.repo);
        let (translator, pivot) = {
            let mut inner = self.inner.lock().map_err(|_| lock_error())?;
            let translator = inner.translator.clone().ok_or_else(|| {
                inner
                    .status
                    .error
                    .clone()
                    .unwrap_or_else(|| "مدل ترجمه هنوز آماده نیست".into())
            })?;
            let pivot = if let Some(repo) = pivot_repo {
                if !inner.pivots.contains_key(repo) {
                    let dir = pivot_dir(repo);
                    let loaded = load_translator(&dir).map_err(|error| {
                        format!("بارگذاری مدل زبان میانی ناموفق بود: {error}")
                    })?;
                    inner.pivots.insert(repo.to_string(), Arc::new(loaded));
                }
                inner.pivots.get(repo).cloned()
            } else {
                None
            };
            (translator, pivot)
        };
        // قفل موتور در طول ترجمه نگه داشته نمی‌شود تا نخ اصلی (رابط کاربری) و
        // وضعیت مدل‌ها هنگام ترجمهٔ متن‌های طولانی معطل نمانند.
        let total = chunks.len();
        let mut output = String::new();
        for (index, chunk) in chunks.iter().enumerate() {
            let english = if let Some(pivot) = &pivot {
                translate_piece(pivot, &chunk.text)?
            } else {
                chunk.text.clone()
            };
            let translated = translate_piece(&translator, &english)?;
            output.push_str(&translated);
            output.push_str(&chunk.joiner);
            on_progress(
                index + 1,
                total,
                output.trim_end().to_string(),
            );
        }
        Ok(output.trim_end().to_string())
    }

    pub fn translate_cached(&self, text: &str) -> Result<String, String> {
        self.translate(text, SourcePlan::English, |_, _, _| {})
    }
}

fn config_int8() -> CtConfig {
    let threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4)
        .clamp(2, 8);
    CtConfig {
        compute_type: ComputeType::INT8,
        num_threads_per_replica: threads,
        ..Default::default()
    }
}

fn load_translator(dir: &Path) -> Result<Translator, String> {
    let tokenizer = SpmPairTokenizer::from_dir(dir)?;
    CtTranslator::with_tokenizer(dir, tokenizer, &config_int8())
        .map_err(|e| format!("مدل ترجمه بارگذاری نشد: {e}"))
}

fn translate_piece(translator: &Translator, text: &str) -> Result<String, String> {
    let options = TranslationOptions {
        beam_size: 1,
        max_batch_size: 8,
        max_decoding_length: MAX_NEW_TOKENS,
        ..Default::default()
    };
    let results = translator
        .translate_batch(&[text.to_string()], &options, None)
        .map_err(|e| format!("اجرای مدل ترجمه ناموفق بود: {e}"))?;
    let translated = results
        .into_iter()
        .next()
        .map(|(text, _)| text)
        .unwrap_or_default();
    let cleaned = translated.trim().to_string();
    if cleaned.is_empty() {
        return Err("خروجی ترجمه خالی بود".into());
    }
    Ok(cleaned)
}

fn normalize_text(text: &str) -> String {
    let collapsed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.is_empty() {
        "—".to_string()
    } else {
        collapsed
    }
}

fn load_models() -> Result<(Embedder, Translator), String> {
    let root = model_cache_dir();
    let env = ort::init()
        .with_name("libgen-fa")
        .with_telemetry(false)
        .build()
        .map_err(|e| format!("راه‌اندازی ONNX Runtime ناموفق بود: {e}"))?;

    let embed_dir = root.join(EMBEDDING_MODEL);
    let threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4)
        .clamp(2, 8);
    let embedder = Embedder {
        tokenizer: tokenizers::from_file(embed_dir.join("tokenizer.json"))
            .map_err(|e| format!("توکنایزر مدل معنایی بارگذاری نشد: {e}"))?,
        session: Session::builder(&env)
            .map_err(|e| e.to_string())?
            .with_intra_threads(threads)
            .map_err(|e| e.to_string())?
            .commit_from_file(embed_dir.join("onnx/model_quantized.onnx"))
            .map_err(|e| format!("مدل معنایی بارگذاری نشد: {e}"))?,
    };
    let translator = load_translator(&translation_dir())?;
    Ok((embedder, translator))
}

fn encode_ids(
    tokenizer: &Tokenizer,
    text: &str,
    add_specials: bool,
    max_len: usize,
) -> Result<Vec<u32>, String> {
    let options = EncodeOptions::default()
        .with_add_special_tokens(add_specials)
        .without_padding();
    let encodings = tokenizer
        .encode(text, &options)
        .wait()
        .map_err(|e| format!("توکن‌سازی ناموفق بود: {e}"))?;
    let encoding = encodings
        .into_iter()
        .next()
        .ok_or_else(|| "خروجی توکن‌سازی خالی بود".to_string())?;
    let mut ids = encoding.ids().to_vec();
    if ids.len() > max_len {
        ids.truncate(max_len);
    }
    Ok(ids)
}

fn run_embedding(embedder: &mut Embedder, texts: &[String]) -> Result<Vec<Vec<f32>>, String> {
    let mut encoded: Vec<Vec<u32>> = Vec::with_capacity(texts.len());
    for text in texts {
        encoded.push(encode_ids(
            &embedder.tokenizer,
            text,
            true,
            MAX_EMBED_TOKENS,
        )?);
    }
    let batch = encoded.len();
    let seq = encoded.iter().map(Vec::len).max().unwrap_or(1).max(1);
    let mut input_ids = vec![0_i64; batch * seq];
    let mut attention_mask = vec![0_i64; batch * seq];
    let pad_id = embedder.tokenizer.token_to_id("<pad>").unwrap_or(0) as i64;
    for (row, ids) in encoded.iter().enumerate() {
        for (col, id) in ids.iter().enumerate() {
            input_ids[row * seq + col] = *id as i64;
            attention_mask[row * seq + col] = 1;
        }
        for col in ids.len()..seq {
            input_ids[row * seq + col] = pad_id;
        }
    }
    let type_ids = vec![0_i64; batch * seq];
    let ids_tensor =
        Tensor::from_array((vec![batch, seq], input_ids)).map_err(|e| e.to_string())?;
    let mask_tensor = Tensor::from_array((vec![batch, seq], attention_mask))
        .map_err(|e| e.to_string())?;
    let type_tensor =
        Tensor::from_array((vec![batch, seq], type_ids)).map_err(|e| e.to_string())?;
    let outputs = embedder
        .session
        .run(ort::inputs![
            "input_ids" => ids_tensor,
            "attention_mask" => mask_tensor,
            "token_type_ids" => type_tensor
        ])
        .map_err(|e| format!("استنتاج مدل معنایی ناموفق بود: {e}"))?;
    let (shape, data) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| e.to_string())?;
    let dims: Vec<usize> = shape.iter().map(|d| *d as usize).collect();
    if dims.len() != 3 || dims[0] != batch || dims[1] != seq {
        return Err("ابعاد خروجی مدل معنایی نامعتبر بود".into());
    }
    let hidden = dims[2];
    let mut results = Vec::with_capacity(batch);
    for (row, ids) in encoded.iter().enumerate() {
        let len = ids.len().max(1);
        let mut sum = vec![0.0_f32; hidden];
        for col in 0..len {
            let start = (row * seq + col) * hidden;
            for (d, value) in sum.iter_mut().enumerate() {
                *value += data[start + d];
            }
        }
        let norm = sum.iter().map(|v| v * v).sum::<f32>().sqrt().max(1e-12);
        for value in &mut sum {
            *value /= norm;
        }
        results.push(sum);
    }
    Ok(results)
}

struct TextChunk {
    text: String,
    joiner: &'static str,
}

fn split_description(text: &str) -> Vec<TextChunk> {
    let normalized = text.replace("\r\n", "\n").replace('\r', "\n");
    let paragraphs: Vec<String> = normalized
        .split("\n\n")
        .map(|p| p.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|p| !p.is_empty())
        .collect();
    let mut chunks = Vec::new();
    let last_paragraph = paragraphs.len().saturating_sub(1);
    for (pi, paragraph) in paragraphs.iter().enumerate() {
        let pieces = split_paragraph(paragraph);
        let last_piece = pieces.len().saturating_sub(1);
        for (i, piece) in pieces.into_iter().enumerate() {
            let joiner = if i < last_piece {
                " "
            } else if pi < last_paragraph {
                "\n\n"
            } else {
                ""
            };
            chunks.push(TextChunk {
                text: piece,
                joiner,
            });
        }
    }
    chunks
}

fn split_paragraph(paragraph: &str) -> Vec<String> {
    let chars: Vec<char> = paragraph.chars().collect();
    let mut sentences: Vec<String> = Vec::new();
    let mut start = 0usize;
    let mut i = 0usize;
    while i < chars.len() {
        if matches!(chars[i], '.' | '!' | '?' | '؟' | '؛') {
            let mut end = i + 1;
            while end < chars.len()
                && matches!(chars[end], '"' | '\'' | '»' | '”' | '’' | ')' | ']')
            {
                end += 1;
            }
            if end >= chars.len() || chars[end].is_whitespace() {
                let sentence: String = chars[start..end].iter().collect();
                if !sentence.trim().is_empty() {
                    sentences.push(sentence.trim().to_string());
                }
                start = end;
                i = end;
                continue;
            }
        }
        i += 1;
    }
    if start < chars.len() {
        let tail: String = chars[start..].iter().collect();
        if !tail.trim().is_empty() {
            sentences.push(tail.trim().to_string());
        }
    }
    if sentences.is_empty() {
        sentences.push(paragraph.trim().to_string());
    }
    let mut pieces: Vec<String> = Vec::new();
    let mut current = String::new();
    let mut current_len = 0usize;
    for sentence in sentences {
        let len = sentence.chars().count();
        if len > CHUNK_CHARS {
            if !current.is_empty() {
                pieces.push(std::mem::take(&mut current));
                current_len = 0;
            }
            split_long_sentence(&sentence, &mut pieces);
            continue;
        }
        if !current.is_empty() && current_len + 1 + len > CHUNK_CHARS {
            pieces.push(std::mem::take(&mut current));
            current_len = 0;
        }
        if !current.is_empty() {
            current.push(' ');
            current_len += 1;
        }
        current.push_str(&sentence);
        current_len += len;
    }
    if !current.is_empty() {
        pieces.push(current);
    }
    if pieces.is_empty() {
        pieces.push(paragraph.to_string());
    }
    pieces
}

fn split_long_sentence(sentence: &str, pieces: &mut Vec<String>) {
    let words: Vec<&str> = sentence.split_whitespace().collect();
    let mut current = String::new();
    let mut current_len = 0usize;
    for word in words {
        let len = word.chars().count();
        if len > CHUNK_CHARS {
            if !current.is_empty() {
                pieces.push(std::mem::take(&mut current));
                current_len = 0;
            }
            let mut part = String::new();
            let mut part_len = 0usize;
            for ch in word.chars() {
                if part_len >= CHUNK_CHARS {
                    pieces.push(std::mem::take(&mut part));
                    part_len = 0;
                }
                part.push(ch);
                part_len += 1;
            }
            if !part.is_empty() {
                pieces.push(part);
            }
            continue;
        }
        if !current.is_empty() && current_len + 1 + len > CHUNK_CHARS {
            pieces.push(std::mem::take(&mut current));
            current_len = 0;
        }
        if !current.is_empty() {
            current.push(' ');
            current_len += 1;
        }
        current.push_str(word);
        current_len += len;
    }
    if !current.is_empty() {
        pieces.push(current);
    }
}
