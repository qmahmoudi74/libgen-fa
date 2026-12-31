use rune::{
    Align, Color, Direction, El, Icon, SurfaceFit, TextEdit, col, el, icon, row, text,
    text_input,
};

use crate::app::State;
use crate::core::format::format_number;
use crate::core::types::Book;
use crate::ui::theme::{Palette, R_CARD, R_INNER, R_PILL, body, bold, display, medium};

pub fn card(pal: &Palette) -> El {
    col()
        .fill(pal.surface)
        .border(1.0, pal.border)
        .radius(R_CARD)
        .min_w(0.0)
}

pub fn card_pad(pal: &Palette, pad: f32) -> El {
    card(pal).padding(pad)
}

pub fn section_title(title: &str, subtitle: Option<&str>, pal: &Palette) -> El {
    let mut column = col().gap(4.0).w_full();
    column = column.child(
        text(title.to_string())
            .font(bold(16.0))
            .color(pal.text)
            .align(Align::Start),
    );
    if let Some(subtitle) = subtitle {
        column = column.child(
            text(subtitle.to_string())
                .font(body(12.0))
                .color(pal.muted)
                .wrap()
                .align(Align::Start)
                .w_full(),
        );
    }
    column
}

pub fn icon_el(glyph: &'static Icon, size: f32, color: Color) -> El {
    icon(glyph, size).color(color)
}

pub fn button(
    key: impl Into<String>,
    label: &str,
    pal: &Palette,
    primary: bool,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let (fill, hover, press, color, border) = if primary {
        (
            pal.brand,
            pal.brand.mix(Color::WHITE, 0.12),
            pal.brand.mix(Color::BLACK, 0.12),
            pal.on_brand,
            pal.brand,
        )
    } else {
        (
            pal.surface2,
            pal.surface2.mix(pal.brand, 0.10),
            pal.surface2.mix(Color::BLACK, 0.10),
            pal.text,
            pal.border,
        )
    };
    el()
        .key(key.into())
        .role("button")
        .label(label)
        .focusable(true)
        .h(38.0)
        .px(16.0)
        .center()
        .radius(R_PILL)
        .fill(fill)
        .border(1.0, border)
        .hover_fill(hover)
        .press_fill(press)
        .press_scale(0.97)
        .on_press(on_press)
        .child(text(label.to_string()).font(medium(12.5)).color(color))
}

pub fn button_with_icon(
    key: impl Into<String>,
    label: &str,
    icon: &'static Icon,
    pal: &Palette,
    primary: bool,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let (fill, hover, color, border) = if primary {
        (pal.brand, pal.brand.mix(Color::WHITE, 0.12), pal.on_brand, pal.brand)
    } else {
        (pal.surface2, pal.surface2.mix(pal.brand, 0.10), pal.text, pal.border)
    };
    el()
        .key(key.into())
        .role("button")
        .label(label)
        .focusable(true)
        .h(38.0)
        .px(14.0)
        .center()
        .gap(7.0)
        .radius(R_PILL)
        .fill(fill)
        .border(1.0, border)
        .hover_fill(hover)
        .press_scale(0.97)
        .on_press(on_press)
        .child(icon_el(icon, 15.0, color))
        .child(text(label.to_string()).font(medium(12.5)).color(color))
}

pub fn small_button(
    key: impl Into<String>,
    label: &str,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    el()
        .key(key.into())
        .role("button")
        .label(label)
        .focusable(true)
        .h(32.0)
        .px(12.0)
        .center()
        .radius(R_PILL)
        .fill(pal.surface2)
        .border(1.0, pal.border)
        .hover_fill(pal.brand_soft)
        .press_scale(0.97)
        .on_press(on_press)
        .child(text(label.to_string()).font(medium(11.5)).color(pal.text))
}

pub fn chip(
    key: impl Into<String>,
    label: &str,
    active: bool,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    el()
        .key(key.into())
        .role("button")
        .label(label)
        .focusable(true)
        .h(32.0)
        .px(12.0)
        .center()
        .radius(R_PILL)
        .fill(if active { pal.brand_soft } else { pal.surface2 })
        .border(1.0, if active { pal.brand } else { pal.border })
        .hover_fill(if active {
            pal.brand_soft.mix(pal.brand, 0.12)
        } else {
            pal.surface2.mix(pal.brand, 0.08)
        })
        .press_scale(0.97)
        .on_press(on_press)
        .child(
            text(label.to_string())
                .font(medium(11.5))
                .color(if active { pal.brand } else { pal.text }),
        )
}

