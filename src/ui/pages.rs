use rune::{Align, Color, Direction, El, col, el, icon, row, text, text_input};

use crate::app::{LoadState, Page, State, TranslateState};
use crate::core::format::{format_bytes, format_duration, format_number};
use crate::core::types::{Book, LatestBook, SearchQuery};
use crate::ui::components::{
    badge, book_card, button, button_with_icon, card_pad, chip, cover_el, empty_box, error_box,
    field, kv_row, loading_box, page_title, progress_bar, section_title, small_button,
};
use crate::ui::icons;
use crate::ui::theme::{Palette, R_CARD, R_INNER, R_PILL, body, bold, display, medium, sans};

const LANGS: &[(&str, &str)] = &[
    ("", "همهٔ زبان‌ها"),
    ("eng", "انگلیسی"),
    ("fas", "فارسی"),
    ("ara", "عربی"),
    ("ger", "آلمانی"),
    ("fre", "فرانسوی"),
    ("spa", "اسپانیایی"),
    ("ita", "ایتالیایی"),
    ("rus", "روسی"),
    ("tur", "ترکی"),
    ("chi", "چینی"),
    ("jpn", "ژاپنی"),
    ("kor", "کره‌ای"),
    ("ind", "اندونزیایی"),
    ("por", "پرتغالی"),
    ("dut", "هلندی"),
    ("pol", "لهستانی"),
    ("ukr", "اوکراینی"),
    ("heb", "عبری"),
    ("hin", "هندی"),
    ("swe", "سوئدی"),
    ("lat", "لاتین"),
];

const EXTS: &[(&str, &str)] = &[
    ("", "همهٔ قالب‌ها"),
    ("pdf", "PDF"),
    ("epub", "EPUB"),
    ("mobi", "MOBI"),
    ("azw3", "AZW3"),
    ("djvu", "DJVU"),
    ("fb2", "FB2"),
    ("txt", "TXT"),
    ("doc", "DOC"),
    ("docx", "DOCX"),
    ("rtf", "RTF"),
    ("lit", "LIT"),
    ("chm", "CHM"),
    ("rar", "RAR"),
    ("zip", "ZIP"),
    ("cbz", "CBZ"),
    ("cbr", "CBR"),
];

const FSIZES: &[(&str, &str)] = &[
    ("", "همهٔ حجم‌ها"),
    ("<1", "کمتر از ۱ مگابایت"),
    (">1", "بیشتر از ۱ مگابایت"),
    (">5", "بیشتر از ۵ مگابایت"),
    (">20", "بیشتر از ۲۰ مگابایت"),
    (">50", "بیشتر از ۵۰ مگابایت"),
    (">100", "بیشتر از ۱۰۰ مگابایت"),
];

fn filter_panel(s: &State, pal: &Palette) -> El {
    let mut langs = row().flex_wrap().gap(6.0).w_full();
    for (value, label) in LANGS {
        let active = s.filter_lang == *value;
        let v = value.to_string();
        langs = langs.child(chip(
            format!("lang-{value}"),
            label,
            active,
            pal,
            move |st: &mut State| st.filter_lang = v.clone(),
        ));
    }
    let mut exts = row().flex_wrap().gap(6.0).w_full();
    for (value, label) in EXTS {
        let active = s.filter_ext == *value;
        let v = value.to_string();
        exts = exts.child(chip(
            format!("ext-{value}"),
            label,
            active,
            pal,
            move |st: &mut State| st.filter_ext = v.clone(),
        ));
    }
    let mut sizes = row().flex_wrap().gap(6.0).w_full();
    for (value, label) in FSIZES {
        let active = s.filter_fsize == *value;
        let v = value.to_string();
        sizes = sizes.child(chip(
            format!("fsize-{value}"),
            label,
            active,
            pal,
            move |st: &mut State| st.filter_fsize = v.clone(),
        ));
    }
    let year = field(&s.filter_year, pal)
        .key("filter-year")
        .w(120.0)
        .single_line()
        .placeholder("مثلاً 2020", pal.muted)
        .on_edit(|st: &mut State| &mut st.filter_year);
    let author = field(&s.filter_author, pal)
        .key("filter-author")
        .w(180.0)
        .single_line()
        .placeholder("نام نویسنده", pal.muted)
        .on_edit(|st: &mut State| &mut st.filter_author);
    let publisher = field(&s.filter_publisher, pal)
        .key("filter-publisher")
        .w(180.0)
        .single_line()
        .placeholder("نام ناشر", pal.muted)
        .on_edit(|st: &mut State| &mut st.filter_publisher);

    card_pad(pal, 16.0)
        .key("filter-panel")
        .w_full()
        .gap(14.0)
        .child(
            col()
                .gap(8.0)
                .child(text("زبان").font(medium(12.0)).color(pal.text))
                .child(langs),
        )
        .child(
            col()
                .gap(8.0)
                .child(text("نوع فایل").font(medium(12.0)).color(pal.text))
                .child(exts),
        )
        .child(
            col()
                .gap(8.0)
                .child(text("حجم فایل").font(medium(12.0)).color(pal.text))
                .child(sizes),
        )
        .child(
            row()
                .flex_wrap()
                .gap(10.0)
                .w_full()
                .child(
                    col()
                        .gap(6.0)
                        .child(text("سال نشر (میلادی)").font(medium(12.0)).color(pal.text))
                        .child(year),
                )
                .child(
                    col()
                        .gap(6.0)
                        .child(text("نویسنده").font(medium(12.0)).color(pal.text))
                        .child(author),
                )
                .child(
                    col()
                        .gap(6.0)
                        .child(text("ناشر").font(medium(12.0)).color(pal.text))
                        .child(publisher),
                ),
        )
        .child(
            row()
                .w_full()
                .justify_between()
                .center_y()
                .child(
                    text("فیلترها به‌صورت خودکار به جست‌وجوی گوگل‌مانند اضافه می‌شوند.")
                        .font(body(11.0))
                        .color(pal.muted)
                        .wrap()
                        .grow(1.0),
                )
                .child(small_button(
                    "clear-filters",
                    "پاک‌کردن فیلترها",
                    pal,
                    |st: &mut State| {
                        st.filter_lang.clear();
                        st.filter_ext.clear();
                        st.filter_fsize.clear();
                        st.filter_year.replace_text("");
                        st.filter_author.replace_text("");
                        st.filter_publisher.replace_text("");
                    },
                )),
        )
}

fn active_filter_labels(s: &State) -> Vec<String> {
    let mut labels = Vec::new();
    if let Some((_, label)) = LANGS.iter().find(|(v, _)| *v == s.filter_lang) {
        if !s.filter_lang.is_empty() {
            labels.push(format!("زبان: {label}"));
        }
    }
    if let Some((_, label)) = EXTS.iter().find(|(v, _)| *v == s.filter_ext) {
        if !s.filter_ext.is_empty() {
            labels.push(format!("قالب: {label}"));
        }
    }
    if let Some((_, label)) = FSIZES.iter().find(|(v, _)| *v == s.filter_fsize) {
        if !s.filter_fsize.is_empty() {
            labels.push(format!("حجم: {label}"));
        }
    }
    let year = s.filter_year.text.trim();
    if !year.is_empty() {
        labels.push(format!("سال: {year}"));
    }
    let author = s.filter_author.text.trim();
    if !author.is_empty() {
        labels.push(format!("نویسنده: {author}"));
    }
    let publisher = s.filter_publisher.text.trim();
    if !publisher.is_empty() {
        labels.push(format!("ناشر: {publisher}"));
    }
    labels
}

