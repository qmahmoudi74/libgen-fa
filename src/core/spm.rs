//! تبدیل مستقیم مدل SentencePiece (`.spm.model`) به توکنایزر `tokenizers` و
//! آداپتور CTranslate2.
//!
//! این کار وابستگی C++ `sentencepiece` (و protobuf تکراری با ONNX Runtime) را حذف
//! می‌کند؛ مدل‌های IRIS و QuickMT همگی SentencePiece Unigram هستند و فایل
//! `.spm.model` آن‌ها در زمان بارگذاری به JSON استاندارد tokenizers تبدیل می‌شود.

use anyhow::{Result, anyhow};
use serde_json::{Value, json};
use tokenizers::{DecodeOptions, EncodeOptions, Tokenizer};

struct Piece {
    text: String,
    score: f32,
    kind: u64,
}

struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn new(data: &'a [u8]) -> Self {
        Self { data, pos: 0 }
    }

    fn eof(&self) -> bool {
        self.pos >= self.data.len()
    }

    fn varint(&mut self) -> Result<u64, String> {
        let mut value = 0_u64;
        let mut shift = 0_u32;
        loop {
            if self.pos >= self.data.len() {
                return Err("پروتوباف SentencePiece ناقص است".into());
            }
            let byte = self.data[self.pos];
            self.pos += 1;
            value |= ((byte & 0x7f) as u64) << shift;
            if byte & 0x80 == 0 {
                return Ok(value);
            }
            shift += 7;
            if shift >= 64 {
                return Err("عدد varint نامعتبر در مدل SentencePiece".into());
            }
        }
    }

    fn bytes(&mut self) -> Result<&'a [u8], String> {
        let len = self.varint()? as usize;
        if self.pos + len > self.data.len() {
            return Err("طول فیلد پروتوباف نامعتبر است".into());
        }
        let slice = &self.data[self.pos..self.pos + len];
        self.pos += len;
        Ok(slice)
    }

    fn skip(&mut self, wire: u64) -> Result<(), String> {
        match wire {
            0 => {
                self.varint()?;
            }
            1 => {
                if self.pos + 8 > self.data.len() {
                    return Err("فیلد ۶۴بیتی ناقص است".into());
                }
                self.pos += 8;
            }
            2 => {
                self.bytes()?;
            }
            5 => {
                if self.pos + 4 > self.data.len() {
                    return Err("فیلد ۳۲بیتی ناقص است".into());
                }
                self.pos += 4;
            }
            _ => return Err("نوع فیلد پروتوباف پشتیبانی نمی‌شود".into()),
        }
        Ok(())
    }
}

fn parse_piece(data: &[u8]) -> Result<Piece, String> {
    let mut reader = Reader::new(data);
    let mut text = String::new();
    let mut score = 0.0_f32;
    let mut kind = 1_u64;
    while !reader.eof() {
        let key = reader.varint()?;
        let field = key >> 3;
        let wire = key & 7;
        match (field, wire) {
            (1, 2) => {
                let raw = reader.bytes()?;
                text = String::from_utf8(raw.to_vec())
                    .map_err(|_| "متن قطعهٔ SentencePiece معتبر نیست".to_string())?;
            }
            (2, 5) => {
                if reader.pos + 4 > reader.data.len() {
                    return Err("امتیاز قطعه ناقص است".into());
                }
                let bytes = [
                    reader.data[reader.pos],
                    reader.data[reader.pos + 1],
                    reader.data[reader.pos + 2],
                    reader.data[reader.pos + 3],
                ];
                reader.pos += 4;
                score = f32::from_le_bytes(bytes);
            }
            (3, 0) => {
                kind = reader.varint()?;
            }
            _ => reader.skip(wire)?,
        }
    }
    Ok(Piece { text, score, kind })
}

fn parse_normalizer(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut reader = Reader::new(data);
    let mut charsmap = Vec::new();
    while !reader.eof() {
        let key = reader.varint()?;
        let field = key >> 3;
        let wire = key & 7;
        if field == 2 && wire == 2 {
            charsmap = reader.bytes()?.to_vec();
        } else {
            reader.skip(wire)?;
        }
    }
    Ok(charsmap)
}

fn parse_trainer(data: &[u8]) -> Result<bool, String> {
    let mut reader = Reader::new(data);
    let mut byte_fallback = false;
    while !reader.eof() {
        let key = reader.varint()?;
        let field = key >> 3;
        let wire = key & 7;
        if field == 35 && wire == 0 {
            byte_fallback = reader.varint()? != 0;
        } else {
            reader.skip(wire)?;
        }
    }
    Ok(byte_fallback)
}

struct SpmModel {
    pieces: Vec<Piece>,
    charsmap: Vec<u8>,
    byte_fallback: bool,
}