pub fn badge(label: &str, color: Color, pal: &Palette) -> El {
    el()
        .h(24.0)
        .px(9.0)
        .center()
        .radius(R_PILL)
        .fill(color.mix(pal.surface, 0.84))
        .child(text(label.to_string()).font(medium(10.5)).color(color))
}

pub fn field(edit: &TextEdit, pal: &Palette) -> El {
    text_input(edit, body(13.0))
        .placeholder_font(body(12.5))
        .single_line()
        .align_y(Align::Center)
        .h(40.0)
        .px(14.0)
        .radius(R_PILL)
        .fill(pal.surface2)
        .border(1.0, pal.border)
        .hover_border(pal.border.mix(pal.brand, 0.45))
        .focus_border(pal.brand)
        .caret(pal.brand, pal.brand_soft)
        .color(pal.text)
        .placeholder("", pal.muted)
}

pub fn progress_bar(fraction: f32, color: Color, pal: &Palette, height: f32) -> El {
    let mut track = el()
        .w_full()
        .h(height)
        .radius(R_PILL)
        .fill(pal.surface2)
        .clip_rounded(height);
    let clamped = fraction.clamp(0.0, 1.0);
    if clamped > 0.0 {
        track = track.child(
            el()
                .w_frac(clamped)
                .h(height)
                .radius(R_PILL)
                .fill(color),
        );
    }
    track
}

pub fn page_title(title: &str, subtitle: Option<&str>, pal: &Palette) -> El {
    let mut col = col().gap(4.0).w_full();
    col = col.child(
        text(title.to_string())
            .font(display(31.0))
            .color(pal.text)
            .align(Align::Start),
    );
    if let Some(subtitle) = subtitle {
        col = col.child(
            text(subtitle.to_string())
                .font(body(13.0))
                .color(pal.muted)
                .wrap()
                .align(Align::Start)
                .max_w(760.0),
        );
    }
    col
}

/// جلد کتاب: تا زمانی که تصویر واقعی آماده نشده، جایگزین رنگی با حرف اول عنوان
/// نمایش داده می‌شود؛ پس از آماده‌شدن، دیگر هرگز به جایگزین برنمی‌گردد.
pub fn cover_el(
    state: &State,
    md5: &str,
    bucket: i64,
    title: &str,
    isbn: &str,
    width: f32,
    height: f32,
    pal: &Palette,
) -> El {
    let key = if md5.len() == 32 {
        format!("cover-{md5}")
    } else {
        format!("cover-static-{}", &title.chars().take(10).collect::<String>())
    };
    let base = el()
        .key(key)
        .w(width)
        .h(height)
        .radius(R_INNER)
        .clip_rounded(R_INNER)
        .fill(pal.surface2)
        .border(1.0, pal.border)
        .shrink();
    if md5.len() == 32 && md5.chars().all(|c| c.is_ascii_hexdigit()) {
        state.core.request_cover(md5, bucket, title, isbn);
        if let Some(image) = state.images.get(md5) {
            if image.size().is_some() {
                return base.child(
                    el()
                        .w_full()
                        .h_full()
                        .pixels_fit(image.pixels(), SurfaceFit::Fill),
                );
            }
        }
    }
    let letter = title
        .chars()
        .find(|c| !c.is_whitespace())
        .map(|c| c.to_string())
        .unwrap_or_else(|| "ک".into());
    base.center()
        .fill(pal.brand_soft)
        .child(text(letter).font(display((width * 0.42).clamp(16.0, 44.0))).color(pal.brand))
}

pub fn rating_dot(color: Color, pal: &Palette) -> El {
    el().size(8.0, 8.0).radius(R_PILL).fill(color).border(1.0, pal.surface)
}

