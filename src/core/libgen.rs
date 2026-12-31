use regex::Regex;
use scraper::{Html, Selector};
use serde_json::Value;
use std::sync::Arc;

use super::format::{clean, cover_bucket_from_id, format_bytes, language_name, valid_year};
use super::http::{encode_query, HttpCore};
use super::types::{Book, DownloadInfo, LatestBook, Mirror, SearchQuery, SearchResult};

fn re(pattern: &str) -> Regex {
    Regex::new(pattern).expect("regex معتبر نیست")
}

fn extract_meta_badges(cell: &scraper::ElementRef<'_>) -> (Vec<String>, Option<String>, Option<String>, Option<String>) {
    let badge_sel = Selector::parse(".badge").unwrap();
    let badges: Vec<String> = cell
        .select(&badge_sel)
        .map(|b| clean(&b.text().collect::<Vec<_>>().join(" ")))
        .filter(|b| !b.is_empty())
        .collect();
    let secondary = badges.iter().find(|b| {
        let lower = b.to_lowercase();
        lower.starts_with('l') || lower.starts_with('c') || lower.starts_with('m')
            || lower.starts_with('a') || lower.starts_with('f') || lower.starts_with('s')
            || lower.starts_with('r')
    });
    let topic = secondary
        .and_then(|b| b.split_whitespace().next())
        .map(|s| s.to_string());
    let libgen_id = secondary.and_then(|b| {
        re(r"(\d{3,})")
            .captures(b)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())
    });
    let kind = badges
        .iter()
        .find(|b| b.len() <= 4 && b.chars().all(|c| c.is_ascii_alphabetic()))
        .cloned();
    (badges, topic, libgen_id, kind)
}

