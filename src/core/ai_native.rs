use std::collections::{HashMap, VecDeque};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use ort::session::Session;
use ort::value::Tensor;
use tokenizers::{DecodeOptions, EncodeOptions, Tokenizer};

use super::models::{EMBEDDING_MODEL, TRANSLATION_MODEL};
use super::storage::model_cache_dir;

const MAX_EMBED_TOKENS: usize = 256;
const MAX_TRANSLATE_TOKENS: usize = 480;
const CHUNK_CHARS: usize = 420;
const MAX_NEW_TOKENS: usize = 320;
const EMBED_CACHE_LIMIT: usize = 2000;
const LAYERS: usize = 12;
const HEADS: usize = 16;
const HEAD_DIM: usize = 64;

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

struct Translator {
    tokenizer: Tokenizer,
    encoder: Session,
    decoder: Session,
}

struct Inner {
    status: AiStatus,
    embedder: Option<Embedder>,
    translator: Option<Translator>,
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
        let root = model_cache_dir();
        let embed = root.join(EMBEDDING_MODEL).join("onnx/model_quantized.onnx");
        let enc = root
            .join(TRANSLATION_MODEL)
            .join("onnx/encoder_model_quantized.onnx");
        let dec = root
            .join(TRANSLATION_MODEL)
            .join("onnx/decoder_model_merged_quantized.onnx");
        embed.exists() && enc.exists() && dec.exists()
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
                            inner.translator = Some(translator);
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

    /// ترجمهٔ کامل متن به فارسی (بدون برش نهایی). `on_progress(done, total, partial)`
    /// پس از هر بخش صدا زده می‌شود.
    pub fn translate(
        &self,
        text: &str,
        mut on_progress: impl FnMut(usize, usize, String),
    ) -> Result<String, String> {
        let trimmed = text.trim();
        if trimmed.is_empty() {
            return Ok(String::new());
        }
        let chunks = split_chunks(trimmed);
        if chunks.is_empty() {
            return Ok(String::new());
        }
        let mut inner = self.inner.lock().map_err(|_| lock_error())?;
        if inner.translator.is_none() {
            return Err(inner
                .status
                .error
                .clone()
                .unwrap_or_else(|| "مدل ترجمه هنوز آماده نیست".into()));
        }
        let total = chunks.len();
        let mut translated_parts = Vec::with_capacity(total);
        for (index, chunk) in chunks.iter().enumerate() {
            let result = {
                let translator = inner.translator.as_mut().unwrap();
                translate_chunk(translator, chunk, "eng_Latn", "pes_Arab")?
            };
            translated_parts.push(result);
            on_progress(index + 1, total, translated_parts.join(" "));
        }
        Ok(translated_parts.join(" "))
    }

    pub fn translate_cached(&self, text: &str) -> Result<String, String> {
        self.translate(text, |_, _, _| {})
    }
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
    let embedder = Embedder {
        tokenizer: tokenizers::from_file(embed_dir.join("tokenizer.json"))
            .map_err(|e| format!("توکنایزر مدل معنایی بارگذاری نشد: {e}"))?,
        session: Session::builder(&env)
            .map_err(|e| e.to_string())?
            .with_intra_threads(4)
            .map_err(|e| e.to_string())?
            .commit_from_file(embed_dir.join("onnx/model_quantized.onnx"))
            .map_err(|e| format!("مدل معنایی بارگذاری نشد: {e}"))?,
    };

