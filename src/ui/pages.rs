use rune::{Align, Color, Direction, El, col, el, icon, row, text, text_input};

use crate::app::{LoadState, Page, State, TranslateState};
use crate::core::format::{display_size, format_bytes, format_duration, format_number};
use crate::core::storage::SavedBook;
use crate::core::types::{Book, LatestBook, SearchQuery};
use crate::ui::components::{
    Variant, apply_variant, badge, book_card, book_row, button, button_toggle, button_with_icon,
    chip, cover_art, cover_el, empty_box, error_box, field, ghost_button, ghost_small_button,
    icon_button, kv_row, link_button, loading_box, meta_badges, meta_tag, page_title, progress_bar,
    section_title, sheet, skeleton_grid, small_button, subtle_small_button, variant_style,
};
use crate::ui::icons;
use crate::ui::theme::{
    CTRL_MD, CTRL_SM, DETAIL_COVER_H, DETAIL_COVER_W, GRID_GAP, GRID_MIN, ICON_SM, ICON_XS,
    Palette, PROGRESS_H, R_INNER, TEXTAREA_H, body, bold, display, medium, mono, sans, sp,
};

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

const SORTS: &[(&str, &str)] = &[
    ("", "مرتبط‌ترین"),
    ("title", "عنوان"),
    ("author", "نویسنده"),
    ("publisher", "ناشر"),
    ("year", "سال"),
    ("time_added", "تازه‌ترین"),
    ("filesize", "حجم"),
    ("extension", "قالب"),
];

fn grid_cols() -> El {
    // auto_fill (نه auto_fit) تا با یک یا چند نتیجه، کارت‌ها به عرض کل صفحه کشیده نشوند.
    // شبکه‌های جلد محور با فاصلهٔ سفید از هم جدا می‌شوند، نه با خط و کادر.
    el().w_full().auto_fill_columns(GRID_MIN).gap(GRID_GAP)
}

fn soft_divider(pal: &Palette) -> El {
    el().w_full().h(sp(0.25)).fill(pal.border)
}