fn parse_model(data: &[u8]) -> Result<SpmModel, String> {
    let mut reader = Reader::new(data);
    let mut pieces = Vec::new();
    let mut charsmap = Vec::new();
    let mut byte_fallback = false;
    while !reader.eof() {
        let key = reader.varint()?;
        let field = key >> 3;
        let wire = key & 7;
        match (field, wire) {
            (1, 2) => pieces.push(parse_piece(reader.bytes()?)?),
            (2, 2) => byte_fallback = parse_trainer(reader.bytes()?)?,
            (3, 2) => charsmap = parse_normalizer(reader.bytes()?)?,
            _ => reader.skip(wire)?,
        }
    }
    if pieces.is_empty() {
        return Err("مدل SentencePiece هیچ قطعه‌ای ندارد".into());
    }
    let has_byte_pieces =
        pieces.iter().any(|p| p.text == "<0x00>") && pieces.iter().any(|p| p.text == "<0xFF>");
    Ok(SpmModel {
        pieces,
        charsmap,
        byte_fallback: byte_fallback || has_byte_pieces,
    })
}

fn base64_encode(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn tokenizer_json(model: &SpmModel) -> Result<String, String> {
    let unk_id = model
        .pieces
        .iter()
        .position(|p| p.kind == 2)
        .or_else(|| model.pieces.iter().position(|p| p.text == "<unk>"))
        .unwrap_or(0);
    let vocab: Vec<Value> = model
        .pieces
        .iter()
        .map(|p| json!([p.text, p.score]))
        .collect();
    let added: Vec<Value> = model
        .pieces
        .iter()
        .enumerate()
        .filter(|(_, p)| matches!(p.kind, 2 | 3 | 4))
        .map(|(id, p)| {
            json!({
                "id": id,
                "content": p.text,
                "single_word": false,
                "lstrip": false,
                "rstrip": false,
                "normalized": false,
                "special": p.kind == 3,
            })
        })
        .collect();
    let value = json!({
        "version": "1.0",
        "truncation": null,
        "padding": null,
        "added_tokens": added,
        "normalizer": {
            "type": "Precompiled",
            "precompiled_charsmap": base64_encode(&model.charsmap),
        },
        "pre_tokenizer": {
            "type": "Metaspace",
            "replacement": "▁",
            "add_prefix_space": true,
            "prepend_scheme": "always",
        },
        "post_processor": null,
        "decoder": {
            "type": "Metaspace",
            "replacement": "▁",
            "add_prefix_space": true,
            "prepend_scheme": "always",
        },
        "model": {
            "type": "Unigram",
            "unk_id": unk_id,
            "vocab": vocab,
            "byte_fallback": model.byte_fallback,
        },
    });
    serde_json::to_string(&value).map_err(|e| e.to_string())
}

fn load_tokenizer(path: &std::path::Path) -> Result<Tokenizer, String> {
    let bytes = std::fs::read(path)
        .map_err(|e| format!("فایل توکنایزر {} خوانده نشد: {e}", path.display()))?;
    let model = parse_model(&bytes)?;
    let json = tokenizer_json(&model)?;
    tokenizers::from_str(&json)
        .map_err(|e| format!("ساخت توکنایزر از مدل SentencePiece ناموفق بود: {e}"))
}

/// جفت توکنایزر مبدأ/مقصد برای CTranslate2 با استفاده از `tokenizers`.
pub struct SpmPairTokenizer {
    source: Tokenizer,
    target: Tokenizer,
}

impl SpmPairTokenizer {
    pub fn from_dir(dir: &std::path::Path) -> Result<Self, String> {
        let source = load_tokenizer(&dir.join("src.spm.model"))?;
        let target = load_tokenizer(&dir.join("tgt.spm.model"))?;
        Ok(Self { source, target })
    }
}

impl ct2rs::Tokenizer for SpmPairTokenizer {
    fn encode(&self, input: &str) -> Result<Vec<String>> {
        let options = EncodeOptions::default()
            .with_add_special_tokens(false)
            .without_padding();
        let encodings = self
            .source
            .encode(input, &options)
            .wait()
            .map_err(|e| anyhow!("توکن‌سازی متن ناموفق بود: {e}"))?;
        let encoding = encodings
            .into_iter()
            .next()
            .ok_or_else(|| anyhow!("خروجی توکن‌سازی خالی بود"))?;
        let mut tokens: Vec<String> = encoding
            .ids()
            .iter()
            .filter_map(|id| self.source.id_to_token(*id))
            .collect();
        tokens.push("</s>".to_string());
        Ok(tokens)
    }

    fn decode(&self, tokens: Vec<String>) -> Result<String> {
        let ids: Vec<u32> = tokens
            .iter()
            .filter(|token| {
                !matches!(
                    token.as_str(),
                    "</s>" | "<s>" | "<pad>" | "<unk>" | "<blank>"
                )
            })
            .filter_map(|token| self.target.token_to_id(token))
            .collect();
        self.target
            .decode(&ids, &DecodeOptions::default())
            .map_err(|e| anyhow!("بازسازی متن ترجمه ناموفق بود: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_matches_known_values() {
        assert_eq!(base64_encode(b"Man"), "TWFu");
        assert_eq!(base64_encode(b"Ma"), "TWE=");
        assert_eq!(base64_encode(b"M"), "TQ==");
    }
}