    let trans_dir = root.join(TRANSLATION_MODEL);
    let translator = Translator {
        tokenizer: tokenizers::from_file(trans_dir.join("tokenizer.json"))
            .map_err(|e| format!("توکنایزر مدل ترجمه بارگذاری نشد: {e}"))?,
        encoder: Session::builder(&env)
            .map_err(|e| e.to_string())?
            .with_intra_threads(4)
            .map_err(|e| e.to_string())?
            .commit_from_file(trans_dir.join("onnx/encoder_model_quantized.onnx"))
            .map_err(|e| format!("انکودر ترجمه بارگذاری نشد: {e}"))?,
        decoder: Session::builder(&env)
            .map_err(|e| e.to_string())?
            .with_intra_threads(4)
            .map_err(|e| e.to_string())?
            .commit_from_file(trans_dir.join("onnx/decoder_model_merged_quantized.onnx"))
            .map_err(|e| format!("دیکودر ترجمه بارگذاری نشد: {e}"))?,
    };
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

fn split_chunks(text: &str) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut chunks = Vec::new();
    let mut start = 0;
    while start < chars.len() {
        let remaining = chars.len() - start;
        let take = remaining.min(CHUNK_CHARS);
        let mut end = start + take;
        if end < chars.len() {
            let slice: String = chars[start..end].iter().collect();
            if let Some(position) =
                slice.rfind(|c: char| matches!(c, '.' | '!' | '?' | '؛' | '،' | ' '))
            {
                if position > CHUNK_CHARS / 2 {
                    end = start + slice[..position].chars().count() + 1;
                }
            }
        }
        let current: String = chars[start..end].iter().collect();
        let trimmed = current.trim();
        if !trimmed.is_empty() {
            chunks.push(trimmed.to_string());
        }
        start = end;
        while start < chars.len() && chars[start].is_whitespace() {
            start += 1;
        }
    }
    chunks
}