fn search_bar(s: &State, pal: &Palette, key: &str) -> El {
    let input = field(&s.query_input, pal)
        .key(format!("{key}-input"))
        .grow(1.0)
        .single_line()
        .placeholder("نام کتاب، نویسنده یا موضوع…", pal.muted)
        .on_edit(|st: &mut State| &mut st.query_input)
        .on_submit(|st: &mut State, _| st.run_search(None));
    row()
        .w_full()
        .gap(10.0)
        .center_y()
        .child(input)
        .child(button_with_icon(
            format!("{key}-submit"),
            "جست‌وجو",
            &icons::SEARCH,
            pal,
            true,
            |st: &mut State| st.run_search(None),
        ))
        .child(button_with_icon(
            format!("{key}-filters"),
            "فیلترها",
            &icons::LIST,
            pal,
            false,
            |st: &mut State| st.filters_open = !st.filters_open,
        ))
}

fn latest_to_book(item: &LatestBook) -> Book {
    Book {
        kind: "f".into(),
        id: item.id.clone(),
        file_id: item.id.clone(),
        title: item.title.clone(),
        authors: item.authors.clone(),
        series: item.series.clone(),
        language: item.language.clone(),
        publisher: item.publisher.clone(),
        year: item.year.clone(),
        isbn: item.isbn.clone(),
        size: item.size.clone(),
        extension: item.extension.clone(),
        md5: item.md5.clone(),
        cover_bucket: item.cover_bucket,
        ..Default::default()
    }
}

fn grid() -> El {
    el().w_full().auto_fit_columns(300.0).gap(12.0)
}

fn home_pill(
    key: impl Into<String>,
    label: &str,
    glyph: &'static rune::Icon,
    fg: Color,
    bg: Color,
    border: Color,
    _pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    el().key(key.into())
        .role("button")
        .label(label)
        .focusable(true)
        .h(38.0)
        .px(15.0)
        .center()
        .gap(7.0)
        .radius(R_PILL)
        .fill(bg)
        .border(1.0, border)
        .hover_fill(bg.mix(fg, 0.10))
        .press_scale(0.97)
        .on_press(on_press)
        .child(icon(glyph, 15.0).color(fg))
        .child(text(label.to_string()).font(medium(12.5)).color(fg))
}

fn icon_tile(glyph: &'static rune::Icon, fg: Color, bg: Color) -> El {
    el().size(38.0, 38.0)
        .radius(R_INNER)
        .fill(bg)
        .center()
        .shrink()
        .child(icon(glyph, 18.0).color(fg))
}

fn home_badge(label: &str, glyph: &'static rune::Icon, color: Color, pal: &Palette) -> El {
    el().h(27.0)
        .px(10.0)
        .center()
        .gap(6.0)
        .radius(R_PILL)
        .fill(color.mix(pal.surface, 0.88))
        .border(1.0, color.mix(pal.border, 0.55))
        .child(icon(glyph, 12.0).color(color))
        .child(text(label.to_string()).font(medium(10.5)).color(color))
}