pub fn book_card(state: &State, book: &Book, pal: &Palette) -> El {
    let id = book.route_key();
    let can_open = !id.is_empty() && id.chars().all(|c| c.is_ascii_digit());
    let mut meta_parts: Vec<String> = Vec::new();
    if !book.year.is_empty() {
        meta_parts.push(book.year.clone());
    }
    if !book.language.is_empty() {
        meta_parts.push(book.language.clone());
    }
    if !book.extension.is_empty() {
        meta_parts.push(book.extension.to_uppercase());
    }
    if !book.size.is_empty() {
        meta_parts.push(book.size.clone());
    }
    let cover = cover_el(
        state,
        &book.md5,
        book.cover_bucket,
        &book.title,
        &book.isbn,
        72.0,
        104.0,
        pal,
    );
    let mut info = col().grow(1.0).min_w(0.0).gap(6.0).shrink();
    info = info
        .child(
            text(book.title.clone())
                .font(medium(13.5))
                .color(pal.text)
                .wrap()
                .max_lines(2)
                .align(Align::Start)
                .w_full(),
        )
        .child(
            text(if book.authors.is_empty() {
                "نویسنده نامشخص".to_string()
            } else {
                book.authors.clone()
            })
            .font(body(11.5))
            .color(pal.muted)
            .truncate()
            .w_full(),
        );
    if !meta_parts.is_empty() {
        let mut meta_row = row().flex_wrap().gap(6.0).w_full();
        if !book.extension.is_empty() {
            meta_row = meta_row.child(badge(&book.extension.to_uppercase(), pal.emerald, pal));
        }
        if !book.language.is_empty() {
            meta_row = meta_row.child(badge(&book.language, pal.violet, pal));
        }
        if !book.size.is_empty() {
            meta_row = meta_row.child(badge(&book.size, pal.brand, pal));
        }
        if !book.year.is_empty() {
            meta_row = meta_row.child(badge(&book.year, pal.gold, pal));
        }
        info = info.child(meta_row);
    }
    if !book.publisher.is_empty() {
        info = info.child(
            text(book.publisher.clone())
                .font(body(10.5))
                .color(pal.muted)
                .truncate()
                .w_full(),
        );
    }
    if !can_open {
        info = info.child(
            text("این مورد جزئیات فایل قابل نمایش ندارد؛ از جست‌وجوی کتاب استفاده کن.")
                .font(body(10.5))
                .color(pal.gold)
                .wrap()
                .w_full(),
        );
    }
    let mut row_el = row()
        .key(format!("book-{id}-{}", book.md5))
        .w_full()
        .min_w(0.0)
        .gap(12.0)
        .padding(12.0)
        .radius(R_CARD)
        .fill(pal.surface)
        .border(1.0, pal.border)
        .hover_fill(pal.surface.mix(pal.brand, 0.05))
        .hover_border(pal.brand.mix(pal.border, 0.45))
        .child(cover)
        .child(info);
    if can_open {
        let open_id = id.clone();
        row_el = row_el
            .focusable(true)
            .role("button")
            .label(format!("جزئیات {}", book.title))
            .on_press(move |s: &mut State| s.open_detail(open_id.clone()));
    }
    row_el
}

pub fn loading_box(label: &str, pal: &Palette) -> El {
    card_pad(pal, 26.0)
        .w_full()
        .center()
        .gap(10.0)
        .child(text("…").font(display(28.0)).color(pal.brand))
        .child(text(label.to_string()).font(body(12.0)).color(pal.muted))
}

pub fn error_box(message: &str, pal: &Palette) -> El {
    card_pad(pal, 18.0)
        .w_full()
        .gap(6.0)
        .fill(pal.surface.mix(pal.rose, 0.10))
        .border(1.0, pal.rose.mix(pal.border, 0.45))
        .child(text("مشکلی پیش آمد").font(bold(13.0)).color(pal.rose))
        .child(
            text(message.to_string())
                .font(body(12.0))
                .color(pal.text)
                .wrap()
                .w_full()
                .dir(Direction::Auto),
        )
}

pub fn empty_box(title: &str, message: &str, pal: &Palette) -> El {
    card_pad(pal, 28.0)
        .w_full()
        .center()
        .gap(6.0)
        .child(text(title.to_string()).font(bold(14.0)).color(pal.text))
        .child(
            text(message.to_string())
                .font(body(12.0))
                .color(pal.muted)
                .wrap()
                .align(Align::Center)
                .max_w(500.0),
        )
}

pub fn kv_row(label: &str, value: &str, ltr: bool, pal: &Palette) -> El {
    let mut val = text(value.to_string()).font(body(12.0)).color(pal.text);
    val = if ltr { val.dir(Direction::Ltr) } else { val.wrap() };
    row()
        .w_full()
        .gap(12.0)
        .padding(10.0)
        .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
        .child(
            text(label.to_string())
                .font(body(11.5))
                .color(pal.muted)
                .w(104.0),
        )
        .child(val.grow(1.0).shrink().min_w(0.0))
}

pub fn number_label(value: u64) -> String {
    format_number(value)
}

pub fn h1(text_value: &str, pal: &Palette) -> El {
    text(text_value.to_string())
        .font(display(28.0))
        .color(pal.text)
}