fn translate_chunk(
    translator: &mut Translator,
    text: &str,
    source_lang: &str,
    target_lang: &str,
) -> Result<String, String> {
    let token_ids = encode_ids(&translator.tokenizer, text, false, MAX_TRANSLATE_TOKENS)?;
    let source_id = translator
        .tokenizer
        .token_to_id(source_lang)
        .ok_or_else(|| format!("کد زبان مبدأ پیدا نشد: {source_lang}"))? as i64;
    let target_id = translator
        .tokenizer
        .token_to_id(target_lang)
        .ok_or_else(|| format!("کد زبان مقصد پیدا نشد: {target_lang}"))? as i64;

    let mut encoder_ids: Vec<i64> = Vec::with_capacity(token_ids.len() + 2);
    encoder_ids.push(source_id);
    encoder_ids.extend(token_ids.iter().map(|id| *id as i64));
    encoder_ids.push(2); // </s>
    let seq_len = encoder_ids.len();
    let attention = vec![1_i64; seq_len];

    let encoder_ids_tensor = Tensor::from_array((vec![1_usize, seq_len], encoder_ids))
        .map_err(|e| e.to_string())?;
    let attention_tensor = Tensor::from_array((vec![1_usize, seq_len], attention.clone()))
        .map_err(|e| e.to_string())?;
    let encoder_outputs = translator
        .encoder
        .run(ort::inputs![
            "input_ids" => encoder_ids_tensor,
            "attention_mask" => attention_tensor
        ])
        .map_err(|e| format!("اجرای انکودر ترجمه ناموفق بود: {e}"))?;
    let (hidden_shape, hidden_data) = encoder_outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|e| e.to_string())?;
    let hidden_dims: Vec<usize> = hidden_shape.iter().map(|v| *v as usize).collect();
    let encoder_hidden = Tensor::from_array((hidden_dims, hidden_data.to_vec()))
        .map_err(|e| e.to_string())?;
    let encoder_mask_tensor = Tensor::from_array((vec![1_usize, seq_len], attention))
        .map_err(|e| e.to_string())?;

    let mut generated: Vec<i64> = Vec::new();
    let mut past: Vec<Tensor<f32>> = Vec::new();
    let mut current_ids: Vec<i64> = vec![2, target_id];
    let mut use_cache = false;

    for _step in 0..MAX_NEW_TOKENS {
        let ids_tensor =
            Tensor::from_array((vec![1_usize, current_ids.len()], current_ids.clone()))
                .map_err(|e| e.to_string())?;
        let mut feeds: Vec<(String, ort::session::SessionInputValue<'_>)> =
            Vec::with_capacity(4 + LAYERS * 4 + 1);
        feeds.push((
            "encoder_attention_mask".to_string(),
            encoder_mask_tensor.view().into(),
        ));
        feeds.push(("input_ids".to_string(), ids_tensor.into()));
        let hidden_view = encoder_hidden.view();
        feeds.push(("encoder_hidden_states".to_string(), hidden_view.into()));
        let branch = Tensor::from_array((vec![1_usize], vec![use_cache]))
            .map_err(|e| e.to_string())?;
        let mut past_index = 0_usize;
        for layer in 0..LAYERS {
            for suffix in [
                "decoder.key",
                "decoder.value",
                "encoder.key",
                "encoder.value",
            ] {
                let name = format!("past_key_values.{layer}.{suffix}");
                if use_cache {
                    let tensor = past
                        .get(past_index)
                        .ok_or_else(|| "کش دیکودر ترجمه ناقص بود".to_string())?;
                    feeds.push((name, tensor.view().into()));
                } else {
                    let tensor = Tensor::from_array((
                        vec![1_usize, HEADS, 0, HEAD_DIM],
                        vec![0.0_f32; 0],
                    ))
                    .map_err(|e| e.to_string())?;
                    feeds.push((name, tensor.into()));
                }
                past_index += 1;
            }
        }
        feeds.push(("use_cache_branch".to_string(), branch.into()));

        let outputs = translator
            .decoder
            .run(feeds)
            .map_err(|e| format!("اجرای دیکودر ترجمه ناموفق بود: {e}"))?;
        let (logit_shape, logit_data) = outputs["logits"]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let logit_dims: Vec<usize> = logit_shape.iter().map(|d| *d as usize).collect();
        if logit_dims.len() != 3 {
            return Err("ابعاد خروجی دیکودر نامعتبر بود".into());
        }
        let vocab = logit_dims[2];
        let positions = logit_dims[1];
        let last_start = positions.saturating_sub(1) * vocab;
        let mut best_id = 0_usize;
        let mut best_value = f32::NEG_INFINITY;
        for (index, value) in logit_data[last_start..last_start + vocab]
            .iter()
            .enumerate()
        {
            if *value > best_value {
                best_value = *value;
                best_id = index;
            }
        }
        if best_id as i64 == 2 {
            break;
        }
        generated.push(best_id as i64);

        // جمع‌آوری present.* برای گام بعد؛ در حالت کش، خروجی‌های encoder خالی‌اند و
        // باید مقادیر قبلی encoder حفظ شوند.
        let had_cache = use_cache;
        let mut old_iter = std::mem::take(&mut past).into_iter();
        let mut next_past = Vec::with_capacity(LAYERS * 4);
        for layer in 0..LAYERS {
            for suffix in ["decoder.key", "decoder.value", "encoder.key", "encoder.value"] {
                let old = old_iter.next();
                if had_cache && suffix.starts_with("encoder") {
                    if let Some(tensor) = old {
                        next_past.push(tensor);
                        continue;
                    }
                }
                let name = format!("present.{layer}.{suffix}");
                let (shape, data) = outputs[name.as_str()]
                    .try_extract_tensor::<f32>()
                    .map_err(|e| e.to_string())?;
                let dims: Vec<usize> = shape.iter().map(|v| *v as usize).collect();
                let tensor =
                    Tensor::from_array((dims, data.to_vec())).map_err(|e| e.to_string())?;
                next_past.push(tensor);
            }
        }
        drop(old_iter);
        past = next_past;
        use_cache = true;
        current_ids = vec![best_id as i64];
    }

    if generated.is_empty() {
        return Ok(String::new());
    }
    let ids: Vec<u32> = generated.into_iter().map(|id| id as u32).collect();
    let decoded = translator
        .tokenizer
        .decode(&ids, &DecodeOptions::default())
        .map_err(|e| format!("دیکود خروجی ترجمه ناموفق بود: {e}"))?;
    Ok(decoded.split_whitespace().collect::<Vec<_>>().join(" "))
}