pub fn home_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(18.0);
    let ai = s.core.ai_status();
    let model = s.core.model_status();

    // سربرگ صفحه: عنوان، توضیح، نشان‌ها و دکمه‌های اصلی
    let mut hero = col().gap(10.0).w_full();
    hero = hero.child(
        row()
            .flex_wrap()
            .gap(8.0)
            .center_y()
            .w_full()
            .child(
                el().h(27.0)
                    .px(10.0)
                    .center()
                    .gap(6.0)
                    .radius(R_PILL)
                    .fill(pal.brand_soft)
                    .border(1.0, pal.brand.mix(pal.border, 0.5))
                    .child(icon(&icons::SPARKLE, 12.0).color(pal.brand))
                    .child(
                        text("کتابخانهٔ بومی Library Genesis")
                            .font(medium(10.5))
                            .color(pal.brand),
                    ),
            )
            .child(home_badge(
                if ai.state == "ready" {
                    "هوش مصنوعی محلی آماده است"
                } else if model.state == "downloading" || model.state == "checking" {
                    "آماده‌سازی مدل‌های هوش مصنوعی"
                } else {
                    "هوش مصنوعی محلی"
                },
                &icons::STAR,
                if ai.state == "ready" {
                    pal.emerald
                } else {
                    pal.gold
                },
                pal,
            ))
            .child(home_badge(
                "بدون ارسال متن به سرور",
                &icons::GLOBE,
                pal.violet,
                pal,
            )),
    );
    hero = hero.child(
        text("کتابخانهٔ فارسی")
            .font(display(40.0))
            .color(pal.text)
            .align(Align::Start),
    );
    hero = hero.child(
        text("جست‌وجو در میلیون‌ها کتاب، مقاله و مجله؛ ترجمهٔ هوشمند و پیشنهاد معنایی")
            .font(medium(15.5))
            .color(pal.brand.mix(pal.violet, 0.35))
            .wrap()
            .max_w(760.0)
            .align(Align::Start),
    );
    hero = hero.child(
        text("کتاب‌ها را از آینه‌های واقعی Library Genesis پیدا کن، جزئیات و جلدها را ببین و توضیحات را همان‌جا به فارسی بخوان. همه‌چیز بومی، سریع و راست‌به‌چپ است.")
            .font(body(13.0))
            .color(pal.muted)
            .wrap()
            .max_w(760.0)
            .align(Align::Start),
    );
    hero = hero.child(
        row()
            .flex_wrap()
            .gap(8.0)
            .w_full()
            .child(home_pill(
                "home-cta-search",
                "جست‌وجوی پیشرفته",
                &icons::SEARCH,
                pal.on_brand,
                pal.brand,
                pal.brand,
                pal,
                |st: &mut State| st.navigate(Page::Search),
            ))
            .child(home_pill(
                "home-cta-for-you",
                "پیشنهاد هوشمند",
                &icons::SPARKLE,
                pal.violet,
                pal.violet_soft,
                pal.violet.mix(pal.border, 0.5),
                pal,
                |st: &mut State| st.navigate(Page::ForYou),
            ))
            .child(home_pill(
                "home-cta-latest",
                "تازه‌ترین‌ها",
                &icons::CLOCK,
                pal.text,
                pal.surface,
                pal.border,
                pal,
                |st: &mut State| {
                    st.navigate(Page::Latest);
                    if !matches!(st.latest, LoadState::Ready(_)) {
                        st.load_latest(1);
                    }
                },
            ))
            .child(home_pill(
                "home-cta-batch",
                "جست‌وجوی دسته‌ای",
                &icons::LIST,
                pal.text,
                pal.surface,
                pal.border,
                pal,
                |st: &mut State| st.navigate(Page::Batch),
            )),
    );
    page = page.child(hero);

    // کادر جست‌وجو
    let mut search_card = card_pad(pal, 18.0)
        .w_full()
        .gap(12.0)
        .fill(pal.surface)
        .gradient(pal.surface.mix(pal.brand, 0.07), pal.surface)
        .border(1.0, pal.brand.mix(pal.border, 0.45));
    search_card = search_card.child(search_bar(s, pal, "home"));
    let filters = active_filter_labels(s);
    if !filters.is_empty() {
        let mut chips = row().flex_wrap().gap(6.0).w_full();
        for (index, label) in filters.iter().enumerate() {
            chips = chips.child(badge(label, pal.brand, pal).key(format!("active-filter-{index}")));
        }
        search_card = search_card.child(chips);
    }
    if s.filters_open {
        search_card = search_card.child(filter_panel(s, pal));
    }
    // موضوع‌های پیشنهادی
    let mut topics = row().flex_wrap().gap(7.0).w_full();
    for topic in [
        "برنامه‌نویسی",
        "هوش مصنوعی",
        "تاریخ",
        "فلسفه",
        "رمان",
        "ریاضی",
        "پزشکی",
        "روان‌شناسی",
        "کتاب کودک",
    ] {
        let q = SearchQuery::with_req(topic);
        topics = topics.child(chip(
            format!("topic-{topic}"),
            topic,
            s.search_loaded_query == topic && s.page == Page::Search,
            pal,
            move |st: &mut State| st.run_search(Some(q.clone())),
        ));
    }
    search_card = search_card.child(
        row()
            .w_full()
            .gap(10.0)
            .center_y()
            .child(
                text("موضوع‌های پرجست‌وجو")
                    .font(medium(11.5))
                    .color(pal.muted)
                    .shrink(),
            )
            .child(topics.grow(1.0)),
    );
    page = page.child(search_card);

    // دستیار هوشمند + پیشنهاد هوشمند
    let mut assistant = card_pad(pal, 18.0).w_full().gap(11.0);
    assistant = assistant.child(
        row().w_full().gap(11.0).center_y()
            .child(icon_tile(&icons::SPARKLE, pal.violet, pal.violet_soft))
            .child(
                col().gap(3.0).grow(1.0).min_w(0.0)
                    .child(text("دستیار هوشمند").font(bold(15.0)).color(pal.text))
                    .child(
                        text("موضوع یا کتاب مورد نظرت را سریع پیدا کن؛ جست‌وجو مستقیم روی داده‌های واقعی لایبجن انجام می‌شود.")
                            .font(body(11.5))
                            .color(pal.muted)
                            .wrap()
                            .w_full(),
                    ),
            ),
    );
    let mut assistant_chips = row().flex_wrap().gap(6.0).w_full();
    for topic in [
        "Python programming",
        "machine learning",
        "artificial intelligence",
        "world history",
    ] {
        let q = SearchQuery::with_req(topic);
        assistant_chips = assistant_chips.child(chip(
            format!("assistant-topic-{topic}"),
            topic,
            false,
            pal,
            move |st: &mut State| st.run_search(Some(q.clone())),
        ));
    }
    assistant = assistant.child(assistant_chips);
    assistant = assistant.child(
        row()
            .flex_wrap()
            .gap(8.0)
            .w_full()
            .child(small_button(
                "assistant-open-search",
                "بازکردن جست‌وجوی پیشرفته",
                pal,
                |st: &mut State| st.navigate(Page::Search),
            ))
            .child(small_button(
                "assistant-open-batch",
                "جست‌وجوی دسته‌ای چند کتاب",
                pal,
                |st: &mut State| st.navigate(Page::Batch),
            )),
    );

    let mut for_you_card = card_pad(pal, 18.0).w_full().gap(11.0);
    for_you_card = for_you_card.child(
        row().w_full().gap(11.0).center_y()
            .child(icon_tile(&icons::STAR, pal.emerald, pal.emerald_soft))
            .child(
                col().gap(3.0).grow(1.0).min_w(0.0)
                    .child(text("پیشنهاد هوشمند").font(bold(15.0)).color(pal.text))
                    .child(
                        text("یک موضوع یا توضیح کوتاه بنویس تا کتاب‌های واقعی با شباهت معنایی رتبه‌بندی شوند.")
                            .font(body(11.5))
                            .color(pal.muted)
                            .wrap()
                            .w_full(),
                    ),
            ),
    );
    let seed_input = field(&s.for_you_input, pal)
        .key("home-for-you-input")
        .grow(1.0)
        .single_line()
        .placeholder("مثلاً: هوش مصنوعی و یادگیری ماشین", pal.muted)
        .on_edit(|st: &mut State| &mut st.for_you_input)
        .on_submit(|st: &mut State, _| {
            st.navigate(Page::ForYou);
            st.start_for_you();
        });
    for_you_card = for_you_card.child(row().w_full().gap(8.0).center_y().child(seed_input).child(
        button_with_icon(
            "home-for-you-submit",
            "پیشنهاد بده",
            &icons::SPARKLE,
            pal,
            true,
            |st: &mut State| {
                st.navigate(Page::ForYou);
                st.start_for_you();
            },
        ),
    ));
    let mut seed_chips = row().flex_wrap().gap(6.0).w_full();
    for seed in [
        "artificial intelligence",
        "Python programming",
        "کتاب‌های تاریخی ایران",
    ] {
        let value = seed.to_string();
        seed_chips = seed_chips.child(chip(
            format!("home-seed-{seed}"),
            seed,
            false,
            pal,
            move |st: &mut State| {
                st.for_you_input.replace_text(&value);
                st.navigate(Page::ForYou);
                st.start_for_you();
            },
        ));
    }
    for_you_card = for_you_card.child(seed_chips);

    let insights = el()
        .w_full()
        .auto_fit_columns(360.0)
        .gap(14.0)
        .child(assistant)
        .child(for_you_card);
    page = page.child(insights);

    // تازه‌ترین کتاب‌ها
    let mut latest_section = col().gap(12.0).w_full();
    let header = row()
        .w_full()
        .justify_between()
        .center_y()
        .gap(10.0)
        .child(
            row()
                .gap(10.0)
                .center_y()
                .grow(1.0)
                .min_w(0.0)
                .child(icon_tile(&icons::CLOCK, pal.brand, pal.brand_soft))
                .child(
                    section_title(
                        "تازه‌ترین کتاب‌ها",
                        Some("آخرین فایل‌های اضافه‌شده به Library Genesis"),
                        pal,
                    )
                    .grow(1.0),
                ),
        )
        .child(button_with_icon(
            "home-all-latest",
            "همهٔ تازه‌ها",
            &icons::BACK,
            pal,
            false,
            |st: &mut State| {
                st.navigate(Page::Latest);
                if !matches!(st.latest, LoadState::Ready(_)) {
                    st.load_latest(1);
                }
            },
        ));
    latest_section = latest_section.child(header);
    match &s.latest {
        LoadState::Idle | LoadState::Loading => {
            latest_section =
                latest_section.child(loading_box("در حال دریافت تازه‌ترین کتاب‌ها…", pal));
        }
        LoadState::Error(error) => {
            latest_section = latest_section.child(error_box(error, pal));
        }
        LoadState::Ready(items) => {
            let mut g = el().w_full().auto_fit_columns(235.0).gap(12.0);
            for item in items.iter().take(8) {
                let book = latest_to_book(item);
                g = g.child(book_card(s, &book, pal));
            }
            latest_section = latest_section.child(g);
        }
    }
    page = page.child(latest_section);
    page
}