fn filter_panel(s: &State, pal: &Palette) -> El {
    let mut langs = row().flex_wrap().gap(sp(0.5)).w_full();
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
    let mut exts = row().flex_wrap().gap(sp(0.5)).w_full();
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
    let mut sizes = row().flex_wrap().gap(sp(0.5)).w_full();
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
        .label("سال نشر")
        .w(sp(26.0))
        .h(CTRL_SM)
        .placeholder("مثلاً 2020", pal.muted)
        .on_edit(|st: &mut State| &mut st.filter_year);
    let author = field(&s.filter_author, pal)
        .key("filter-author")
        .label("نام نویسنده")
        .w(sp(42.5))
        .h(CTRL_SM)
        .placeholder("نام نویسنده", pal.muted)
        .on_edit(|st: &mut State| &mut st.filter_author);
    let publisher = field(&s.filter_publisher, pal)
        .key("filter-publisher")
        .label("نام ناشر")
        .w(sp(42.5))
        .h(CTRL_SM)
        .placeholder("نام ناشر", pal.muted)
        .on_edit(|st: &mut State| &mut st.filter_publisher);

    col()
        .key("filter-panel")
        .w_full()
        .padding(sp(2.5))
        .gap(sp(2.0))
        .child(
            col()
                .key("filter-langs")
                .gap(sp(1.0))
                .w_full()
                .child(text("زبان").font(medium(10.5)).color(pal.text))
                .child(langs),
        )
        .child(
            col()
                .key("filter-exts")
                .gap(sp(1.0))
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .pt(sp(2.0))
                .child(text("نوع فایل").font(medium(10.5)).color(pal.text))
                .child(exts),
        )
        .child(
            col()
                .key("filter-sizes")
                .gap(sp(1.0))
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .pt(sp(2.0))
                .child(text("حجم فایل").font(medium(10.5)).color(pal.text))
                .child(sizes),
        )
        .child(
            row()
                .key("filter-fields")
                .w_full()
                .flex_wrap()
                .gap(sp(2.5))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .pt(sp(2.0))
                .child(
                    col()
                        .gap(sp(0.75))
                        .child(text("سال نشر (میلادی)").font(medium(10.0)).color(pal.muted))
                        .child(year),
                )
                .child(
                    col()
                        .gap(sp(0.75))
                        .child(text("نویسنده").font(medium(10.0)).color(pal.muted))
                        .child(author),
                )
                .child(
                    col()
                        .gap(sp(0.75))
                        .child(text("ناشر").font(medium(10.0)).color(pal.muted))
                        .child(publisher),
                ),
        )
        .child(
            row()
                .key("filter-actions")
                .w_full()
                .justify_between()
                .center_y()
                .gap(sp(2.0))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .pt(sp(2.0))
                .child(
                    text("فیلترها خودکار به جست‌وجوی گوگل‌مانند اضافه می‌شوند.")
                        .font(body(10.0))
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
        .label("جست‌وجوی کتاب")
        .grow(1.0)
        .h(CTRL_MD)
        .placeholder("نام کتاب، نویسنده یا موضوع…", pal.muted)
        .on_edit(|st: &mut State| &mut st.query_input)
        .on_submit(|st: &mut State, _| st.run_search(None));
    row()
        .key(format!("{key}-bar"))
        .w_full()
        .gap(sp(1.5))
        .center_y()
        .child(input)
        .child(button_with_icon(
            format!("{key}-submit"),
            "جست‌وجو",
            &icons::SEARCH,
            Variant::Solid,
            pal,
            |st: &mut State| st.run_search(None),
        ))
        .child(icon_button(
            format!("{key}-filters"),
            "فیلترها",
            &icons::FILTER,
            pal,
            s.filters_open,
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

fn topics_row(s: &State, pal: &Palette) -> El {
    let mut topics = row().flex_wrap().gap(sp(1.0)).w_full();
    for topic in [
        "برنامه‌نویسی",
        "هوش مصنوعی",
        "تاریخ",
        "فلسفه",
        "رمان",
        "ریاضی",
        "پزشکی",
        "روان‌شناسی",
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
    topics
}

fn ai_status_badge(s: &State, pal: &Palette) -> El {
    let ai = s.core.ai_status();
    let model = s.core.model_status();
    let (label, color) = if ai.state == "ready" {
        ("هوش مصنوعی محلی آماده", pal.emerald)
    } else if model.state == "downloading" || model.state == "checking" {
        ("آماده‌سازی مدل‌ها", pal.gold)
    } else if ai.state == "error" {
        ("خطای مدل هوش مصنوعی", pal.rose)
    } else {
        ("هوش مصنوعی محلی", pal.muted)
    };
    row()
        .gap(sp(1.25))
        .center_y()
        .child(badge(label, color, pal))
}

pub fn home_view(s: &State, pal: &Palette) -> El {
    // صفحهٔ تصویرمحور: گروه‌ها با فاصله از هم جدا می‌شوند؛ جلدها بدون کادر و خط‌اند.
    let mut page = col().key("home-page").w_full().gap(sp(4.0));

    let header = row()
        .key("home-header")
        .w_full()
        .flex_wrap()
        .justify_between()
        .center_y()
        .gap(sp(2.0))
        .child(
            col()
                .gap(sp(0.25))
                .grow(1.0)
                .min_w(sp(55.0))
                .child(text("کتابخانهٔ فارسی").font(display(24.0)).color(pal.text))
                .child(
                    text("جست‌وجو در میلیون‌ها کتاب، مقاله و مجلهٔ Library Genesis")
                        .font(body(11.0))
                        .color(pal.muted),
                ),
        )
        .child(ai_status_badge(s, pal));
    page = page.child(header);

    let mut search_block = col()
        .key("home-search")
        .w_full()
        .gap(sp(2.0))
        .child(search_bar(s, pal, "home"));
    let filters = active_filter_labels(s);
    if !filters.is_empty() {
        let mut chips = row().flex_wrap().gap(sp(1.0)).w_full();
        for (index, label) in filters.iter().enumerate() {
            chips = chips.child(badge(label, pal.brand, pal).key(format!("active-filter-{index}")));
        }
        search_block = search_block.child(chips);
    }
    search_block = search_block.child(
        row()
            .key("home-topics")
            .w_full()
            .gap(sp(2.0))
            .center_y()
            .child(
                text("پرجست‌وجو:")
                    .font(medium(10.0))
                    .color(pal.muted)
                    .shrink(),
            )
            .child(topics_row(s, pal).grow(1.0)),
    );
    page = page.child(search_block);
    if s.filters_open {
        page = page.child(sheet(pal).key("home-filters").child(filter_panel(s, pal)));
    }

    let latest_header = row()
        .key("home-latest-header")
        .w_full()
        .justify_between()
        .center_y()
        .gap(sp(2.0))
        .pt(sp(3.0))
        .pb(sp(2.5))
        .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
        .child(
            row()
                .gap(sp(1.75))
                .center_y()
                .child(icon(&icons::CLOCK, ICON_SM).color(pal.brand))
                .child(
                    section_title(
                        "تازه‌ترین کتاب‌ها",
                        Some("آخرین فایل‌های اضافه‌شده به Library Genesis"),
                        pal,
                    )
                    .grow(1.0),
                ),
        )
        .child(link_button(
            "home-all-latest",
            "همهٔ تازه‌ها",
            &icons::FORWARD,
            pal,
            |st: &mut State| {
                st.navigate(Page::Latest);
                if !matches!(st.latest, LoadState::Ready(_)) {
                    st.load_latest(1);
                }
            },
        ));
    let mut latest_section = col()
        .key("home-latest-section")
        .w_full()
        .gap(sp(0.0))
        .child(latest_header);

    match &s.latest {
        LoadState::Idle | LoadState::Loading => {
            latest_section = latest_section.child(
                col()
                    .key("home-latest-loading")
                    .w_full()
                    .gap(sp(2.0))
                    .child(loading_box("در حال دریافت تازه‌ترین کتاب‌ها…", pal).px(0.0))
                    .child(skeleton_grid(pal, 10)),
            );
        }
        LoadState::Error(error) => {
            latest_section = latest_section.child(
                col()
                    .key("home-latest-error")
                    .w_full()
                    .gap(sp(2.0))
                    .child(error_box(error, pal))
                    .child(row().w_full().justify_end().child(small_button(
                        "home-latest-retry",
                        "تلاش دوباره",
                        pal,
                        |st: &mut State| st.load_latest(1),
                    ))),
            );
        }
        LoadState::Ready(items) => {
            if items.is_empty() {
                latest_section = latest_section.child(
                    empty_box(
                        "کتاب تازه‌ای نیست",
                        "فعلاً موردی از فید RSS دریافت نشد.",
                        pal,
                    )
                    .key("home-latest-empty"),
                );
            } else {
                let mut g = grid_cols().key("home-latest-grid");
                for item in items.iter().take(10) {
                    let book = latest_to_book(item);
                    g = g.child(book_card(s, &book, pal));
                }
                latest_section = latest_section.child(g);
            }
        }
    }
    page.child(latest_section)
}


fn sort_toolbar(s: &State, pal: &Palette) -> El {
    let mut chips = row().flex_wrap().gap(sp(0.5)).center_y();
    for (value, label) in SORTS {
        let active = s.sort_order == *value;
        let v = value.to_string();
        chips = chips.child(chip(
            format!("sort-{value}"),
            label,
            active,
            pal,
            move |st: &mut State| st.set_sort(&v),
        ));
    }
    let direction_icon = if s.sort_dir == "desc" {
        &icons::ARROW_DOWN
    } else {
        &icons::ARROW_UP
    };
    let mut tools = row().flex_wrap().gap(sp(1.0)).center_y();
    if !s.sort_order.is_empty() {
        tools = tools.child(icon_button(
            "sort-dir",
            if s.sort_dir == "desc" {
                "نزولی؛ برای صعودی کلیک کنید"
            } else {
                "صعودی؛ برای نزولی کلیک کنید"
            },
            direction_icon,
            pal,
            false,
            |st: &mut State| st.toggle_sort_dir(),
        ));
    }
    tools = tools
        .child(icon_button(
            "view-grid",
            "نمای شبکه‌ای",
            &icons::GRID,
            pal,
            s.search_view != "list",
            |st: &mut State| st.set_search_view("grid"),
        ))
        .child(icon_button(
            "view-list",
            "نمای لیستی",
            &icons::LIST_VIEW,
            pal,
            s.search_view == "list",
            |st: &mut State| st.set_search_view("list"),
        ));

    let sort_head = row()
        .flex_wrap()
        .gap(sp(0.75))
        .center_y()
        .child(icon(&icons::SORT, ICON_XS).color(pal.muted))
        .child(
            text("مرتب‌سازی")
                .font(medium(10.0))
                .color(pal.muted)
                .shrink(),
        )
        .child(chips);

    col()
        .key("sort-toolbar")
        .w_full()
        .gap(0.0)
        .px(sp(2.5))
        .py(sp(1.25))
        .child(
            row()
                .w_full()
                .flex_wrap()
                .justify_between()
                .center_y()
                .gap(sp(1.5))
                .child(sort_head)
                .child(tools),
        )
}

fn search_summary(result: &crate::core::types::SearchResult, pal: &Palette) -> El {
    let mut info = row()
        .key("search-summary")
        .w_full()
        .flex_wrap()
        .gap(sp(1.5))
        .center_y()
        .px(sp(2.5))
        .py(sp(1.5));
    info = info
        .child(
            text(format!("{} نتیجه", format_number(result.total as u64)))
                .font(bold(12.5))
                .color(pal.text),
        )
        .child(
            text(format!(
                "صفحهٔ {} از {}",
                format_number(result.page as u64),
                format_number(result.pages.max(1) as u64)
            ))
            .font(body(10.5))
            .color(pal.muted),
        )
        .child(badge(&format!("پرس‌وجو: {}", result.query), pal.brand, pal));
    for (label, count) in &result.counts {
        info = info.child(badge(
            &format!("{label}: {}", format_number(*count as u64)),
            pal.muted,
            pal,
        ));
    }
    info
}

pub fn search_view(s: &State, pal: &Palette) -> El {
    // نمای جست‌وجو: کنترل‌ها در یک گروه خط‌دار؛ نتیجهٔ شبکه‌ای با فاصله (تصویرمحور)
    // و نتیجهٔ لیستی با ردیف‌های خط‌دار نمایش داده می‌شود.
    let mut page = col().w_full().gap(sp(3.0));

    let mut controls = sheet(pal).key("search-controls");
    controls = controls.child(
        el()
            .key("search-bar-row")
            .w_full()
            .padding(sp(2.5))
            .child(search_bar(s, pal, "search-page")),
    );
    if s.filters_open {
        controls = controls.child(
            el()
                .key("search-filter-cell")
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(filter_panel(s, pal)),
        );
    }
    if let LoadState::Ready(result) = &s.search {
        controls = controls.child(
            el()
                .key("search-toolbar-cell")
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(sort_toolbar(s, pal)),
        );
        controls = controls.child(
            el()
                .key("search-summary-cell")
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(search_summary(result, pal)),
        );
    }
    page = page.child(controls);

    match &s.search {
        LoadState::Idle => page.child(empty_box(
            "عبارتی برای جست‌وجو وارد کن",
            "می‌توانی از کادر بالا یا صفحهٔ اصلی جست‌وجو را شروع کنی.",
            pal,
        )),
        LoadState::Loading => page.child(
            col()
                .key("search-loading")
                .w_full()
                .gap(sp(2.0))
                .child(loading_box("در حال جست‌وجو در آینه‌های لایبجن…", pal).px(0.0))
                .child(skeleton_grid(pal, 10)),
        ),
        LoadState::Error(error) => page.child(
            col()
                .key("search-error")
                .w_full()
                .gap(sp(2.0))
                .child(error_box(error, pal))
                .child(row().w_full().justify_end().child(small_button(
                    "search-retry",
                    "تلاش دوباره",
                    pal,
                    |st: &mut State| st.run_search(None),
                ))),
        ),
        LoadState::Ready(result) => {
            let results = if result.items.is_empty() {
                empty_box(
                    "نتیجه‌ای پیدا نشد",
                    "عبارت یا فیلترها را تغییر بده و دوباره امتحان کن.",
                    pal,
                )
                .key("search-empty")
            } else if s.search_view == "list" {
                let total = result.items.len();
                let mut list = sheet(pal).key("search-list");
                for (index, book) in result.items.iter().enumerate() {
                    list = list.child(book_row(s, book, pal, index + 1 < total));
                }
                list
            } else {
                let mut g = grid_cols().key("search-grid");
                for book in &result.items {
                    g = g.child(book_card(s, book, pal));
                }
                g
            };
            page = page.child(results);

            let mut nav = row()
                .key("search-pager")
                .w_full()
                .justify_center()
                .gap(sp(2.0))
                .pt(sp(0.5));
            if result.page > 1 {
                nav = nav.child(small_button(
                    "search-prev",
                    "صفحهٔ قبل",
                    pal,
                    |st: &mut State| st.change_search_page(-1),
                ));
            }
            nav = nav.child(
                text(format!(
                    "{} از {}",
                    format_number(result.page as u64),
                    format_number(result.pages.max(1) as u64)
                ))
                .font(medium(11.0))
                .color(pal.muted),
            );
            if result.page < result.pages.max(1) {
                nav = nav.child(small_button(
                    "search-next",
                    "صفحهٔ بعد",
                    pal,
                    |st: &mut State| st.change_search_page(1),
                ));
            }
            page.child(nav)
        }
    }
}

pub fn latest_view(s: &State, pal: &Palette) -> El {
    // صفحهٔ تصویرمحور: فاصلهٔ سفید بین گروه‌ها و کارت‌های بدون کادر.
    let mut page = col().key("latest-page").w_full().gap(sp(4.0));
    let header = row()
        .key("latest-header")
        .w_full()
        .justify_between()
        .center_y()
        .gap(sp(2.0))
        .pb(sp(2.5))
        .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
        .child(
            page_title(
                "تازه‌ترین کتاب‌ها",
                Some("جدیدترین فایل‌های اضافه‌شده به Library Genesis از فید RSS"),
                pal,
            )
            .grow(1.0),
        )
        .child(button_with_icon(
            "latest-refresh",
            "به‌روزرسانی",
            &icons::REFRESH,
            Variant::Outline,
            pal,
            |st: &mut State| st.load_latest(1),
        ));
    page = page.child(header);
    match &s.latest {
        LoadState::Idle | LoadState::Loading => {
            page = page.child(
                col()
                    .key("latest-loading")
                    .w_full()
                    .gap(sp(2.0))
                    .child(loading_box("در حال دریافت تازه‌ترین کتاب‌ها…", pal).px(0.0))
                    .child(skeleton_grid(pal, 15)),
            );
        }
        LoadState::Error(error) => {
            page = page.child(
                col()
                    .key("latest-error")
                    .w_full()
                    .gap(sp(2.0))
                    .child(error_box(error, pal))
                    .child(row().w_full().justify_end().child(small_button(
                        "latest-retry",
                        "تلاش دوباره",
                        pal,
                        |st: &mut State| st.load_latest(st.latest_page.max(1)),
                    ))),
            );
        }
        LoadState::Ready(items) => {
            if items.is_empty() {
                page = page.child(
                    empty_box(
                        "کتابی پیدا نشد",
                        "فعلاً موردی در فید تازه‌ها نیست.",
                        pal,
                    )
                    .key("latest-empty"),
                );
            } else {
                let mut g = grid_cols().key("latest-grid");
                for item in items {
                    let book = latest_to_book(item);
                    g = g.child(book_card(s, &book, pal));
                }
                page = page.child(g);
            }
            let mut nav = row()
                .key("latest-pager")
                .w_full()
                .justify_center()
                .gap(sp(2.0))
                .pt(sp(0.5));
            if s.latest_page > 1 {
                nav = nav.child(small_button(
                    "latest-prev",
                    "صفحهٔ قبل",
                    pal,
                    |st: &mut State| {
                        let page = st.latest_page.saturating_sub(1).max(1);
                        st.load_latest(page);
                    },
                ));
            }
            nav = nav.child(
                text(format!("صفحهٔ {}", format_number(s.latest_page as u64)))
                    .font(medium(11.0))
                    .color(pal.muted),
            );
            nav = nav.child(small_button(
                "latest-next",
                "صفحهٔ بعد",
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
    let mut row_el = row().flex_wrap().justify_start().gap(sp(0.75)).w_full();
    if !book.extension.is_empty() {
        row_el = row_el.child(meta_tag(&book.extension.to_uppercase(), pal));
    }
    if !book.language.is_empty() {
        row_el = row_el.child(meta_tag(&book.language, pal));
    }
    if !book.year.is_empty() {
        row_el = row_el.child(meta_tag(&book.year, pal));
    }
    if !book.pages.is_empty() {
        row_el = row_el.child(meta_tag(&format!("{} صفحه", book.pages), pal));
    }
    if !book.size.is_empty() {
        row_el = row_el.child(meta_tag(&display_size(&book.size), pal));
    }
    row_el
}

fn description_card(s: &State, book: &Book, pal: &Palette) -> El {
    let mut card_el = col().w_full().padding(sp(3.0)).gap(sp(2.0));
    card_el = card_el.child(section_title(
        "دربارهٔ کتاب",
        Some("ترجمهٔ فارسی در صورت آماده‌بودن مدل، در کنار متن اصلی بدون تغییر"),
        pal,
    ));
    match &s.detail.translation {
        TranslateState::Idle => {
            if book.description.trim().is_empty() {
                card_el = card_el.child(
                    text("توضیحی برای این کتاب ثبت نشده است.")
                        .font(body(11.5))
                        .color(pal.muted),
                );
            } else {
                card_el = card_el.child(
                    text("در حال آماده‌شدن ترجمهٔ فارسی… (متن اصلی پایین‌تر موجود است)")
                        .font(body(11.5))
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
            let mut block = col().gap(sp(1.5)).w_full();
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
                .child(text(label).font(medium(11.0)).color(pal.violet))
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
                    4.0,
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
                    .font(sans(12.5, 450.0))
                    .color(pal.text)
                    .wrap()
                    .selectable(true)
                    .w_full(),
            );
            card_el = card_el.child(block);
        }
        TranslateState::Ready { text: translated } => {
            let block = col()
                .gap(sp(1.5))
                .w_full()
                .child(
                    row()
                        .w_full()
                        .justify_between()
                        .center_y()
                        .child(text("ترجمهٔ فارسی").font(medium(11.0)).color(pal.violet))
                        .child(badge("کامل", pal.emerald, pal)),
                )
                .child(
                    text(translated.clone())
                        .font(sans(12.5, 450.0))
                        .color(pal.text)
                        .wrap()
                        .selectable(true)
                        .w_full(),
                );
            card_el = card_el.child(block);
        }
        TranslateState::Error(error) => {
            let mut block = col()
                .gap(sp(1.5))
                .w_full()
                .child(text("ترجمهٔ فارسی در دسترس نیست").font(medium(11.0)).color(pal.gold))
                .child(
                    text(error.clone())
                        .font(body(11.0))
                        .color(pal.muted)
                        .wrap()
                        .w_full(),
                );
            block = block.child(el().self_start().child(subtle_small_button(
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
        let mut original = col().gap(sp(1.25)).w_full();
        original = original.child(text("متن اصلی").font(medium(11.0)).color(pal.muted));
        original = original.child(
            text(book.description.clone())
                .font(sans(12.0, 400.0))
                .color(pal.text)
                .wrap()
                .dir_by_paragraph()
                .selectable(true)
                .w_full(),
        );
        card_el = card_el.child(
            col()
                .gap(sp(1.5))
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .pt(sp(2.0))
                .child(original),
        );
    }
    card_el
}

fn download_inline(s: &State, book: &Book, pal: &Palette) -> El {
    let Some(task) = s.core.download_task(&book.id) else {
        return col();
    };
    let mut block = col().gap(sp(1.0)).w_full();
    if task.state == "downloading" {
        let percent = task.percent();
        block = block.child(
            row()
                .key("dl-active-head")
                .w_full()
                .justify_between()
                .center_y()
                .child(
                    text(format!("در حال دانلود در برنامه · {}٪", format_number(percent as u64)))
                        .font(medium(10.5))
                        .color(pal.brand),
                )
                .child(
                    text(format!(
                        "{} / {}",
                        format_bytes(task.downloaded),
                        format_bytes(task.total)
                    ))
                    .font(mono(9.5))
                    .color(pal.muted)
                    .dir(Direction::Ltr),
                ),
        );
        block = block.child(progress_bar(task.fraction(), pal.brand, pal, PROGRESS_H).key("dl-active-bar"));
        if task.speed_bps > 1024 {
            block = block.child(
                text(format!("سرعت: {}/s", format_bytes(task.speed_bps)))
                    .key("dl-active-speed")
                    .font(body(10.0))
                    .color(pal.muted),
            );
        }
    } else if task.state == "done" {
        block = block.child(
            row()
                .key("dl-done-row")
                .flex_wrap()
                .gap(sp(2.0))
                .center_y()
                .child(icon(&icons::DOWNLOADED, ICON_SM).color(pal.emerald))
                .child(
                    text(format!("دانلود شد · {}", task.filename))
                        .font(medium(10.5))
                        .color(pal.emerald)
                        .grow(1.0)
                        .truncate(),
                )
                .child(subtle_small_button(
                    "detail-open-folder",
                    "پوشهٔ دانلود",
                    pal,
                    {
                        let path = task.path.clone();
                        move |st: &mut State| st.open_downloads(Some(path.clone()))
                    },
                )),
        );
    } else {
        block = block.child(
            row()
                .key("dl-error-row")
                .flex_wrap()
                .gap(sp(2.0))
                .center_y()
                .child(icon(&icons::ALERT, ICON_XS).color(pal.rose))
                .child(
                    text(task.error.clone().unwrap_or_else(|| "دانلود ناموفق بود".into()))
                        .font(body(10.5))
                        .color(pal.rose)
                        .wrap()
                        .grow(1.0),
                )
                .child(subtle_small_button(
                    "detail-download-retry",
                    "تلاش دوباره",
                    pal,
                    {
                        let id = task.id;
                        move |st: &mut State| st.retry_download(id)
                    },
                )),
        );
    }
    el()
        .key("detail-download-inline")
        .w_full()
        .pt(sp(2.0))
        .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
        .child(block)
}

fn detail_skeleton(pal: &Palette) -> El {
    let cover = el()
        .key("detail-skel-cover")
        .w(DETAIL_COVER_W)
        .h(DETAIL_COVER_H)
        .shrink()
        .clip_rounded(R_INNER)
        .fill(pal.surface2)
        .border(1.0, pal.border)
        .child(cover_art("detail-skel", "detail", pal, "", true));
    let info = col()
        .grow(1.0)
        .min_w(0.0)
        .gap(sp(2.25))
        .child(el().w_frac(0.72).h(sp(5.5)).fill(pal.surface2))
        .child(el().w_frac(0.42).h(sp(3.25)).fill(pal.surface2))
        .child(
            row()
                .gap(sp(1.25))
                .child(el().w(sp(12.5)).h(sp(4.75)).fill(pal.surface2))
                .child(el().w(sp(16.0)).h(sp(4.75)).fill(pal.surface2))
                .child(el().w(sp(12.0)).h(sp(4.75)).fill(pal.surface2)),
        )
        .child(
            row()
                .gap(sp(1.5))
                .child(el().w(sp(28.0)).h(sp(8.0)).fill(pal.surface2))
                .child(el().w(sp(23.0)).h(sp(8.0)).fill(pal.surface2)),
        );
    row()
        .key("detail-skeleton")
        .w_full()
        .gap(sp(3.5))
        .padding(sp(3.0))
        .items_start()
        .child(cover)
        .child(info)
}

pub fn detail_view(s: &State, pal: &Palette) -> El {
    let mut sh = sheet(pal).key("detail-sheet");
    let mut top = row()
        .key("detail-top")
        .w_full()
        .gap(sp(1.0))
        .center_y()
        .px(sp(1.5))
        .py(sp(1.0));
    top = top.child(ghost_button(
        "detail-back",
        "بازگشت",
        &icons::BACK,
        pal,
        |st: &mut State| {
            let back = st.previous_page;
            st.page = if back == Page::Detail {
                Page::Home
            } else {
                back
            };
        },
    ));
    top = top.child(el().grow(1.0));
    if matches!(s.detail.book, LoadState::Ready(_)) {
        top = top.child(icon_button(
            "detail-refresh",
            "به‌روزرسانی جزئیات",
            &icons::REFRESH,
            pal,
            false,
            |st: &mut State| st.retry_detail(),
        ));
    }
    sh = sh.child(top);

    match &s.detail.book {
        LoadState::Idle | LoadState::Loading => {
            sh = sh.child(
                col()
                    .key("detail-loading")
                    .w_full()
                    .gap(0.0)
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                    .child(
                        text("در حال دریافت جزئیات کتاب…")
                            .font(body(10.5))
                            .color(pal.muted)
                            .align(Align::Start)
                            .w_full()
                            .px(sp(3.0))
                            .py(sp(1.75))
                            .border_sides([0.0, 0.0, 1.0, 0.0], pal.border),
                    )
                    .child(detail_skeleton(pal)),
            );
        }
        LoadState::Error(error) => {
            sh = sh.child(
                col()
                    .key("detail-error")
                    .w_full()
                    .padding(sp(2.5))
                    .gap(sp(2.0))
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                    .child(error_box(error, pal))
                    .child(row().w_full().justify_end().child(button(
                        "detail-retry",
                        "تلاش دوباره",
                        Variant::Solid,
                        pal,
                        |st: &mut State| st.retry_detail(),
                    ))),
            );
        }
        LoadState::Ready(book) => {
            let mut content = col().key("detail-content").w_full().gap(0.0);
            let cover = cover_el(
                s,
                &book.md5,
                book.cover_bucket,
                &book.title,
                &book.isbn,
                DETAIL_COVER_W,
                DETAIL_COVER_H,
                pal,
            );
            let mut info = col().grow(1.0).min_w(0.0).gap(sp(1.5)).items_start();
            info = info
                .child(
                    text(book.title.clone())
                        .font(display(22.0))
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
                    .font(medium(12.0))
                    .color(pal.muted)
                    .wrap()
                    .align(Align::Start)
                    .w_full(),
                )
                .child(meta_chip_row(book, pal));
            let task = s.core.download_task(&book.id);
            let downloading = task
                .as_ref()
                .map(|t| t.state == "downloading")
                .unwrap_or(false);
            let done = task.as_ref().map(|t| t.state == "done").unwrap_or(false);
            let mut actions = row().flex_wrap().justify_start().gap(sp(1.5)).w_full();
            let has_source = book.download_url.is_some()
                || (book.md5.len() == 32
                    && book.md5.chars().all(|c| c.is_ascii_hexdigit()));
            if has_source && !downloading && !done {
                if let Some(failed_task) = task.as_ref().filter(|t| t.state == "error") {
                    let task_id = failed_task.id;
                    actions = actions.child(button_with_icon(
                        "detail-download-main",
                        "ادامهٔ دانلود",
                        &icons::DOWNLOAD,
                        Variant::Solid,
                        pal,
                        move |st: &mut State| st.retry_download(task_id),
                    ));
                } else {
                    let book_clone = book.clone();
                    actions = actions.child(button_with_icon(
                        "detail-download-main",
                        "دانلود کتاب",
                        &icons::DOWNLOAD,
                        Variant::Solid,
                        pal,
                        move |st: &mut State| st.start_book_download(&book_clone),
                    ));
                }
            } else if downloading {
                actions = actions.child(
                    row()
                        .h(sp(8.0))
                        .px(sp(2.5))
                        .gap(sp(1.5))
                        .center_y()
                        .fill(pal.brand_soft)
                        .border(1.0, pal.brand.alpha(0.55))
                        .child(icon(&icons::DOWNLOAD, ICON_XS).color(pal.brand))
                        .child(
                            text(format!(
                                "در حال دانلود {}٪",
                                format_number(task.as_ref().map(|t| t.percent()).unwrap_or(0) as u64)
                            ))
                            .font(medium(11.5))
                            .color(pal.brand),
                        ),
                );
            }
            let book_for_mark = book.clone();
            let marked = s.is_bookmarked(book);
            actions = actions.child(button_toggle(
                "detail-bookmark",
                if marked { "نشان‌شده" } else { "نشان‌کردن" },
                &icons::BOOKMARK,
                if marked { Variant::Subtle } else { Variant::Outline },
                marked,
                pal,
                move |st: &mut State| st.toggle_bookmark(&book_for_mark),
            ));
            if !book.mirrors.is_empty() {
                actions = actions.child(button_with_icon(
                    "detail-mirrors-toggle",
                    if s.detail.mirrors_open {
                        "بستن آینه‌ها"
                    } else {
                        "آینه‌های دانلود"
                    },
                    if s.detail.mirrors_open {
                        &icons::CHEVRON_DOWN
                    } else {
                        &icons::CHEVRON_UP
                    },
                    Variant::Outline,
                    pal,
                    |st: &mut State| st.detail.mirrors_open = !st.detail.mirrors_open,
                ));
            }
            info = info.child(actions);
            info = info.child(download_inline(s, book, pal));
            content = content.child(
                row()
                    .key("detail-hero")
                    .w_full()
                    .padding(sp(3.0))
                    .gap(sp(3.5))
                    .items_start()
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                    .child(cover)
                    .child(info),
            );
            if s.detail.mirrors_open && !book.mirrors.is_empty() {
                let mut mirrors_col = col().w_full().gap(0.0);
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
                    let row_el = row()
                        .w_full()
                        .gap(sp(2.0))
                        .center_y()
                        .px(sp(2.5))
                        .py(sp(1.5))
                        .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                        .child(
                            text(if mirror.label.is_empty() {
                                format!("آینهٔ {}", format_number(index as u64 + 1))
                            } else {
                                mirror.label.clone()
                            })
                            .font(medium(11.0))
                            .color(pal.text)
                            .shrink(),
                        )
                        .child(
                            text(absolute.clone())
                                .font(mono(9.5))
                                .color(pal.muted)
                                .dir(Direction::Ltr)
                                .grow(1.0)
                                .truncate(),
                        )
                        .child(small_button(
                            format!("mirror-open-{index}"),
                            "بازکردن در مرورگر",
                            pal,
                            move |st: &mut State| {
                                st.pending_open = Some(absolute.clone());
                            },
                        ));
                    mirrors_col = mirrors_col.child(row_el);
                }
                content = content.child(
                    col()
                        .key("detail-mirrors")
                        .w_full()
                        .gap(0.0)
                        .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                        .child(
                            el()
                                .w_full()
                                .px(sp(3.0))
                                .py(sp(2.0))
                                .child(section_title(
                                    "آینه‌های دانلود",
                                    Some("لینک‌های جایگزین در مرورگر سیستم باز می‌شوند"),
                                    pal,
                                )),
                        )
                        .child(mirrors_col),
                );
            }

            let rows: Vec<(&str, String, bool)> = vec![
                ("ناشر", book.publisher.clone(), false),
                ("سال نشر", book.year.clone(), false),
                ("زبان", book.language.clone(), false),
                ("سری", book.series.clone(), false),
                ("صفحه", book.pages.clone(), false),
                ("قالب", book.extension.clone(), true),
                ("حجم", display_size(&book.size), false),
                ("شابک", book.isbn.clone(), true),
                ("شناسهٔ فایل", book.id.clone(), true),
                ("MD5", book.md5.clone(), true),
            ];
            let mut present: Vec<(&str, String, bool)> = Vec::new();
            for (label, value, ltr) in rows {
                if !value.trim().is_empty() {
                    present.push((label, value, ltr));
                }
            }
            let mut details = col().w_full().gap(0.0);
            let total_rows = present.len();
            for (index, (label, value, ltr)) in present.into_iter().enumerate() {
                details = details.child(kv_row(label, &value, ltr, pal, index + 1 < total_rows));
            }
            content = content.child(
                col()
                    .key("detail-specs")
                    .w_full()
                    .gap(0.0)
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                    .child(
                        el()
                            .w_full()
                            .px(sp(3.0))
                            .py(sp(2.0))
                            .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
                            .child(section_title("مشخصات", None, pal)),
                    )
                    .child(details),
            );

            content = content.child(
                description_card(s, book, pal)
                    .key("detail-description")
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border),
            );

            if !book.tags.trim().is_empty() {
                content = content.child(
                    col()
                        .key("detail-tags")
                        .w_full()
                        .padding(sp(2.5))
                        .gap(sp(1.0))
                        .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                        .child(text("برچسب‌ها").font(medium(11.5)).color(pal.text))
                        .child(
                            text(book.tags.clone())
                                .font(body(11.0))
                                .color(pal.muted)
                                .wrap()
                                .w_full(),
                        ),
                );
            }

            if book.download_url.is_none() && book.md5.len() != 32 {
                content = content.child(
                    text("برای این مورد لینک دانلود مستقیم در دسترس نیست؛ از آینه‌ها استفاده کن.")
                        .key("detail-nodownload")
                        .font(body(11.0))
                        .color(pal.gold)
                        .wrap()
                        .w_full()
                        .padding(sp(2.5))
                        .border_sides([1.0, 0.0, 0.0, 0.0], pal.border),
                );
            }
            sh = sh.child(content);
        }
    }
    sh
}

fn bookmark_tile(s: &State, bookmark: &SavedBook, pal: &Palette) -> El {
    let book: Book = bookmark.into();
    let id = book.route_key();
    let can_open = !id.is_empty() && id.chars().all(|c| c.is_ascii_digit());
    let cover = cover_el(
        s,
        &book.md5,
        book.cover_bucket,
        &book.title,
        &book.isbn,
        0.0,
        0.0,
        pal,
    );
    let mut info = col().w_full().min_w(0.0).gap(sp(1.0)).pt(sp(2.0)).pb(sp(1.0)).px(sp(0.25));
    info = info
        .child(
            text(book.title.clone())
                .font(medium(12.0))
                .color(pal.text)
                .wrap()
                .max_lines(2)
                .min_h(sp(8.5))
                .align(Align::Start)
                .w_full(),
        )
        .child(
            text(if book.authors.is_empty() {
                "نویسنده نامشخص".to_string()
            } else {
                book.authors.clone()
            })
            .font(body(10.5))
            .color(pal.muted)
            .truncate()
            .w_full(),
        )
        .child(meta_badges(&book, pal));
    if !book.publisher.is_empty() {
        info = info.child(
            text(book.publisher.clone())
                .font(body(9.5))
                .color(pal.muted)
                .truncate()
                .w_full(),
        );
    }

    let saved_for_remove = bookmark.clone();
    let remove_btn = apply_variant(
        el()
            .key(format!("bookmark-remove-{}", bookmark.id))
            .role("button")
            .label("حذف از نشان‌شده‌ها")
            .focusable(true)
            .h(CTRL_SM)
            .grow(1.0)
            .center()
            .gap(sp(1.0)),
        Variant::Ghost,
        false,
        pal,
    )
    .hover_fill(pal.rose.mix(pal.bg, 0.90))
    .on_press(move |st: &mut State| {
        st.prefs
            .bookmarks
            .retain(|b| b.id != saved_for_remove.id);
        crate::core::storage::save_preferences(&st.prefs);
        st.notify("از نشان‌شده‌ها حذف شد");
    })
    .child(icon(&icons::TRASH, ICON_XS).color(pal.rose))
    .child(text("حذف").font(medium(10.0)).color(pal.rose));

    let open_btn = if can_open {
        let open_id = id.clone();
        apply_variant(
            el()
                .key(format!("bookmark-open-{id}"))
                .role("button")
                .label("مشاهدهٔ جزئیات کتاب")
                .focusable(true)
                .h(CTRL_SM)
                .grow(1.0)
                .center()
                .gap(sp(1.0)),
            Variant::Ghost,
            false,
            pal,
        )
        .border_sides([0.0, 0.0, 0.0, 1.0], pal.border)
        .on_press(move |st: &mut State| st.open_detail(open_id.clone()))
        .child(
            text("جزئیات کتاب")
                .font(medium(10.0))
                .color(pal.text.mix(pal.muted, 0.15)),
        )
        .child(icon(&icons::FORWARD, ICON_XS).color(pal.muted))
    } else {
        el()
            .key(format!("bookmark-open-{id}"))
            .h(CTRL_SM)
            .grow(1.0)
            .center()
            .border_sides([0.0, 0.0, 0.0, 1.0], pal.border)
            .child(
                text("جزئیات در دسترس نیست")
                    .font(body(9.5))
                    .color(pal.muted),
            )
    };

    col()
        .key(format!("bookmark-{}", bookmark.id))
        .w_full()
        .min_w(0.0)
        .gap(0.0)
        .fill(Color::TRANSPARENT)
        .child(cover)
        .child(info)
        .child(
            row()
                .key(format!("bookmark-footer-{}", bookmark.id))
                .w_full()
                .gap(0.0)
                .pt(sp(1.5))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(open_btn)
                .child(remove_btn),
        )
}

pub fn bookmarks_view(s: &State, pal: &Palette) -> El {
    let mut page = col().key("bookmarks-page").w_full().gap(sp(4.0));
    page = page.child(
        col()
            .key("bookmarks-header")
            .w_full()
            .pb(sp(2.5))
            .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
            .child(page_title(
                "نشان‌شده‌ها",
                Some("کتاب‌هایی که برای بعد ذخیره کرده‌ای؛ روی همین دستگاه در preferences.json نگهداری می‌شوند."),
                pal,
            )),
    );
    if s.prefs.bookmarks.is_empty() {
        page.child(empty_box(
            "هنوز کتابی نشان نشده",
            "از صفحهٔ کتاب دکمهٔ «نشان‌کردن» را بزن تا اینجا ذخیره شود.",
            pal,
        ))
    } else {
        let mut g = grid_cols().key("bookmarks-grid");
        for bookmark in &s.prefs.bookmarks {
            g = g.child(bookmark_tile(s, bookmark, pal));
        }
        page.child(g)
    }
}

pub fn for_you_view(s: &State, pal: &Palette) -> El {
    let mut page = col().key("for-you-page").w_full().gap(sp(4.0));
    page = page.child(page_title(
        "پیشنهاد هوشمند",
        Some("یک موضوع، عنوان یا توضیح بنویس تا کتاب‌های واقعی با شباهت معنایی رتبه‌بندی شوند."),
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
                ("پس از دانلود مدل‌ها آماده می‌شود", pal.muted)
            }
        }
    };
    let input = field(&s.for_you_input, pal)
        .key("for-you-input")
        .label("موضوع پیشنهاد هوشمند")
        .grow(1.0)
        .h(CTRL_MD)
        .placeholder("مثلاً: کتاب‌هایی دربارهٔ هوش مصنوعی و یادگیری ماشین", pal.muted)
        .on_edit(|st: &mut State| &mut st.for_you_input)
        .on_submit(|st: &mut State, _| st.start_for_you());
    page = page.child(
        sheet(pal)
            .key("for-you-form")
            .child(
                el()
                    .key("for-you-input-row")
                    .w_full()
                    .padding(sp(2.5))
                    .child(
                        row()
                            .w_full()
                            .gap(sp(1.5))
                            .center_y()
                            .child(input)
                            .child(button_with_icon(
                                "for-you-submit",
                                "پیشنهاد بده",
                                &icons::SPARKLE,
                                Variant::Solid,
                                pal,
                                |st: &mut State| st.start_for_you(),
                            )),
                    ),
            )
            .child(
                row()
                    .key("for-you-meta-row")
                    .w_full()
                    .padding(sp(2.5))
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                    .flex_wrap()
                    .gap(sp(1.5))
                    .center_y()
                    .child(badge(ai_label, ai_color, pal))
                    .child(
                        text(if ai_state.state == "ready" {
                            "رتبه‌بندی با embedding مدل Xenova/paraphrase-multilingual-MiniLM-L12-v2"
                                .to_string()
                        } else {
                            "تا آماده‌شدن مدل، نتایج جست‌وجوی ساده نمایش داده می‌شوند.".to_string()
                        })
                        .font(body(10.0))
                        .color(pal.muted)
                        .wrap()
                        .grow(1.0),
                    ),
            ),
    );
    if !s.for_you_query.is_empty() {
        page = page.child(
            text(format!("پیشنهادها برای: {}", s.for_you_query))
                .key("for-you-query")
                .font(medium(11.0))
                .color(pal.muted),
        );
    }
    let results = match &s.for_you {
        LoadState::Idle => return page,
        LoadState::Loading => col()
            .key("for-you-loading")
            .w_full()
            .gap(sp(2.0))
            .child(loading_box("در حال امتیازدهی و چیدن پیشنهادها…", pal).px(0.0))
            .child(skeleton_grid(pal, 12)),
        LoadState::Error(error) => error_box(error, pal).key("for-you-error"),
        LoadState::Ready(items) => {
            if items.is_empty() {
                empty_box(
                    "پیشنهادی پیدا نشد",
                    "موضوع دیگری را امتحان کن.",
                    pal,
                )
                .key("for-you-empty")
            } else {
                let mut g = grid_cols().key("for-you-grid");
                for book in items {
                    g = g.child(book_card(s, book, pal));
                }
                g
            }
        }
    };
    page.child(
        col()
            .key("for-you-results")
            .w_full()
            .pt(sp(3.0))
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(results),
    )
}

pub fn batch_view(s: &State, pal: &Palette) -> El {
    let mut page = col().key("batch-page").w_full().gap(sp(3.0));
    page = page.child(page_title(
        "جست‌وجوی دسته‌ای",
        Some("هر خط یک عبارت جست‌وجوست (حداکثر ۲۰ خط)؛ برای هر عبارت تعداد نتایج واقعی و خطاها نمایش داده می‌شود."),
        pal,
    ));
    let input = text_input(&s.batch_input, body(12.0))
        .key("batch-input")
        .label("عبارت‌های جست‌وجوی دسته‌ای")
        .placeholder("هر خط یک عبارت…", pal.muted)
        .h(TEXTAREA_H)
        .w_full()
        .padding(sp(2.25))
        .radius(R_INNER)
        .fill(pal.surface2)
        .border(1.0, pal.control)
        .hover_border(pal.text)
        .focus_border(pal.brand)
        .caret(pal.brand, pal.brand_soft)
        .color(pal.text)
        .on_edit(|st: &mut State| &mut st.batch_input);
    let mut sh = sheet(pal).key("batch-sheet");
    sh = sh.child(
        el()
            .key("batch-input-row")
            .w_full()
            .padding(sp(2.5))
            .child(input),
    );
    sh = sh.child(
        el()
            .key("batch-actions-row")
            .w_full()
            .padding(sp(2.5))
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(
                row()
                    .w_full()
                    .gap(sp(2.0))
                    .center_y()
                    .child(button_with_icon(
                        "batch-run",
                        if s.batch_running {
                            "در حال اجرا…"
                        } else {
                            "اجرای جست‌وجوها"
                        },
                        &icons::LIST,
                        Variant::Solid,
                        pal,
                        |st: &mut State| st.start_batch(),
                    ))
                    .child(
                        text("نتایج در پس‌زمینه دریافت می‌شوند.")
                            .font(body(10.0))
                            .color(pal.muted)
                            .wrap()
                            .grow(1.0),
                    ),
            ),
    );
    if s.batch_rows.is_empty() && !s.batch_running {
        sh = sh.child(
            el()
                .key("batch-empty")
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(empty_box(
                    "هنوز دسته‌ای اجرا نشده",
                    "چند عبارت را در کادر بالا بنویس و اجرا کن.",
                    pal,
                )),
        );
    } else {
        let mut list = col().key("batch-results").w_full().gap(0.0);
        for (index, row_item) in s.batch_rows.iter().enumerate() {
            let mut line = row()
                .key(format!("batch-row-{index}"))
                .w_full()
                .gap(sp(2.0))
                .center_y()
                .px(sp(2.5))
                .py(sp(1.75))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(
                    text(row_item.query.clone())
                        .font(medium(11.5))
                        .color(pal.text)
                        .grow(1.0)
                        .truncate(),
                );
            if let Some(error) = &row_item.error {
                line = line.child(
                    text(format!("خطا: {error}"))
                        .font(body(10.0))
                        .color(pal.rose)
                        .max_w(sp(65.0))
                        .truncate(),
                );
            } else {
                line = line.child(badge(
                    &format!("{} نتیجه", format_number(row_item.count as u64)),
                    if row_item.found { pal.emerald } else { pal.muted },
                    pal,
                ));
            }
            list = list.child(line);
        }
        sh = sh.child(list);
    }
    page.child(sh)
}

fn option_toggle(
    key: &str,
    label: &str,
    glyph: &'static rune::Icon,
    active: bool,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let variant = if active { Variant::Subtle } else { Variant::Ghost };
    let style = variant_style(variant, active, pal);
    apply_variant(
        el()
            .key(key.to_string())
            .role("button")
            .label(label)
            .focusable(true)
            .h(CTRL_SM)
            .px(sp(2.0))
            .gap(sp(1.25))
            .center_y(),
        variant,
        active,
        pal,
    )
    .on_press(on_press)
    .child(
        icon(glyph, ICON_XS).color(if active {
            style.fg
        } else {
            pal.muted.mix(pal.text, 0.20)
        }),
    )
    .child(
        text(label.to_string())
            .font(medium(11.0))
            .color(if active { style.fg } else { pal.text }),
    )
}

fn settings_card(
    key: &str,
    glyph: &'static rune::Icon,
    title: &str,
    subtitle: Option<&str>,
    pal: &Palette,
    content: El,
) -> El {
    col()
        .key(key.to_string())
        .w_full()
        .min_w(0.0)
        .fill(pal.bg)
        .gap(sp(2.0))
        .padding(sp(2.5))
        .child(
            row()
                .w_full()
                .gap(sp(1.75))
                .center_y()
                .child(
                    el()
                        .size(sp(6.0), sp(6.0))
                        .fill(pal.surface2)
                        .center()
                        .shrink()
                        .child(icon(glyph, ICON_XS).color(pal.brand)),
                )
                .child(section_title(title, subtitle, pal).grow(1.0)),
        )
        .child(soft_divider(pal))
        .child(content)
}

fn downloads_settings(s: &State, pal: &Palette) -> El {
    let tasks = s.core.download_tasks();
    let mut content = col().w_full().gap(sp(1.5));
    content = content.child(
        row()
            .key("downloads-summary")
            .w_full()
            .flex_wrap()
            .justify_between()
            .center_y()
            .gap(sp(2.0))
            .child(
                text(format!(
                    "{} مورد · مسیر: {}",
                    format_number(tasks.len() as u64),
                    s.core.downloads_dir().to_string_lossy()
                ))
                .font(mono(9.5))
                .color(pal.muted)
                .dir(Direction::Ltr)
                .grow(1.0)
                .truncate(),
            )
            .child(small_button(
                "downloads-open-folder",
                "بازکردن پوشهٔ دانلود",
                pal,
                |st: &mut State| st.open_downloads(None),
            )),
    );
    if tasks.is_empty() {
        content = content.child(
            text("هنوز کتابی دانلود نشده است. از صفحهٔ کتاب دکمهٔ «دانلود کتاب» را بزن.")
                .key("downloads-empty")
                .font(body(10.5))
                .color(pal.muted)
                .wrap()
                .w_full()
                .pt(sp(2.0))
                .pb(sp(1.0))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border),
        );
    } else {
        for task in tasks.into_iter().take(12) {
            let (state_label, state_color) = match task.state.as_str() {
                "done" => ("دانلود شد", pal.emerald),
                "error" => ("ناموفق", pal.rose),
                _ => ("در حال دانلود", pal.brand),
            };
            let mut item = col()
                .key(format!("dl-{}", task.id))
                .w_full()
                .gap(sp(0.75))
                .py(sp(1.75))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border);
            let mut head = row()
                .w_full()
                .gap(sp(1.5))
                .center_y()
                .child(
                    text(task.filename.clone())
                        .font(medium(11.0))
                        .color(pal.text)
                        .grow(1.0)
                        .truncate()
                        .dir(Direction::Auto),
                )
                .child(badge(state_label, state_color, pal));
            if task.state == "downloading" {
                head = head.child(
                    text(format!("{}٪", format_number(task.percent() as u64)))
                        .font(mono(9.5))
                        .color(pal.brand),
                );
            }
            item = item.child(head.key("dl-head"));
            if task.state == "downloading" {
                item = item.child(
                    progress_bar(task.fraction(), pal.brand, pal, PROGRESS_H).key("dl-progress"),
                );
                let mut meta = format!(
                    "{} / {}",
                    format_bytes(task.downloaded),
                    format_bytes(task.total)
                );
                if task.speed_bps > 1024 {
                    meta.push_str(&format!(" · {}/s", format_bytes(task.speed_bps)));
                }
                item = item.child(
                    text(meta)
                        .key("dl-meta")
                        .font(mono(9.0))
                        .color(pal.muted)
                        .dir(Direction::Ltr),
                );
            } else if task.state == "error" {
                item = item.child(
                    text(task.error.clone().unwrap_or_else(|| "دانلود ناموفق بود".into()))
                        .key("dl-error")
                        .font(body(10.0))
                        .color(pal.rose)
                        .wrap()
                        .w_full(),
                );
            }
            let mut buttons = row().key("dl-actions").flex_wrap().gap(sp(1.5)).w_full();
            if task.state == "done" {
                let path = task.path.clone();
                buttons = buttons.child(subtle_small_button(
                    format!("dl-folder-{}", task.id),
                    "پوشهٔ فایل",
                    pal,
                    move |st: &mut State| st.open_downloads(Some(path.clone())),
                ));
            }
            if task.state == "error" {
                let id = task.id;
                buttons = buttons.child(subtle_small_button(
                    format!("dl-retry-{}", task.id),
                    "تلاش دوباره",
                    pal,
                    move |st: &mut State| st.retry_download(id),
                ));
            }
            if task.state != "downloading" {
                let id = task.id;
                buttons = buttons.child(ghost_small_button(
                    format!("dl-remove-{}", task.id),
                    "حذف از فهرست",
                    pal,
                    move |st: &mut State| {
                        st.core.downloads.remove(id);
                    },
                ));
            }
            item = item.child(buttons);
            content = content.child(item);
        }
    }
    content
}

fn model_settings(s: &State, pal: &Palette) -> El {
    let model = s.core.model_status();
    let percent = model.percent();
    let state_label = match model.state.as_str() {
        "ready" => ("دانلودشده و آماده", pal.emerald),
        "downloading" => ("در حال دانلود", pal.gold),
        "checking" => ("بررسی فایل‌ها", pal.gold),
        "error" => ("خطا در دانلود", pal.rose),
        _ => ("در انتظار", pal.muted),
    };
    let mut content = col().w_full().gap(sp(1.5));
    content = content.child(
        row()
            .w_full()
            .flex_wrap()
            .justify_between()
            .center_y()
            .gap(sp(1.5))
            .child(
                text(format!(
                    "{} از {} ({}٪)",
                    format_bytes(model.downloaded_bytes),
                    format_bytes(model.total_bytes),
                    format_number(percent.round() as u64)
                ))
                .font(medium(11.0))
                .color(pal.text),
            )
            .child(badge(state_label.0, state_label.1, pal)),
    );
    content = content.child(progress_bar(
        percent / 100.0,
        if model.state == "error" { pal.rose } else { pal.brand },
        pal,
        4.0,
    ));
    if model.state == "downloading" && model.speed_bps > 1024 {
        let mut line = format!("{} در ثانیه", format_bytes(model.speed_bps));
        if let Some(eta) = model.eta_seconds {
            line.push_str(&format!(" · زمان تقریبی: {}", format_duration(eta)));
        }
        content = content.child(text(line).font(body(10.0)).color(pal.muted));
    }
    if !model.current_file.is_empty() && model.state == "downloading" {
        content = content.child(
            text(model.current_file.clone())
                .font(mono(9.5))
                .color(pal.muted)
                .dir(Direction::Ltr)
                .truncate(),
        );
    }
    if let Some(error) = &model.error {
        content = content.child(
            text(error.clone())
                .font(body(10.5))
                .color(pal.rose)
                .wrap()
                .w_full()
                .dir(Direction::Auto),
        );
    }
    content = content.child(
        text(format!("مسیر کش: {}", model.cache_dir))
            .font(mono(9.0))
            .color(pal.muted)
            .dir(Direction::Ltr)
            .truncate()
            .w_full(),
    );
    content = content.child(
        row()
            .w_full()
            .flex_wrap()
            .gap(sp(1.5))
            .child(small_button(
                "models-retry",
                "تلاش دوباره / بررسی مجدد",
                pal,
                |st: &mut State| st.core.retry_models(),
            )),
    );
    content
}

fn ai_settings(s: &State, pal: &Palette) -> El {
    let ai = s.core.ai_status();
    let ai_label = match ai.state.as_str() {
        "ready" => ("آماده", pal.emerald),
        "loading" => ("در حال بارگذاری", pal.gold),
        "error" => ("خطا", pal.rose),
        _ => ("در انتظار مدل‌ها", pal.muted),
    };
    let mut content = col().w_full().gap(sp(1.25));
    content = content.child(
        row()
            .w_full()
            .flex_wrap()
            .gap(sp(1.5))
            .center_y()
            .child(badge(ai_label.0, ai_label.1, pal))
            .child(
                text(if ai.load_ms > 0 {
                    format!("بارگذاری: {} ثانیه", format_number(ai.load_ms / 1000))
                } else {
                    "هنوز بارگذاری نشده".to_string()
                })
                .font(body(10.5))
                .color(pal.muted),
            ),
    );
    if let Some(error) = &ai.error {
        content = content.child(
            text(error.clone())
                .font(body(10.5))
                .color(pal.gold)
                .wrap()
                .w_full()
                .dir(Direction::Auto),
        );
    }
    content = content.child(
        text("ترجمهٔ انگلیسی→فارسی با IRIS-Translate 1.0 روی CTranslate2؛ embedding با MiniLM روی ONNX Runtime؛ برای زبان‌های دیگر مدل محوری QuickMT فقط هنگام نیاز دانلود می‌شود.")
            .font(body(10.5))
            .color(pal.muted)
            .wrap()
            .w_full(),
    );
    content
}

fn probe_card_body(s: &State, pal: &Palette) -> El {
    let mut content = col().key("probe-body").w_full().gap(sp(1.25));
    if let Some(result) = s.status.probe.as_ref() {
        let reachable = result.reachable;
        content = content.child(
            badge(
                if reachable {
                    "بالادست در دسترس"
                } else {
                    "بالادست پاسخ نداد"
                },
                if reachable { pal.emerald } else { pal.rose },
                pal,
            )
            .key("probe-badge"),
        );
        for (index, attempt) in result.attempts.iter().enumerate() {
            content = content.child(
                row()
                    .key(format!("probe-attempt-{index}"))
                    .w_full()
                    .gap(sp(2.0))
                    .center_y()
                    .py(sp(1.25))
                    .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                    .child(badge(
                        if attempt.ok { "پاسخ داد" } else { "بی‌پاسخ" },
                        if attempt.ok { pal.emerald } else { pal.rose },
                        pal,
                    ))
                    .child(
                        text(attempt.host.clone())
                            .font(mono(10.5))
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
                        .font(body(10.0))
                        .color(pal.muted),
                    ),
            );
        }
    } else if s.status.loading {
        content = content.child(
            row()
                .key("probe-loading")
                .gap(sp(2.0))
                .center_y()
                .child(text("…").font(display(18.0)).color(pal.brand))
                .child(text("در حال بررسی آینه‌ها…").font(body(11.0)).color(pal.muted)),
        );
    } else if let Some(error) = &s.status.error {
        content = content.child(
            col()
                .key("probe-error")
                .w_full()
                .gap(sp(1.0))
                .child(badge("بررسی ناموفق", pal.rose, pal))
                .child(
                    text(error.clone())
                        .font(body(10.5))
                        .color(pal.rose)
                        .wrap()
                        .w_full()
                        .dir(Direction::Auto),
                ),
        );
    } else {
        content = content.child(
            text("هنوز بررسی‌ای انجام نشده است.")
                .key("probe-idle")
                .font(body(11.0))
                .color(pal.muted),
        );
    }
    content = content.child(
        row()
            .key("probe-refresh")
            .w_full()
            .justify_end()
            .pt(sp(2.0))
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(subtle_small_button(
                "status-refresh",
                "بررسی دوبارهٔ آینه‌ها",
                pal,
                |st: &mut State| {
                    st.status.probe = None;
                    st.refresh_probe();
                },
            )),
    );
    content
}

fn update_settings(s: &State, pal: &Palette) -> El {
    let update = s.core.update_status();
    let status_badge = match update.state.as_str() {
        "latest" => badge("آخرین نسخه", pal.emerald, pal),
        "available" => badge("به‌روزرسانی موجود", pal.gold, pal),
        "downloading" => badge("در حال دریافت", pal.gold, pal),
        "installing" => badge("در حال نصب", pal.gold, pal),
        "error" => badge("خطا", pal.rose, pal),
        _ => badge("بررسی‌نشده", pal.muted, pal),
    };
    if update.state == "available" {
        let version = update
            .info
            .as_ref()
            .map(|info| info.version.clone())
            .unwrap_or_default();
        return col().key("update-body").w_full().gap(0.0).child(
            row()
                .key("update-available-line")
                .w_full()
                .flex_wrap()
                .gap(sp(2.0))
                .center_y()
                .child(
                    text(format!("نسخهٔ فعلی: {}", env!("CARGO_PKG_VERSION")))
                        .font(medium(10.5))
                        .color(pal.text)
                        .dir(Direction::Rtl),
                )
                .child(status_badge)
                .child(
                    text(format!("نسخهٔ {version} آمادهٔ دریافت است."))
                        .font(body(10.5))
                        .color(pal.muted),
                )
                .child(el().grow(1.0))
                .child(button_with_icon(
                    "update-install",
                    if cfg!(windows) {
                        "دریافت و نصب"
                    } else {
                        "بازکردن صفحهٔ دریافت"
                    },
                    &icons::CLOUD_DOWNLOAD,
                    Variant::Solid,
                    pal,
                    move |st: &mut State| {
                        if cfg!(windows) {
                            st.notify("دانلود به‌روزرسانی شروع شد");
                            st.core.install_update();
                        } else if let Some(info) = st.core.update_status().info {
                            st.pending_open = Some(info.page_url);
                        }
                    },
                ))
                .child(button(
                    "update-check-inline",
                    "بررسی دوباره",
                    Variant::Outline,
                    pal,
                    |st: &mut State| {
                        st.core.check_update();
                        st.notify("در حال بررسی به‌روزرسانی…");
                    },
                )),
        );
    }

    let mut content = col().key("update-body").w_full().gap(sp(1.5));
    content = content.child(
        row()
            .key("update-summary")
            .w_full()
            .flex_wrap()
            .gap(sp(1.5))
            .center_y()
            .child(
                text(format!("نسخهٔ فعلی: {}", env!("CARGO_PKG_VERSION")))
                    .font(medium(10.5))
                    .color(pal.text)
                    .dir(Direction::Rtl),
            )
            .child(status_badge),
    );
    match update.state.as_str() {
        "downloading" => {
            let fraction = if update.total > 0 {
                update.downloaded as f32 / update.total as f32
            } else {
                0.0
            };
            content = content.child(progress_bar(fraction, pal.brand, pal, PROGRESS_H).key("update-progress"));
            content = content.child(
                text(format!(
                    "{} از {}",
                    format_bytes(update.downloaded),
                    format_bytes(update.total)
                ))
                .key("update-progress-label")
                .font(mono(9.5))
                .color(pal.muted)
                .dir(Direction::Ltr),
            );
        }
        "installing" => {
            content = content.child(
                text("در حال نصب به‌روزرسانی؛ برنامه به‌زودی بازمی‌گردد…")
                    .key("update-installing")
                    .font(body(10.5))
                    .color(pal.emerald)
                    .wrap()
                    .w_full(),
            );
        }
        "error" => {
            content = content.child(
                text(
                    update
                        .error
                        .clone()
                        .unwrap_or_else(|| "بررسی به‌روزرسانی ناموفق بود".into()),
                )
                .key("update-error")
                .font(body(10.5))
                .color(pal.rose)
                .wrap()
                .w_full(),
            );
        }
        _ => {}
    }
    content = content.child(
        row()
            .key("update-check-row")
            .gap(sp(1.5))
            .child(button(
                "update-check",
                "بررسی به‌روزرسانی",
                Variant::Outline,
                pal,
                |st: &mut State| {
                    st.core.check_update();
                    st.notify("در حال بررسی به‌روزرسانی…");
                },
            )),
    );
    content
}

fn about_settings(pal: &Palette) -> El {
    let mut content = col().w_full().gap(sp(1.25));
    for (title, description) in [
        (
            "داده‌ها",
            "جست‌وجو، جزئیات و تازه‌ها از index.php، json.php، file.php، ads.php و rss.php لایبجن خوانده می‌شوند؛ هیچ داده‌ای ساختگی نیست.",
        ),
        (
            "حریم خصوصی",
            "نشان‌شده‌ها، تنظیمات و دانلودها فقط روی دستگاه تو ذخیره می‌شوند؛ برنامه چیزی به سرور خودش نمی‌فرستد.",
        ),
        (
            "هوش مصنوعی",
            "IRIS-Translate 1.0 (Apache-2.0) و QuickMT (CC-BY-4.0) و MiniLM؛ همهٔ پردازش‌ها محلی است. مدل‌ها داخل بسته نیستند و در اولین اجرا دانلود می‌شوند.",
        ),
        (
            "فونت و رابط",
            "فونت دست‌خط در کل برنامه جاسازی شده است؛ رابط کاربری بومی با Rune و Rust و بدون WebView اجرا می‌شود.",
        ),
    ] {
        content = content.child(
            col()
                .gap(sp(0.25))
                .w_full()
                .child(text(title.to_string()).font(medium(11.0)).color(pal.text))
                .child(
                    text(description.to_string())
                        .font(body(10.5))
                        .color(pal.muted)
                        .wrap()
                        .w_full(),
                ),
        );
    }
    content
}

pub fn settings_view(s: &State, pal: &Palette) -> El {
    let mut page = col().key("settings-page").w_full().gap(sp(3.0));
    page = page.child(page_title(
        "تنظیمات",
        Some("نمایش، مدل‌های هوش مصنوعی، دانلودها، به‌روزرسانی و وضعیت سامانه در یک‌جا"),
        pal,
    ));

    let mut sh = sheet(pal).key("settings-sheet");

    let appearance_body = col()
        .w_full()
        .gap(sp(1.5))
        .child(
            row()
                .flex_wrap()
                .gap(sp(1.0))
                .child(option_toggle(
                    "theme-dark",
                    "تیره",
                    &icons::MOON,
                    s.dark,
                    pal,
                    |st: &mut State| {
                        st.dark = true;
                        st.prefs.dark = true;
                        crate::core::storage::save_preferences(&st.prefs);
                    },
                ))
                .child(option_toggle(
                    "theme-light",
                    "روشن",
                    &icons::SUN,
                    !s.dark,
                    pal,
                    |st: &mut State| {
                        st.dark = false;
                        st.prefs.dark = false;
                        crate::core::storage::save_preferences(&st.prefs);
                    },
                )),
        )
        .child(
            text("فونت دست‌خط در کل رابط جاسازی شده و هیچ فونتی از شبکه گرفته نمی‌شود.")
                .font(body(10.0))
                .color(pal.muted)
                .wrap()
                .w_full(),
        );

    // ردیف بالایی: دو ستون چسبیده با خط جداکنندهٔ ۱ پیکسلی (نه ردیف کلیشه‌ای سه‌کارتی)
    let top_row = el()
        .key("settings-top-row")
        .w_full()
        .equal_columns(2)
        .gap(sp(0.25))
        .fill(pal.border)
        .child(settings_card(
            "settings-appearance",
            &icons::SUN,
            "نمایش",
            Some("تم تیره یا روشن"),
            pal,
            appearance_body,
        ))
        .child(settings_card(
            "settings-ai",
            &icons::CPU,
            "هوش مصنوعی",
            Some("موتور ترجمه و embedding محلی"),
            pal,
            ai_settings(s, pal),
        ));
    sh = sh.child(top_row);

    sh = sh.child(
        el()
            .key("settings-update-row")
            .w_full()
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(settings_card(
                "settings-update",
                &icons::CLOUD_DOWNLOAD,
                "به‌روزرسانی",
                Some("بررسی نسخهٔ جدید از GitHub Releases"),
                pal,
                update_settings(s, pal),
            )),
    );

    sh = sh.child(
        el()
            .key("settings-models-row")
            .w_full()
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(settings_card(
                "settings-models",
                &icons::HARD_DRIVE,
                "مدل‌های هوش مصنوعی",
                Some("دانلود یک‌بارهٔ مدل‌های پایه و مدل‌های محوری در صورت نیاز"),
                pal,
                model_settings(s, pal),
            )),
    );

    sh = sh.child(
        el()
            .key("settings-downloads-row")
            .w_full()
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(settings_card(
                "settings-downloads",
                &icons::DOWNLOAD,
                "دانلود کتاب‌ها",
                Some("دانلود مستقیم در برنامه با ادامهٔ دانلود نیمه‌کاره"),
                pal,
                downloads_settings(s, pal),
            )),
    );

    let bottom_row = el()
        .key("settings-bottom-row")
        .w_full()
        .equal_columns(2)
        .gap(sp(0.25))
        .fill(pal.border)
        .child(settings_card(
            "settings-system",
            &icons::GLOBE,
            "سامانه و آینه‌ها",
            Some("بررسی سلامت آینه‌های لایبجن"),
            pal,
            probe_card_body(s, pal),
        ))
        .child(settings_card(
            "settings-about",
            &icons::INFO,
            "درباره و حریم خصوصی",
            Some("داده‌ها، مجوزها و توضیحات"),
            pal,
            about_settings(pal),
        ));
    sh = sh.child(
        el()
            .key("settings-bottom-wrap")
            .w_full()
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(bottom_row),
    );
    page.child(sh)
}

pub fn status_view(s: &State, pal: &Palette) -> El {
    settings_view(s, pal)
}

pub fn about_view(pal: &Palette) -> El {
    let mut page = col().key("about-page").w_full().gap(sp(3.0));
    page = page.child(page_title(
        "دربارهٔ کتابخانهٔ فارسی",
        Some("نسخهٔ بومی، سریع و راست‌به‌چپ Library Genesis با Rune و Rust"),
        pal,
    ));
    let mut sh = sheet(pal).key("about-sheet");
    sh = sh.child(settings_card(
        "about-card",
        &icons::LIBRARY,
        "کتابخانهٔ فارسی",
        Some("کلاینت دسکتاپ بومی Library Genesis"),
        pal,
        about_settings(pal),
    ));
    sh = sh.child(
        el()
            .key("about-version")
            .w_full()
            .px(sp(2.75))
            .py(sp(2.0))
            .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
            .child(
                text(format!("نسخهٔ برنامه: {}", env!("CARGO_PKG_VERSION")))
                    .font(medium(10.5))
                    .color(pal.muted)
                    .dir(Direction::Rtl),
            ),
    );
    page.child(sh)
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
        Page::Settings => settings_view(s, pal),
        Page::Status => status_view(s, pal),
        Page::About => about_view(pal),
    }
}

pub fn _color_unused(_: Color) {}