fn parse_search(html: &str, query: &SearchQuery) -> SearchResult {
    let doc = Html::parse_document(html);
    let mut counts = Vec::new();
    let tab_sel = Selector::parse("ul.nav-tabs li a.nav-link").unwrap();
    let badge_sel = Selector::parse(".badge").unwrap();
    for anchor in doc.select(&tab_sel) {
        let href = anchor.value().attr("href").unwrap_or("");
        if !href.contains("index.php") {
            continue;
        }
        let tab = re(r"curtab=([fespaw])")
            .captures(href)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string());
        if let Some(tab) = tab {
            let badge_text = anchor
                .select(&badge_sel)
                .next()
                .map(|b| b.text().collect::<String>())
                .unwrap_or_default();
            let digits: String = badge_text.chars().filter(|c| c.is_ascii_digit()).collect();
            if let Ok(number) = digits.parse::<u32>() {
                counts.push((tab, number));
            }
        }
    }
    let paginator = re(r#"new Paginator\("[^"]+",\s*(\d+),\s*(\d+),\s*(\d+)"#)
        .captures(html)
        .map(|c| {
            (
                c.get(1).and_then(|m| m.as_str().parse::<u32>().ok()).unwrap_or(1),
                c.get(2).and_then(|m| m.as_str().parse::<u32>().ok()).unwrap_or(25),
            )
        });
    let pages = paginator.map(|(pages, _)| pages).unwrap_or(1);
    let row_sel = Selector::parse("#tablelibgen tbody tr").unwrap();
    let td_sel = Selector::parse("td").unwrap();
    let a_sel = Selector::parse("a").unwrap();
    let mut items = Vec::new();
    for row in doc.select(&row_sel) {
        let mut cells: Vec<scraper::ElementRef> = row.select(&td_sel).collect();
        while let Some(first) = cells.first() {
            let text = clean(&first.text().collect::<Vec<_>>().join(" "));
            if text.is_empty() && first.select(&a_sel).next().is_none() {
                cells.remove(0);
            } else {
                break;
            }
        }
        if cells.is_empty() {
            continue;
        }
        let cell_text = |index: usize| -> String {
            cells
                .get(index)
                .map(|c| clean(&c.text().collect::<Vec<_>>().join(" ")))
                .unwrap_or_default()
        };
        let tab = query.curtab.as_str();
        if tab == "f" || tab == "e" {
            let first = &cells[0];
            let title_sel = Selector::parse(r#"a[href*="edition.php?id="]"#).unwrap();
            let main_link = first.select(&title_sel).next();
            let title = main_link
                .map(|a| clean(&a.text().collect::<Vec<_>>().join(" ")))
                .unwrap_or_default();
            let tooltip = main_link
                .and_then(|a| a.value().attr("title"))
                .or_else(|| {
                    first
                        .select(&Selector::parse(r#"a[data-toggle="tooltip"]"#).unwrap())
                        .next()
                        .and_then(|a| a.value().attr("title"))
                })
                .unwrap_or("");
            let tooltip_id = re(r"ID:\s*(\d+)")
                .captures(tooltip)
                .and_then(|c| c.get(1))
                .map(|m| m.as_str().to_string());
            let (_badges, _topic, libgen_id, _kind) = extract_meta_badges(first);
            let series = first
                .select(&Selector::parse("b").unwrap())
                .next()
                .map(|b| clean(&b.text().collect::<Vec<_>>().join(" ")))
                .filter(|s| !s.is_empty());
            let isbn = first
                .select(&Selector::parse(r#"font[color="green"]"#).unwrap())
                .next()
                .map(|f| clean(&f.text().collect::<Vec<_>>().join(" ")))
                .filter(|s| !s.is_empty());
            let edition_id = main_link.and_then(|a| {
                a.value()
                    .attr("href")
                    .and_then(|h| re(r"edition\.php\?id=(\d+)").captures(h))
                    .and_then(|c| c.get(1))
                    .map(|m| m.as_str().to_string())
            });
            let size_link = cells
                .get(6)
                .and_then(|c| c.select(&Selector::parse(r#"a[href*="file.php?id="]"#).unwrap()).next());
            let file_id = size_link
                .and_then(|a| a.value().attr("href"))
                .and_then(|h| re(r"file\.php\?id=(\d+)").captures(h))
                .and_then(|c| c.get(1))
                .map(|m| m.as_str().to_string())
                .or_else(|| tooltip_id.clone());
            let size = size_link
                .map(|a| clean(&a.text().collect::<Vec<_>>().join(" ")))
                .filter(|s| !s.is_empty());
            let mirror_cell = cells.get(8);
            let mut mirrors = Vec::new();
            let mut md5 = String::new();
            if let Some(cell) = mirror_cell {
                for anchor in cell.select(&a_sel) {
                    let href = anchor.value().attr("href").unwrap_or("");
                    if md5.is_empty() {
                        if let Some(caps) = re(r"ads\.php\?md5=([a-f0-9]{32})").captures(href) {
                            if let Some(m) = caps.get(1) {
                                md5 = m.as_str().to_string();
                            }
                        }
                    }
                    if !href.is_empty() && !href.starts_with("/ads.php") {
                        let label = clean(&anchor.text().collect::<Vec<_>>().join(" "));
                        mirrors.push(Mirror {
                            label: if label.is_empty() {
                                anchor.value().attr("title").unwrap_or("آینه").to_string()
                            } else {
                                label
                            },
                            href: href.to_string(),
                        });
                    }
                }
            }
            let id = if tab == "f" {
                file_id.clone().or_else(|| edition_id.clone()).or(tooltip_id).unwrap_or_default()
            } else {
                edition_id.clone().or(file_id.clone()).or(tooltip_id).unwrap_or_default()
            };
            if id.is_empty() {
                continue;
            }
            let authors = cell_text(1);
            let cover_bucket = libgen_id
                .as_deref()
                .map(cover_bucket_from_id)
                .unwrap_or(0);
            items.push(Book {
                kind: tab.to_string(),
                id,
                title: if title.is_empty() { "بدون عنوان".into() } else { title },
                subtitle: String::new(),
                authors: if authors.is_empty() { String::new() } else { authors },
                publisher: cell_text(2),
                year: valid_year(&cell_text(3)),
                language: cell_text(if tab == "f" { 4 } else { 5 }),
                pages: cell_text(if tab == "f" { 5 } else { 4 }),
                size: size.unwrap_or_default(),
                extension: if tab == "f" { cell_text(7) } else { String::new() },
                isbn: isbn.unwrap_or_default(),
                md5,
                series: series.unwrap_or_default(),
                file_id: file_id.unwrap_or_default(),
                edition_id: edition_id.unwrap_or_default(),
                cover_bucket,
                description: String::new(),
                tags: String::new(),
                toc: String::new(),
                download_url: None,
                mirrors,
                detail_loaded: false,
                ..Default::default()
            });
        } else {
            // author / series / publisher / work
            let first = &cells[0];
            let anchor_sel = Selector::parse("a[href]").unwrap();
            let anchors: Vec<_> = first.select(&anchor_sel).collect();
            let main = anchors
                .iter()
                .find(|a| {
                    let href = a.value().attr("href").unwrap_or("");
                    href.contains("author.php")
                        || href.contains("series.php")
                        || href.contains("publisher.php")
                        || href.contains("work.php")
                })
                .or_else(|| anchors.first());
            let Some(main) = main else { continue };
            let href = main.value().attr("href").unwrap_or("");
            let (kind, file) = if href.contains("author.php") {
                ("a", "author")
            } else if href.contains("series.php") {
                ("s", "series")
            } else if href.contains("publisher.php") {
                ("p", "publisher")
            } else if href.contains("work.php") {
                ("w", "work")
            } else {
                (tab, "work")
            };
            let id = re(&format!(r"{file}\.php\?id=(\d+)"))
                .captures(href)
                .and_then(|c| c.get(1))
                .map(|m| m.as_str().to_string())
                .unwrap_or_default();
            if id.is_empty() {
                continue;
            }
            let title = clean(&main.text().collect::<Vec<_>>().join(" "));
            items.push(Book {
                kind: kind.to_string(),
                id,
                title: if title.is_empty() { cell_text(0) } else { title },
                subtitle: cell_text(1),
                authors: if kind == "w" { cell_text(1) } else { String::new() },
                series: if kind == "w" { cell_text(2) } else { String::new() },
                year: if kind == "w" { valid_year(&cell_text(3)) } else { String::new() },
                language: if kind == "w" {
                    cell_text(4)
                } else if kind == "s" {
                    cell_text(3)
                } else {
                    String::new()
                },
                publisher: if kind == "s" { cell_text(2) } else { String::new() },
                ..Default::default()
            });
        }
    }
    let total = counts
        .iter()
        .find(|(tab, _)| tab == &query.curtab)
        .map(|(_, n)| *n)
        .unwrap_or(items.len() as u32);
    SearchResult {
        query: query.req.clone(),
        tab: query.curtab.clone(),
        page: query.page,
        total,
        pages,
        items,
        counts,
    }
}

pub fn search(core: &Arc<HttpCore>, query: &SearchQuery) -> Result<SearchResult, String> {
    let req = query.req.trim();
    if req.is_empty() {
        return Err("عبارت جست‌وجو را وارد کن".into());
    }
    if req.chars().count() > 300 {
        return Err("عبارت جست‌وجو خیلی طولانی است".into());
    }
    let mut qualifiers: Vec<String> = Vec::new();
    if !query.lang.is_empty() && !req.to_lowercase().contains("lang:") {
        qualifiers.push(format!("lang:{}", query.lang));
    }
    if query.curtab == "f" && !query.ext.is_empty() && !req.to_lowercase().contains("ext:") {
        qualifiers.push(format!("ext:{}", query.ext));
    }
    if !query.year.is_empty() && !req.to_lowercase().contains("year:") {
        qualifiers.push(format!("year:{}", query.year));
    }
    if query.curtab == "f" && !query.fsize.is_empty() && !req.to_lowercase().contains("fsize") {
        qualifiers.push(format!("fsize{}", query.fsize));
    }
    if !query.author.is_empty() && !req.to_lowercase().contains("author:") {
        qualifiers.push(format!("author:\"{}\"", query.author.replace('"', "")));
    }
    if !query.publisher.is_empty() && !req.to_lowercase().contains("publisher:") {
        qualifiers.push(format!("publisher:\"{}\"", query.publisher.replace('"', "")));
    }
    let upstream_req = if qualifiers.is_empty() {
        req.to_string()
    } else {
        format!("{req} {}", qualifiers.join(" "))
    };
    let gmode = query.gmode || !qualifiers.is_empty();
    let mut params: Vec<(&str, String)> = vec![
        ("req", upstream_req),
        ("curtab", query.curtab.clone()),
    ];
    if query.page > 1 {
        params.push(("page", query.page.to_string()));
    }
    for column in ["t", "a", "s", "y", "p", "i"] {
        params.push(("columns[]", column.to_string()));
    }
    for object in ["a", "s", "p", "e", "f", "w"] {
        params.push(("objects[]", object.to_string()));
    }
    for topic in ["l", "c", "m", "a", "s", "f", "r"] {
        params.push(("topics[]", topic.to_string()));
    }
    if !query.order.is_empty() {
        params.push(("order", query.order.clone()));
    }
    if !query.ordermode.is_empty() {
        params.push(("ordermode", query.ordermode.clone()));
    }
    if gmode {
        params.push(("gmode", "on".into()));
    }
    let relative = format!("/index.php?{}", encode_query(&params));
    let html = core.get_text(&relative, 300, None)?;
    let mut result = parse_search(&html, query);
    if result.pages == 0 {
        result.pages = 1;
    }
    Ok(result)
}

fn decode_xml_entities(raw: &str) -> String {
    let mut text = raw
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&");
    // موجودیت‌های عددی مانند &#039; یا &#8217;
    if text.contains("&#") {
        let re_num = re(r"&#(x?[0-9a-fA-F]+);");
        text = re_num
            .replace_all(&text, |caps: &regex::Captures| {
                let raw = caps.get(1).map(|m| m.as_str()).unwrap_or("");
                let code = if let Some(hex) = raw.strip_prefix('x').or_else(|| raw.strip_prefix('X')) {
                    u32::from_str_radix(hex, 16).ok()
                } else {
                    raw.parse::<u32>().ok()
                };
                code.and_then(char::from_u32)
                    .map(|c| c.to_string())
                    .unwrap_or_else(|| raw.to_string())
            })
            .into_owned();
    }
    text
}

fn parse_rss_items(xml: &str) -> Vec<LatestBook> {
    let item_re = re(r"(?s)<item>(.*?)</item>");
    let title_re = re(r"(?s)<title>(.*?)</title>");
    let guid_re = re(r"(?s)<guid[^>]*>(.*?)</guid>");
    let link_re = re(r"(?s)<link>(.*?)</link>");
    let desc_re = re(r"(?s)<description>(.*?)</description>");
    let td_re = re(r"(?is)<td[^>]*>(.*?)</td>");
    let tag_re = re(r"(?s)<[^>]+>");
    let mut books = Vec::new();
    for caps in item_re.captures_iter(xml) {
        let Some(item) = caps.get(1) else { continue };
        let item = item.as_str();
        let get_tag = |regex: &Regex| -> String {
            regex
                .captures(item)
                .and_then(|c| c.get(1))
                .map(|m| clean(&decode_xml_entities(m.as_str())))
                .unwrap_or_default()
        };
        let title = get_tag(&title_re);
        let guid = get_tag(&guid_re);
        let link = get_tag(&link_re);
        let raw_desc = desc_re
            .captures(item)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().trim().to_string())
            .unwrap_or_default();
        let desc_html = decode_xml_entities(&raw_desc);
        let desc = if desc_html.contains('<') {
            desc_html
        } else {
            decode_xml_entities(&raw_desc)
        };
        let mut meta: std::collections::HashMap<String, String> = std::collections::HashMap::new();
        let cells: Vec<String> = td_re
            .captures_iter(&desc)
            .filter_map(|c| c.get(1))
            .map(|m| clean(&decode_xml_entities(&tag_re.replace_all(m.as_str(), " "))))
            .collect();
        for pair in cells.chunks(2) {
            if pair.len() == 2 {
                let key = pair[0].trim_end_matches(':').trim().to_lowercase();
                if !key.is_empty() && !pair[1].is_empty() {
                    meta.insert(key, pair[1].clone());
                }
            }
        }
        let cover_src = re(r#"(?i)<img[^>]+src=["']([^"']+)["']"#)
            .captures(&desc)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default();
        let md5 = if guid.len() == 32 {
            guid.clone()
        } else {
            re(r"([a-f0-9]{32})\.jpg")
                .captures(&cover_src)
                .and_then(|c| c.get(1))
                .map(|m| m.as_str().to_string())
                .unwrap_or_default()
        };
        let id = re(r"id=(\d+)")
            .captures(&link)
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default();
        let bucket = re(r"/covers/(\d+)/")
            .captures(&cover_src)
            .and_then(|c| c.get(1))
            .and_then(|m| m.as_str().parse::<i64>().ok())
            .unwrap_or(0);
        let mut size = String::new();
        let mut extension = String::new();
        if let Some(raw_size) = meta.get("size") {
            if let Some(caps) = re(r"^(\d+)\s*\[([^\]]+)\]").captures(raw_size) {
                if let Some(m) = caps.get(1) {
                    if let Ok(bytes) = m.as_str().parse::<u64>() {
                        size = format_bytes(bytes);
                    }
                }
                if let Some(m) = caps.get(2) {
                    extension = clean(m.as_str());
                }
            } else {
                size = raw_size.clone();
            }
        }
        let authors = meta
            .get("author")
            .or_else(|| meta.get("author(s)"))
            .cloned()
            .unwrap_or_default();
        let title = if title.is_empty() {
            meta.get("title").cloned().unwrap_or_else(|| "بدون عنوان".into())
        } else {
            title
        };
        if title.is_empty() && id.is_empty() && md5.is_empty() {
            continue;
        }
        books.push(LatestBook {
            id,
            md5,
            title,
            authors,
            series: meta.get("series").cloned().unwrap_or_default(),
            language: meta
                .get("language")
                .map(|l| language_name(l))
                .unwrap_or_default(),
            publisher: meta.get("publisher").cloned().unwrap_or_default(),
            year: valid_year(meta.get("year").map(String::as_str).unwrap_or("")),
            isbn: meta.get("isbn").cloned().unwrap_or_default(),
            size,
            extension,
            cover_bucket: bucket,
        });
    }
    books
}

pub fn latest(core: &Arc<HttpCore>, page: u32, limit: usize) -> Result<Vec<LatestBook>, String> {
    let page = page.clamp(1, 20);
    let relative = format!("/rss.php?page={page}");
    let xml = core.get_text(&relative, 60, Some(2))?;
    let mut items = parse_rss_items(&xml);
    items.truncate(limit.max(1));
    Ok(items)
}

fn add_fields(record: &Value) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    if let Some(add) = record.get("add").and_then(Value::as_object) {
        for entry in add.values() {
            let key = entry
                .get("key")
                .map(|v| v.as_str().map(str::to_owned).unwrap_or_else(|| v.to_string()))
                .unwrap_or_default();
            let value = entry
                .get("value")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            if !key.is_empty() && !value.is_empty() && value.len() < 20_000 {
                map.insert(key, value);
            }
        }
    }
    map
}

fn record_field(record: &Value, key: &str) -> String {
    match record.get(key) {
        Some(Value::String(s)) => clean(s),
        Some(Value::Number(n)) => n.to_string(),
        _ => String::new(),
    }
}

fn parse_ads_meta(html: &str, md5: &str, core: &HttpCore) -> DownloadInfo {
    let doc = Html::parse_document(html);
    let mut info = DownloadInfo::default();
    if let Ok(sel) = Selector::parse(r#"a[href^="get.php?md5="]"#) {
        if let Some(anchor) = doc.select(&sel).next() {
            let href = anchor.value().attr("href").unwrap_or("").to_string();
            info.get_href = Some(href.clone());
            info.download_url = Some(format!("{}/{}", core.base_url(), href.trim_start_matches('/')));
        }
    }
    if let Some(caps) = re(r"/covers/(\d+)/").captures(html) {
        if let Some(m) = caps.get(1) {
            info.cover_bucket = m.as_str().parse::<i64>().unwrap_or(0);
        }
    }
    let _ = md5;
    info
}

fn parse_file_mirrors(html: &str) -> Vec<Mirror> {
    let doc = Html::parse_document(html);
    let mut mirrors = Vec::new();
    let Ok(anchor_sel) = Selector::parse("a[href]") else {
        return mirrors;
    };
    let Ok(badge_sel) = Selector::parse("span.badge") else {
        return mirrors;
    };
    for anchor in doc.select(&anchor_sel) {
        let href = anchor.value().attr("href").unwrap_or("");
        if href.is_empty() || href.starts_with("/ads.php") {
            continue;
        }
        if let Some(badge) = anchor.select(&badge_sel).next() {
            let label = clean(&badge.text().collect::<Vec<_>>().join(" "));
            if !label.is_empty() {
                mirrors.push(Mirror {
                    label,
                    href: href.to_string(),
                });
            }
        }
    }
    mirrors
}

pub fn get_detail(core: &Arc<HttpCore>, id: &str) -> Result<Book, String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_digit()) {
        return Err("شناسهٔ کتاب نامعتبر است".into());
    }
    let relative = format!(
        "/json.php?object=f&ids={id}&fields=*&addkeys=101,102,308,990,995,996,999"
    );
    let json = core.get_json(&relative, 120, None)?;
    let Some(record) = json.get(id) else {
        return Err("کتاب پیدا نشد".into());
    };
    if record.get("error").is_some() {
        return Err("کتاب پیدا نشد".into());
    }
    let md5 = record_field(record, "md5");
    let libgen_id = record_field(record, "libgen_id");
    let add = add_fields(record);
    let edition_id = record
        .get("editions")
        .and_then(Value::as_object)
        .and_then(|editions| {
            editions
                .iter()
                .next()
                .map(|(key, value)| {
                    let eid = record_field(value, "e_id");
                    if eid.is_empty() { key.clone() } else { eid }
                })
        })
        .unwrap_or_default();

    let mut edition_record: Option<Value> = None;
    if !edition_id.is_empty() {
        if let Ok(edition_json) = core.get_json(
            &format!("/json.php?object=e&ids={edition_id}&fields=*&addkeys=101,102,308,990,995,996,999"),
            300,
            None,
        ) {
            if let Some(record) = edition_json.get(&edition_id) {
                edition_record = Some(record.clone());
            }
        }
    }
    let mut all_add = add.clone();
    if let Some(edition) = &edition_record {
        for (key, value) in add_fields(edition) {
            all_add.entry(key).or_insert(value);
        }
    }

    let mut ads = DownloadInfo::default();
    if md5.len() == 32 {
        if let Ok(html) = core.get_text(&format!("/ads.php?md5={md5}"), 3600, None) {
            ads = parse_ads_meta(&html, &md5, core);
        }
    }

    // صفحهٔ file.php برای لینک‌های آینه
    let mirrors = core
        .get_text(&format!("/file.php?id={id}"), 300, Some(2))
        .map(|html| parse_file_mirrors(&html))
        .unwrap_or_default();

    let lang_code = all_add
        .get("101")
        .or_else(|| all_add.get("102"))
        .cloned()
        .unwrap_or_default();
    let title = edition_record
        .as_ref()
        .map(|e| record_field(e, "title"))
        .filter(|s| !s.is_empty())
        .or_else(|| {
            let locator = record_field(record, "locator");
            let stem = locator.rsplit_once('.').map(|(a, _)| a).unwrap_or(&locator);
            (!stem.is_empty()).then(|| stem.to_string())
        })
        .unwrap_or_else(|| format!("کتاب {id}"));
    let authors = edition_record
        .as_ref()
        .map(|e| record_field(e, "author"))
        .filter(|s| !s.is_empty())
        .unwrap_or_default();
    let publisher = edition_record
        .as_ref()
        .map(|e| record_field(e, "publisher"))
        .unwrap_or_default();
    let year = valid_year(
        &edition_record
            .as_ref()
            .map(|e| record_field(e, "year"))
            .unwrap_or_default(),
    );
    let series = edition_record
        .as_ref()
        .map(|e| record_field(e, "series_name"))
        .unwrap_or_default();
    let pages = edition_record
        .as_ref()
        .map(|e| record_field(e, "pages"))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| record_field(record, "pages"));
    let cover_bucket = if ads.cover_bucket > 0 {
        ads.cover_bucket
    } else {
        cover_bucket_from_id(&libgen_id)
    };
    let mut book = Book {
        kind: "f".into(),
        id: id.to_string(),
        file_id: if edition_id.is_empty() { id.to_string() } else { id.to_string() },
        edition_id: edition_id.clone(),
        title,
        authors,
        publisher,
        year,
        series,
        pages,
        language: if lang_code.is_empty() {
            String::new()
        } else {
            language_name(&lang_code)
        },
        size: record_field(record, "filesize"),
        extension: record_field(record, "extension"),
        isbn: record_field(record, "isbn"),
        md5: md5.clone(),
        cover_bucket,
        description: all_add.get("996").cloned().unwrap_or_default(),
        tags: all_add.get("990").cloned().unwrap_or_default(),
        toc: all_add.get("995").cloned().unwrap_or_default(),
        download_url: ads.download_url.clone(),
        mirrors,
        detail_loaded: true,
        ..Default::default()
    };
    if book.title.trim().is_empty() {
        book.title = format!("کتاب {id}");
    }
    if book.extension.is_empty() {
        let locator = record_field(record, "locator");
        if let Some((_, ext)) = locator.rsplit_once('.') {
            book.extension = ext.to_string();
        }
    }
    Ok(book)
}

/// دریافت لینک دانلود برای md5 (برای دکمهٔ دانلود در نتایج جست‌وجو)
pub fn download_url_for_md5(core: &Arc<HttpCore>, md5: &str) -> Option<String> {
    if md5.len() != 32 {
        return None;
    }
    let html = core.get_text(&format!("/ads.php?md5={md5}"), 1800, None).ok()?;
    parse_ads_meta(&html, md5, core).download_url
}