pub fn search_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    page = page.child(page_title(
        "جست‌وجو",
        Some("نتایج از index.php لایبجن با پشتیبانی از حالت گوگل و فیلترهای زبان، قالب، سال، حجم، نویسنده و ناشر"),
        pal,
    ));
    page = page.child(search_bar(s, pal, "search-page"));
    if s.filters_open {
        page = page.child(filter_panel(s, pal));
    }
    match &s.search {
        LoadState::Idle => {
            page = page.child(empty_box(
                "عبارتی برای جست‌وجو وارد کن",
                "می‌توانی از صفحهٔ اصلی یا کادر بالا جست‌وجو را شروع کنی.",
                pal,
            ));
        }
        LoadState::Loading => {
            page = page.child(loading_box("در حال جست‌وجو در آینه‌های لایبجن…", pal));
        }
        LoadState::Error(error) => {
            page = page.child(error_box(error, pal));
        }
        LoadState::Ready(result) => {
            let mut info = row().flex_wrap().gap(8.0).center_y().w_full();
            info = info
                .child(
                    text(format!("{} نتیجه", format_number(result.total as u64)))
                        .font(bold(14.0))
                        .color(pal.text),
                )
                .child(
                    text(format!(
                        "صفحهٔ {} از {}",
                        format_number(result.page as u64),
                        format_number(result.pages.max(1) as u64)
                    ))
                    .font(body(12.0))
                    .color(pal.muted),
                )
                .child(badge(&format!("پرس‌وجو: {}", result.query), pal.brand, pal));
            page = page.child(info);
            if result.items.is_empty() {
                page = page.child(empty_box(
                    "نتیجه‌ای پیدا نشد",
                    "عبارت دیگری را امتحان کن یا فیلترها را پاک کن.",
                    pal,
                ));
            } else {
                let mut g = grid();
                for book in &result.items {
                    g = g.child(book_card(s, book, pal));
                }
                page = page.child(g);
            }
            if result.pages > 1 {
                let prev_enabled = result.page > 1;
                let next_enabled = result.page < result.pages;
                let mut nav = row().w_full().justify_center().gap(10.0);
                if prev_enabled {
                    nav = nav.child(small_button(
                        "search-prev",
                        "صفحهٔ قبلی",
                        pal,
                        |st: &mut State| st.change_search_page(-1),
                    ));
                }
                nav = nav.child(
                    text(format!(
                        "{} / {}",
                        format_number(result.page as u64),
                        format_number(result.pages as u64)
                    ))
                    .font(medium(12.0))
                    .color(pal.muted),
                );
                if next_enabled {
                    nav = nav.child(small_button(
                        "search-next",
                        "صفحهٔ بعدی",
                        pal,
                        |st: &mut State| st.change_search_page(1),
                    ));
                }
                page = page.child(nav);
            }
        }
    }
    page
}

pub fn latest_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    let header = row()
        .w_full()
        .justify_between()
        .center_y()
        .child(
            page_title(
                "تازه‌ترین کتاب‌ها",
                Some("آخرین فایل‌های اضافه‌شده بر اساس فید RSS لایبجن"),
                pal,
            )
            .grow(1.0),
        )
        .child(small_button(
            "latest-refresh",
            "به‌روزرسانی",
            pal,
            |st: &mut State| {
                st.load_latest(1);
            },
        ));
    page = page.child(header);
    match &s.latest {
        LoadState::Idle | LoadState::Loading => {
            page = page.child(loading_box("در حال دریافت تازه‌ترین کتاب‌ها…", pal));
        }
        LoadState::Error(error) => {
            page = page.child(error_box(error, pal));
        }
        LoadState::Ready(items) => {
            if items.is_empty() {
                page = page.child(empty_box(
                    "فهرست خالی است",
                    "فعلاً کتابی در فید تازه‌ها نیست.",
                    pal,
                ));
            } else {
                let mut g = grid();
                for item in items {
                    let book = latest_to_book(item);
                    g = g.child(book_card(s, &book, pal));
                }
                page = page.child(g);
            }
            let mut nav = row().w_full().justify_center().gap(10.0);
            if s.latest_page > 1 {
                nav = nav.child(small_button(
                    "latest-prev",
                    "صفحهٔ قبلی",
                    pal,
                    |st: &mut State| {
                        let page = st.latest_page.saturating_sub(1).max(1);
                        st.load_latest(page);
                    },
                ));
            }
            nav = nav.child(
                text(format!("صفحهٔ {}", format_number(s.latest_page as u64)))
                    .font(medium(12.0))
                    .color(pal.muted),
            );
            nav = nav.child(small_button(
                "latest-next",
                "صفحهٔ بعدی",
                pal,
                |st: &mut State| {
                    let page = (st.latest_page + 1).min(20);
                    st.load_latest(page);
                },
            ));
            page = page.child(nav);
        }
    }
    page
}

fn meta_chip_row(book: &Book, pal: &Palette) -> El {
    let mut row_el = row().flex_wrap().justify_start().gap(7.0).w_full();
    if !book.extension.is_empty() {
        row_el = row_el.child(badge(&book.extension.to_uppercase(), pal.emerald, pal));
    }
    if !book.language.is_empty() {
        row_el = row_el.child(badge(&book.language, pal.violet, pal));
    }
    if !book.year.is_empty() {
        row_el = row_el.child(badge(&book.year, pal.gold, pal));
    }
    if !book.pages.is_empty() {
        row_el = row_el.child(badge(&format!("{} صفحه", book.pages), pal.brand, pal));
    }
    if !book.size.is_empty() {
        row_el = row_el.child(badge(&book.size, pal.brand, pal));
    }
    row_el
}

fn description_card(s: &State, book: &Book, pal: &Palette) -> El {
    let mut card_el = card_pad(pal, 20.0).w_full().gap(12.0);
    card_el = card_el.child(section_title(
        "دربارهٔ کتاب",
        Some("ترجمهٔ کامل فارسی در صورت آماده‌بودن مدل، همراه با متن اصلی بدون هیچ تغییری"),
        pal,
    ));
    match &s.detail.translation {
        TranslateState::Idle => {
            if book.description.trim().is_empty() {
                card_el = card_el.child(
                    text("توضیحی برای این کتاب ثبت نشده است.")
                        .font(body(12.0))
                        .color(pal.muted),
                );
            } else {
                card_el = card_el.child(
                    text("در حال آماده‌شدن ترجمهٔ فارسی… (متن اصلی پایین‌تر موجود است)")
                        .font(body(12.0))
                        .color(pal.muted)
                        .wrap()
                        .w_full(),
                );
            }
        }
        TranslateState::Loading {
            done,
            total,
            text: partial,
            stage,
        } => {
            let mut block = col().gap(8.0).w_full();
            let label = if *total > 0 {
                format!(
                    "ترجمهٔ فارسی · {} از {} بخش",
                    format_number(*done as u64),
                    format_number(*total as u64)
                )
            } else if !stage.is_empty() {
                stage.clone()
            } else {
                "در حال ترجمهٔ فارسی…".to_string()
            };
            let head = row()
                .w_full()
                .justify_between()
                .center_y()
                .child(text(label).font(medium(12.0)).color(pal.violet))
                .child(badge(
                    if stage.is_empty() {
                        "در حال ترجمه"
                    } else {
                        "آماده‌سازی"
                    },
                    pal.gold,
                    pal,
                ));
            block = block.child(head);
            if total > &0 {
                block = block.child(progress_bar(
                    *done as f32 / *total as f32,
                    pal.violet,
                    pal,
                    5.0,
                ));
            }
            let body_text = if partial.trim().is_empty() {
                if stage.is_empty() {
                    "…".to_string()
                } else {
                    "در حال آماده‌سازی موتور ترجمه…".to_string()
                }
            } else {
                partial.clone()
            };
            block = block.child(
                text(body_text)
                    .font(sans(13.0, 450.0))
                    .color(pal.text)
                    .wrap()
                    .selectable(true)
                    .w_full(),
            );
            card_el = card_el.child(block);
        }
        TranslateState::Ready { text: translated } => {
            let block = col()
                .gap(8.0)
                .w_full()
                .child(
                    row()
                        .w_full()
                        .justify_between()
                        .center_y()
                        .child(text("ترجمهٔ فارسی").font(medium(12.0)).color(pal.violet))
                        .child(badge("کامل", pal.emerald, pal)),
                )
                .child(
                    text(translated.clone())
                        .font(sans(13.0, 450.0))
                        .color(pal.text)
                        .wrap()
                        .selectable(true)
                        .w_full(),
                );
            card_el = card_el.child(block);
        }
        TranslateState::Error(error) => {
            let mut block = col()
                .gap(8.0)
                .w_full()
                .child(
                    text("ترجمهٔ فارسی در دسترس نیست")
                        .font(medium(12.0))
                        .color(pal.gold),
                )
                .child(
                    text(error.clone())
                        .font(body(11.5))
                        .color(pal.muted)
                        .wrap()
                        .w_full(),
                );
            block = block.child(el().self_start().child(small_button(
                "translate-retry",
                "تلاش دوباره",
                pal,
                |st: &mut State| {
                    if st.core.ai_status().state == "ready" {
                        st.detail.translation = TranslateState::Idle;
                        st.detail.translation_started_for.clear();
                        st.start_translation();
                    } else {
                        st.notify("مدل ترجمه هنوز آماده نیست؛ کمی بعد دوباره تلاش کن");
                    }
                },
            )));
            card_el = card_el.child(block);
        }
        TranslateState::Skipped => {}
    }
    if !book.description.trim().is_empty() {
        let mut original = col().gap(8.0).w_full();
        original = original.child(
            row()
                .flex_wrap()
                .gap(8.0)
                .child(text("متن اصلی").font(medium(12.0)).color(pal.muted)),
        );
        original = original.child(
            text(book.description.clone())
                .font(sans(12.5, 400.0))
                .color(pal.text)
                .wrap()
                .dir_by_paragraph()
                .selectable(true)
                .w_full(),
        );
        card_el = card_el.child(
            col()
                .gap(10.0)
                .w_full()
                .padding(14.0)
                .radius(R_INNER)
                .fill(pal.surface2.mix(pal.surface, 0.4))
                .child(original),
        );
    }
    card_el
}

pub fn detail_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(14.0);
    let mut top = row().w_full().gap(8.0).center_y();
    top = top.child(button_with_icon(
        "detail-back",
        "بازگشت",
        &icons::BACK,
        pal,
        false,
        |st: &mut State| {
            let back = st.previous_page;
            st.page = if back == Page::Detail {
                Page::Home
            } else {
                back
            };
        },
    ));
    if let LoadState::Ready(book) = &s.detail.book {
        let book_for_mark = book.clone();
        let marked = s.is_bookmarked(book);
        top = top.child(button_with_icon(
            "detail-bookmark",
            if marked {
                "نشان‌شده"
            } else {
                "نشان‌کردن"
            },
            &icons::BOOKMARK,
            pal,
            marked,
            move |st: &mut State| st.toggle_bookmark(&book_for_mark),
        ));
        if book.download_url.is_some() {
            let url = book.download_url.clone().unwrap_or_default();
            top = top.child(button_with_icon(
                "detail-download",
                "دانلود کتاب",
                &icons::DOWNLOAD,
                pal,
                true,
                move |st: &mut State| {
                    st.pending_open = Some(url.clone());
                },
            ));
        }
        top = top.child(button_with_icon(
            "detail-refresh",
            "به‌روزرسانی",
            &icons::REFRESH,
            pal,
            false,
            |st: &mut State| st.retry_detail(),
        ));
    }
    page = page.child(top);
    match &s.detail.book {
        LoadState::Idle | LoadState::Loading => {
            page = page.child(loading_box("در حال دریافت اطلاعات کتاب از لایبجن…", pal));
        }
        LoadState::Error(error) => {
            page = page.child(error_box(error, pal));
            page = page.child(row().w_full().justify_center().child(button(
                "detail-retry",
                "تلاش دوباره",
                pal,
                true,
                |st: &mut State| st.retry_detail(),
            )));
        }
        LoadState::Ready(book) => {
            let cover = cover_el(
                s,
                &book.md5,
                book.cover_bucket,
                &book.title,
                &book.isbn,
                168.0,
                240.0,
                pal,
            );
            let mut info = col().grow(1.0).min_w(0.0).gap(10.0).items_start();
            info = info
                .child(
                    text(book.title.clone())
                        .font(display(27.0))
                        .color(pal.text)
                        .wrap()
                        .align(Align::Start)
                        .w_full(),
                )
                .child(
                    text(if book.authors.is_empty() {
                        "نویسنده نامشخص".to_string()
                    } else {
                        book.authors.clone()
                    })
                    .font(medium(13.0))
                    .color(pal.muted)
                    .wrap()
                    .align(Align::Start)
                    .w_full(),
                )
                .child(meta_chip_row(book, pal));
            if !book.description.trim().is_empty()
                && matches!(s.detail.translation, TranslateState::Skipped)
            {
                info = info.child(
                    text("توضیحات این کتاب فارسی است و به ترجمه نیازی ندارد.")
                        .font(body(11.5))
                        .color(pal.emerald),
                );
            }
            let mut actions = row().flex_wrap().justify_start().gap(8.0).w_full();
            if let Some(url) = &book.download_url {
                let url = url.clone();
                actions = actions.child(button_with_icon(
                    "detail-download-main",
                    "دانلود با لینک مستقیم",
                    &icons::DOWNLOAD,
                    pal,
                    true,
                    move |st: &mut State| {
                        st.pending_open = Some(url.clone());
                    },
                ));
            }
            if !book.mirrors.is_empty() {
                actions = actions.child(small_button(
                    "detail-mirrors-toggle",
                    if s.detail.mirrors_open {
                        "بستن آینه‌ها"
                    } else {
                        "آینه‌های دانلود"
                    },
                    pal,
                    |st: &mut State| st.detail.mirrors_open = !st.detail.mirrors_open,
                ));
            }
            info = info.child(actions);
            page = page.child(
                row()
                    .w_full()
                    .padding(20.0)
                    .radius(R_CARD)
                    .fill(pal.surface)
                    .border(1.0, pal.border)
                    .gap(18.0)
                    .items_start()
                    .child(cover)
                    .child(info),
            );
            if s.detail.mirrors_open && !book.mirrors.is_empty() {
                let mut mirrors_col = col().w_full().gap(8.0);
                for (index, mirror) in book.mirrors.iter().enumerate() {
                    let href = mirror.href.clone();
                    let absolute = if href.starts_with("http") {
                        href.clone()
                    } else {
                        format!(
                            "{}/{}",
                            s.core.http.base_url(),
                            href.trim_start_matches('/')
                        )
                    };
                    mirrors_col = mirrors_col.child(
                        row()
                            .w_full()
                            .gap(8.0)
                            .center_y()
                            .padding(10.0)
                            .radius(R_INNER)
                            .fill(pal.surface2)
                            .border(1.0, pal.border)
                            .child(
                                text(if mirror.label.is_empty() {
                                    format!("آینهٔ {}", format_number(index as u64 + 1))
                                } else {
                                    mirror.label.clone()
                                })
                                .font(medium(12.0))
                                .color(pal.text)
                                .grow(1.0)
                                .truncate(),
                            )
                            .child(
                                text(absolute.clone())
                                    .font(crate::ui::theme::mono(10.5))
                                    .color(pal.muted)
                                    .dir(Direction::Ltr)
                                    .max_w(280.0)
                                    .truncate(),
                            )
                            .child(small_button(
                                format!("mirror-open-{index}"),
                                "باز کردن",
                                pal,
                                move |st: &mut State| {
                                    st.pending_open = Some(absolute.clone());
                                },
                            )),
                    );
                }
                page = page.child(
                    card_pad(pal, 16.0)
                        .w_full()
                        .gap(8.0)
                        .child(text("آینه‌های دانلود").font(medium(12.5)).color(pal.text))
                        .child(mirrors_col),
                );
            }

            // مشخصات
            let mut details = col().w_full();
            let rows: Vec<(&str, String, bool)> = vec![
                ("ناشر", book.publisher.clone(), false),
                ("سال نشر", book.year.clone(), false),
                ("زبان", book.language.clone(), false),
                ("مجموعه", book.series.clone(), false),
                ("صفحه", book.pages.clone(), false),
                ("قالب", book.extension.clone(), true),
                ("حجم", book.size.clone(), false),
                ("شابک", book.isbn.clone(), true),
                ("شناسهٔ فایل", book.id.clone(), true),
                ("MD5", book.md5.clone(), true),
            ];
            for (label, value, ltr) in rows {
                if !value.trim().is_empty() {
                    details = details.child(kv_row(label, &value, ltr, pal));
                }
            }
            page = page.child(
                card_pad(pal, 20.0)
                    .w_full()
                    .gap(10.0)
                    .child(section_title("مشخصات", None, pal))
                    .child(details),
            );

            page = page.child(description_card(s, book, pal));

            if !book.tags.trim().is_empty() {
                page = page.child(
                    card_pad(pal, 16.0)
                        .w_full()
                        .gap(8.0)
                        .child(text("برچسب‌ها").font(medium(12.5)).color(pal.text))
                        .child(
                            text(book.tags.clone())
                                .font(body(12.0))
                                .color(pal.muted)
                                .wrap()
                                .w_full(),
                        ),
                );
            }

            if !s.detail.mirrors_open && book.download_url.is_none() && book.md5.len() != 32 {
                page = page.child(
                    text("برای این مورد لینک دانلود مستقیم در دسترس نیست؛ می‌توانی از صفحهٔ اصلی لایبجن جست‌وجو کنی.")
                        .font(body(11.5))
                        .color(pal.gold)
                        .wrap()
                        .max_w(600.0),
                );
            }
        }
    }
    page
}

pub fn bookmarks_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    page = page.child(page_title(
        "نشان‌شده‌ها",
        Some("کتاب‌هایی که برای بعد ذخیره کرده‌ای؛ روی دستگاه خودت در فهرست preferences.json نگه داشته می‌شوند"),
        pal,
    ));
    if s.prefs.bookmarks.is_empty() {
        page = page.child(empty_box(
            "هنوز چیزی ذخیره نکرده‌ای",
            "در صفحهٔ هر کتاب روی «نشان‌کردن» بزن تا اینجا ظاهر شود.",
            pal,
        ));
        return page;
    }
    let mut g = grid();
    for bookmark in &s.prefs.bookmarks {
        let book: Book = bookmark.into();
        let id = book.route_key();
        let saved_for_mark = bookmark.clone();
        g = g.child(
            col()
                .w_full()
                .min_w(0.0)
                .gap(6.0)
                .child(book_card(s, &book, pal))
                .child(row().w_full().justify_end().gap(6.0).child(small_button(
                    format!("bookmark-remove-{}", bookmark.id),
                    "حذف از نشان‌شده‌ها",
                    pal,
                    move |st: &mut State| {
                        st.prefs.bookmarks.retain(|b| b.id != saved_for_mark.id);
                        crate::core::storage::save_preferences(&st.prefs);
                        st.notify("از نشان‌شده‌ها حذف شد");
                    },
                ))),
        );
        let _ = id;
    }
    page = page.child(g);
    page
}

pub fn for_you_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    page = page.child(page_title(
        "پیشنهاد هوشمند",
        Some("یک موضوع، عنوان یا توضیح بنویس؛ اگر مدل معنایی آماده باشد، کتاب‌های واقعی جست‌وجو با شباهت معنایی رتبه‌بندی می‌شوند"),
        pal,
    ));
    let ai_state = s.core.ai_status();
    let (ai_label, ai_color) = match ai_state.state.as_str() {
        "ready" => ("مدل معنایی آماده", pal.emerald),
        "loading" => ("مدل معنایی در حال بارگذاری", pal.gold),
        "error" => ("خطای مدل معنایی", pal.rose),
        _ => {
            if s.core.model_status().state == "ready" {
                ("مدل معنایی در انتظار شروع", pal.gold)
            } else {
                ("مدل معنایی پس از دانلود مدل‌ها آماده می‌شود", pal.muted)
            }
        }
    };
    let input = field(&s.for_you_input, pal)
        .key("for-you-input")
        .grow(1.0)
        .single_line()
        .placeholder("مثلاً: کتاب‌هایی دربارهٔ تاریخ ایران معاصر", pal.muted)
        .on_edit(|st: &mut State| &mut st.for_you_input)
        .on_submit(|st: &mut State, _| st.start_for_you());
    page = page.child(
        card_pad(pal, 18.0)
            .w_full()
            .gap(12.0)
            .child(
                row()
                    .w_full()
                    .gap(10.0)
                    .center_y()
                    .child(input)
                    .child(button_with_icon(
                        "for-you-submit",
                        "پیشنهاد بده",
                        &icons::SPARKLE,
                        pal,
                        true,
                        |st: &mut State| st.start_for_you(),
                    )),
            )
            .child(
                row()
                    .flex_wrap()
                    .gap(8.0)
                    .center_y()
                    .child(badge(ai_label, ai_color, pal))
                    .child(
                        text(if ai_state.state == "ready" {
                            "رتبه‌بندی با embedding مدل Xenova/paraphrase-multilingual-MiniLM-L12-v2"
                                .to_string()
                        } else {
                            "تا آماده‌شدن مدل، نتایج جست‌وجوی ساده نمایش داده می‌شوند.".to_string()
                        })
                        .font(body(11.0))
                        .color(pal.muted)
                        .wrap()
                        .grow(1.0),
                    ),
            ),
    );
    if !s.for_you_query.is_empty() {
        page = page.child(
            text(format!("پیشنهادها برای: {}", s.for_you_query))
                .font(medium(12.5))
                .color(pal.muted),
        );
    }
    match &s.for_you {
        LoadState::Idle => {}
        LoadState::Loading => {
            page = page.child(loading_box("در حال جست‌وجو و رتبه‌بندی معنایی…", pal));
        }
        LoadState::Error(error) => {
            page = page.child(error_box(error, pal));
        }
        LoadState::Ready(items) => {
            if items.is_empty() {
                page = page.child(empty_box(
                    "پیشنهادی پیدا نشد",
                    "عبارت دیگری را امتحان کن.",
                    pal,
                ));
            } else {
                let mut g = grid();
                for book in items {
                    g = g.child(book_card(s, book, pal));
                }
                page = page.child(g);
            }
        }
    }
    page
}

pub fn batch_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    page = page.child(page_title(
        "جست‌وجوی دسته‌ای",
        Some("هر خط یک عبارت جست‌وجوست (حداکثر ۲۰ خط)؛ برای هر عبارت تعداد نتایج واقعی و خطاها نمایش داده می‌شود"),
        pal,
    ));
    let input = text_input(&s.batch_input, body(13.0))
        .key("batch-input")
        .placeholder("هر خط یک عبارت…", pal.muted)
        .h(170.0)
        .w_full()
        .padding(14.0)
        .radius(R_INNER)
        .fill(pal.surface2)
        .border(1.0, pal.border)
        .hover_border(pal.border.mix(pal.brand, 0.45))
        .focus_border(pal.brand)
        .caret(pal.brand, pal.brand_soft)
        .color(pal.text)
        .on_edit(|st: &mut State| &mut st.batch_input);
    page = page.child(
        card_pad(pal, 18.0).w_full().gap(12.0).child(input).child(
            row()
                .w_full()
                .gap(8.0)
                .center_y()
                .child(button_with_icon(
                    "batch-run",
                    if s.batch_running {
                        "در حال اجرا…"
                    } else {
                        "شروع جست‌وجوی دسته‌ای"
                    },
                    &icons::LIST,
                    pal,
                    true,
                    |st: &mut State| st.start_batch(),
                ))
                .child(
                    text("هر خط یک عبارت؛ نتایج در پس‌زمینه دریافت می‌شوند.")
                        .font(body(11.0))
                        .color(pal.muted)
                        .wrap()
                        .grow(1.0),
                ),
        ),
    );
    if s.batch_rows.is_empty() && !s.batch_running {
        page = page.child(empty_box(
            "هنوز جست‌وجویی انجام نشده",
            "چند عبارت را در کادر بالا بنویس و شروع کن.",
            pal,
        ));
    } else {
        let mut list = card_pad(pal, 8.0).w_full().gap(2.0);
        for (index, row_item) in s.batch_rows.iter().enumerate() {
            let mut line = row()
                .key(format!("batch-row-{index}"))
                .w_full()
                .gap(10.0)
                .center_y()
                .padding(10.0)
                .radius(R_INNER)
                .fill(pal.surface2)
                .child(
                    text(row_item.query.clone())
                        .font(medium(12.0))
                        .color(pal.text)
                        .grow(1.0)
                        .truncate(),
                );
            if let Some(error) = &row_item.error {
                line = line.child(
                    text(format!("خطا: {error}"))
                        .font(body(10.5))
                        .color(pal.rose)
                        .max_w(260.0)
                        .truncate(),
                );
            } else {
                line = line.child(badge(
                    &format!("{} نتیجه", format_number(row_item.count as u64)),
                    if row_item.found {
                        pal.emerald
                    } else {
                        pal.muted
                    },
                    pal,
                ));
            }
            list = list.child(line);
        }
        page = page.child(list);
    }
    page
}

pub fn status_view(s: &State, pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    let header = row()
        .w_full()
        .justify_between()
        .center_y()
        .child(
            page_title(
                "وضعیت سامانه",
                Some("بررسی زندهٔ آینه‌های لایبجن، وضعیت مدل‌های هوش مصنوعی و دانلود مدل‌ها"),
                pal,
            )
            .grow(1.0),
        )
        .child(button_with_icon(
            "status-refresh",
            "بررسی دوباره",
            &icons::REFRESH,
            pal,
            false,
            |st: &mut State| {
                st.status.probe = None;
                st.refresh_probe();
            },
        ));
    page = page.child(header);

    let probe = s.status.probe.as_ref();
    let mut probe_card = card_pad(pal, 18.0).w_full().gap(10.0);
    probe_card = probe_card.child(section_title(
        "بررسی زنده از این دستگاه",
        Some("چند دامنهٔ کاندید با یک درخواست کوچک واقعی به json.php آزموده می‌شوند"),
        pal,
    ));
    if let Some(result) = probe {
        let reachable = result.reachable;
        probe_card = probe_card.child(row().flex_wrap().gap(8.0).center_y().child(badge(
            if reachable {
                "بالادست در دسترس"
            } else {
                "بالادست پاسخ نداد"
            },
            if reachable { pal.emerald } else { pal.rose },
            pal,
        )));
        let mut attempts = col().w_full().gap(6.0);
        for attempt in &result.attempts {
            attempts = attempts.child(
                row()
                    .w_full()
                    .gap(8.0)
                    .center_y()
                    .padding(8.0)
                    .radius(R_INNER)
                    .fill(pal.surface2)
                    .child(badge(
                        if attempt.ok {
                            "پاسخ داد"
                        } else {
                            "پاسخ نداد"
                        },
                        if attempt.ok { pal.emerald } else { pal.rose },
                        pal,
                    ))
                    .child(
                        text(attempt.host.clone())
                            .font(crate::ui::theme::mono(11.5))
                            .color(pal.text)
                            .dir(Direction::Ltr)
                            .grow(1.0),
                    )
                    .child(
                        text(if attempt.ok {
                            format!("{} ms", format_number(attempt.latency_ms.unwrap_or(0)))
                        } else {
                            attempt.error.clone().unwrap_or_else(|| "خطا".into())
                        })
                        .font(body(11.0))
                        .color(pal.muted),
                    ),
            );
        }
        probe_card = probe_card.child(attempts);
    } else if s.status.loading {
        probe_card = probe_card.child(
            row()
                .gap(8.0)
                .center_y()
                .child(text("…").font(display(22.0)).color(pal.brand))
                .child(
                    text("در حال آزمودن آینه‌ها…")
                        .font(body(12.0))
                        .color(pal.muted),
                ),
        );
    } else {
        probe_card = probe_card.child(small_button(
            "status-probe",
            "شروع بررسی",
            pal,
            |st: &mut State| {
                st.refresh_probe();
            },
        ));
    }
    page = page.child(probe_card);

    // مدل‌ها
    let model = s.core.model_status();
    let percent = model.percent();
    let state_label = match model.state.as_str() {
        "ready" => ("دانلودشده و آماده", pal.emerald),
        "downloading" => ("در حال دانلود", pal.gold),
        "checking" => ("بررسی فایل‌ها", pal.gold),
        "error" => ("خطا در دانلود", pal.rose),
        _ => ("در انتظار شروع", pal.muted),
    };
    let mut models_card = card_pad(pal, 18.0).w_full().gap(10.0);
    models_card = models_card.child(
        row()
            .w_full()
            .flex_wrap()
            .justify_between()
            .center_y()
            .gap(8.0)
            .child(
                section_title(
                    "مدل‌های هوش مصنوعی (ترجمه و معنایی)",
                    Some("پس از نصب به‌صورت خودکار در پوشهٔ دادهٔ برنامه دانلود می‌شوند؛ فقط یک‌بار"),
                    pal,
                )
                .grow(1.0),
            )
            .child(badge(state_label.0, state_label.1, pal)),
    );
    models_card = models_card.child(progress_bar(
        percent / 100.0,
        if model.state == "error" {
            pal.rose
        } else {
            pal.brand
        },
        pal,
        8.0,
    ));
    let mut details = row().w_full().flex_wrap().justify_between().gap(8.0);
    details = details.child(
        text(format!(
            "{} از {} ({}٪)",
            format_bytes(model.downloaded_bytes),
            format_bytes(model.total_bytes),
            format_number(percent.round() as u64)
        ))
        .font(medium(11.5))
        .color(pal.text),
    );
    if model.state == "downloading" && model.speed_bps > 1024 {
        let mut speed = format!("{} در ثانیه", format_bytes(model.speed_bps));
        if let Some(eta) = model.eta_seconds {
            speed.push_str(&format!(" · حدود {}", format_duration(eta)));
        }
        details = details.child(text(speed).font(medium(11.0)).color(pal.muted));
    } else if model.state == "ready" {
        details = details.child(
            text(format!(
                "{} فایل آماده",
                format_number(crate::core::models::MODEL_FILES.len() as u64)
            ))
            .font(medium(11.0))
            .color(pal.muted),
        );
    }
    models_card = models_card.child(details);
    if !model.current_file.is_empty() {
        models_card = models_card.child(
            text(model.current_file.clone())
                .font(crate::ui::theme::mono(10.5))
                .color(pal.muted)
                .dir(Direction::Ltr)
                .truncate(),
        );
    }
    if let Some(error) = &model.error {
        models_card = models_card.child(
            text(error.clone())
                .font(body(11.5))
                .color(pal.rose)
                .wrap()
                .w_full()
                .dir(Direction::Auto),
        );
    }
    models_card = models_card.child(
        row()
            .w_full()
            .flex_wrap()
            .gap(8.0)
            .center_y()
            .child(
                text(format!("مسیر کش: {}", model.cache_dir))
                    .font(crate::ui::theme::mono(10.0))
                    .color(pal.muted)
                    .dir(Direction::Ltr)
                    .grow(1.0)
                    .truncate(),
            )
            .child(small_button(
                "models-retry",
                "تلاش دوباره",
                pal,
                |st: &mut State| {
                    st.core.retry_models();
                },
            )),
    );
    page = page.child(models_card);

    // هوش مصنوعی
    let ai = s.core.ai_status();
    let ai_label = match ai.state.as_str() {
        "ready" => ("آماده", pal.emerald),
        "loading" => ("در حال بارگذاری", pal.gold),
        "error" => ("خطا (موتور جایگزین یا بدون ترجمه)", pal.rose),
        _ => ("در انتظار مدل‌ها", pal.muted),
    };
    let mut ai_card = card_pad(pal, 18.0).w_full().gap(8.0);
    ai_card = ai_card.child(
        row().w_full().flex_wrap().justify_between().center_y().gap(8.0)
            .child(section_title(
                "موتور هوش مصنوعی محلی",
                Some("Xenova/paraphrase-multilingual-MiniLM-L12-v2 برای embedding (ONNX Runtime) و IRIS-Translate 1.0 برای ترجمهٔ انگلیسی→فارسی (CTranslate2)؛ زبان‌های دیگر با مدل محوری QuickMT در صورت نیاز"),
                pal,
            ).grow(1.0))
            .child(badge(ai_label.0, ai_label.1, pal)),
    );
    if ai.load_ms > 0 {
        ai_card = ai_card.child(
            text(format!(
                "زمان بارگذاری مدل‌ها: {} ثانیه",
                format_number(ai.load_ms / 1000)
            ))
            .font(body(11.5))
            .color(pal.muted),
        );
    }
    if let Some(error) = &ai.error {
        ai_card = ai_card.child(
            text(error.clone())
                .font(body(11.5))
                .color(pal.gold)
                .wrap()
                .w_full()
                .dir(Direction::Auto),
        );
    }
    ai_card = ai_card.child(
        text(
            "همهٔ پردازش‌های هوش مصنوعی روی همین دستگاه و بدون ارسال متن کتاب‌ها به سرور انجام می‌شود.",
        )
        .font(body(11.0))
        .color(pal.muted)
        .wrap()
        .w_full(),
    );
    page = page.child(ai_card);

    page
}

pub fn about_view(pal: &Palette) -> El {
    let mut page = col().w_full().gap(16.0);
    page = page.child(page_title(
        "دربارهٔ کتابخانهٔ فارسی",
        Some("نسخهٔ بومی، سریع و راست‌به‌چپ Library Genesis با Rune و Rust"),
        pal,
    ));
    let items: Vec<(&str, &str)> = vec![
        (
            "داده‌ها",
            "همهٔ اطلاعات از index.php، json.php، file.php، ads.php و rss.php لایبجن خوانده می‌شود؛ هیچ نتیجهٔ ساختگی ساخته نمی‌شود.",
        ),
        (
            "آینه‌ها",
            "فهرست دامنه‌های سالم از libgen.help گرفته می‌شود و در صورت خطا یا کندی، درخواست به‌صورت پلکانی به آینه‌های بعدی می‌رود.",
        ),
        (
            "جلدها",
            "ابتدا از همهٔ آینه‌های لایبجن و سپس از Open Library تلاش می‌شود؛ تا آماده‌شدن جلد واقعی، جایگزین رنگی نمایش داده می‌شود و جلد آماده‌شده دیگر عوض نمی‌شود.",
        ),
        (
            "هوش مصنوعی",
            "مدل‌های embedding و ترجمه در اولین اجرا (حدود ۳۶۹ مگابایت) دانلود و در پوشهٔ دادهٔ برنامه کش می‌شوند. ترجمهٔ انگلیسی با IRIS-Translate 1.0 (۲۴۹ مگابایت) روی CTranslate2 انجام می‌شود و برای زبان‌های دیگر مدل محوری QuickMT فقط هنگام نیاز دانلود می‌شود. ترجمهٔ کامل توضیحات بخش‌به‌بخش و تدریجی نمایش داده می‌شود و متن اصلی همیشه بدون تغییر می‌ماند.",
        ),
        (
            "حریم خصوصی",
            "نشان‌شده‌ها و تنظیمات فقط روی دستگاه تو ذخیره می‌شوند؛ برنامه هیچ حسابرسی یا داده‌ای به سرور خودش نمی‌فرستد.",
        ),
        (
            "فونت‌ها",
            "وزیرمتن و دست‌خط داخل برنامه جاسازی شده‌اند و از اولین فریم بدون فلش فونت نمایش داده می‌شوند.",
        ),
    ];
    let mut card_el = card_pad(pal, 22.0).w_full().gap(14.0);
    for (title, description) in items {
        card_el = card_el.child(
            col()
                .gap(4.0)
                .w_full()
                .child(text(title.to_string()).font(medium(13.0)).color(pal.text))
                .child(
                    text(description.to_string())
                        .font(body(12.0))
                        .color(pal.muted)
                        .wrap()
                        .w_full(),
                ),
        );
    }
    page = page.child(card_el);
    page = page.child(
        card_pad(pal, 16.0)
            .w_full()
            .gap(6.0)
            .child(
                text(format!("نسخهٔ برنامه: {}", env!("CARGO_PKG_VERSION")))
                    .font(medium(12.0))
                    .color(pal.text)
                    .dir(Direction::Rtl),
            )
            .child(
                text("پروژهٔ آزاد و متن‌باز؛ کتاب‌ها متعلق به نویسندگان و ناشران آن‌ها هستند.")
                    .font(body(11.5))
                    .color(pal.muted)
                    .wrap()
                    .w_full(),
            ),
    );
    page
}

pub fn view_for_page(s: &State, pal: &Palette) -> El {
    match s.page {
        Page::Home => home_view(s, pal),
        Page::Search => search_view(s, pal),
        Page::Latest => latest_view(s, pal),
        Page::Detail => detail_view(s, pal),
        Page::Bookmarks => bookmarks_view(s, pal),
        Page::ForYou => for_you_view(s, pal),
        Page::Batch => batch_view(s, pal),
        Page::Status => status_view(s, pal),
        Page::About => about_view(pal),
    }
}

pub fn _color_unused(_: Color) {}
