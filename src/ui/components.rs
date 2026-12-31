use rune::{
    Align, Beat, Color, Direction, Easing, El, Icon, LoopSpec, Sequence, SurfaceFit, TextEdit,
    col, el, icon, row, text, text_input,
};

use crate::app::State;
use crate::core::format::{display_size, format_number};
use crate::core::types::Book;
use crate::ui::icons;
use crate::ui::theme::{
    BADGE_H, COVER_ASPECT, CTRL_LG, CTRL_MD, CTRL_SM, GRID_GAP, GRID_MIN, HINT_W, ICON_2XS, ICON_LG,
    ICON_MD, ICON_SM, ICON_XS, Palette, ROW_COVER_H, ROW_COVER_W, R_CARD, R_INNER, R_PILL, SPACE_1,
    SPACE_2, body, bold, display, medium, mono, sp,
};

pub fn card(pal: &Palette) -> El {
    // سطح گروه‌ها هم‌رنگ زمینهٔ اصلی است؛ ساختار فقط از خطوط مویی می‌آید.
    col()
        .fill(pal.bg)
        .border(1.0, pal.border)
        .radius(R_CARD)
        .min_w(0.0)
}

pub fn card_pad(pal: &Palette, pad: f32) -> El {
    card(pal).padding(pad)
}

/// سطح پیوسته و بدون فاصله؛ بخش‌ها داخل آن با خطوط ۱ پیکسلی از هم جدا می‌شوند.
pub fn sheet(pal: &Palette) -> El {
    // بدون سطح متمایز: ستون اصلی در همهٔ صفحه‌ها یک رنگ دارد و فقط خطوط ۱px گروه‌ها را می‌سازند.
    col()
        .w_full()
        .min_w(0.0)
        .fill(pal.bg)
        .border(1.0, pal.border)
        .radius(R_CARD)
}

pub fn section_title(title: &str, subtitle: Option<&str>, pal: &Palette) -> El {
    let mut column = col().gap(sp(0.5)).w_full();
    column = column.child(
        text(title.to_string())
            .font(bold(14.0))
            .color(pal.text)
            .align(Align::Start),
    );
    if let Some(subtitle) = subtitle {
        column = column.child(
            text(subtitle.to_string())
                .font(body(11.0))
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

/// چهار حالت استاندارد عناصر تعاملی: توپر، دورخط‌دار، شبح و ملایم.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Variant {
    Solid,
    Outline,
    Ghost,
    Subtle,
}

#[derive(Clone, Copy)]
pub struct VariantStyle {
    pub fill: Color,
    pub hover: Color,
    pub press: Color,
    pub fg: Color,
    pub border: Color,
    pub hover_border: Color,
}

/// رنگ‌های هر حالت را برمی‌گرداند تا همهٔ کنترل‌ها یک زبان بصری داشته باشند.
pub fn variant_style(variant: Variant, active: bool, pal: &Palette) -> VariantStyle {
    let soft_hover = pal.surface2.mix(pal.bg, 0.35);
    match variant {
        Variant::Solid => VariantStyle {
            fill: pal.brand,
            hover: pal.brand.mix(Color::WHITE, 0.10),
            press: pal.brand.mix(Color::BLACK, 0.14),
            fg: pal.on_brand,
            border: pal.brand,
            hover_border: pal.brand,
        },
        Variant::Outline => VariantStyle {
            fill: Color::TRANSPARENT,
            hover: soft_hover,
            press: pal.surface2,
            fg: pal.text,
            border: pal.control,
            hover_border: pal.text,
        },
        Variant::Ghost => VariantStyle {
            fill: Color::TRANSPARENT,
            hover: soft_hover,
            press: pal.surface2,
            fg: if active { pal.brand } else { pal.text },
            border: Color::TRANSPARENT,
            hover_border: Color::TRANSPARENT,
        },
        Variant::Subtle => {
            if active {
                let base = if pal.dark { 0.40 } else { 0.15 };
                VariantStyle {
                    fill: pal.brand_soft.mix(pal.bg, base),
                    hover: pal.brand_soft.mix(pal.bg, (base - 0.16).max(0.0)),
                    press: pal.brand_soft,
                    fg: pal.brand,
                    border: Color::TRANSPARENT,
                    hover_border: Color::TRANSPARENT,
                }
            } else {
                let fill = pal
                    .surface2
                    .mix(pal.text, if pal.dark { 0.04 } else { 0.035 });
                VariantStyle {
                    fill,
                    hover: fill.mix(pal.brand, 0.10),
                    press: fill.mix(pal.text, 0.06),
                    fg: pal.text,
                    border: Color::TRANSPARENT,
                    hover_border: Color::TRANSPARENT,
                }
            }
        }
    }
}

/// استایل حالت را روی هر عنصر تعاملی اعمال می‌کند (گوشهٔ تیز، خط ۱px، فوکوس ۲px).
pub fn apply_variant(element: El, variant: Variant, active: bool, pal: &Palette) -> El {
    let style = variant_style(variant, active, pal);
    element
        .radius(R_INNER)
        .fill(style.fill)
        .border(1.0, style.border)
        .hover_fill(style.hover)
        .hover_border(style.hover_border)
        .press_fill(style.press)
        .press_scale(0.97)
        .focus_ring(2.0, 2.0, pal.brand)
}

pub fn button(
    key: impl Into<String>,
    label: &str,
    variant: Variant,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    button_inner(key.into(), label, None, variant, false, pal, on_press)
}

pub fn button_with_icon(
    key: impl Into<String>,
    label: &str,
    glyph: &'static Icon,
    variant: Variant,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    button_inner(key.into(), label, Some(glyph), variant, false, pal, on_press)
}

/// دکمهٔ آیکون‌دار با حالت فعال (مثلاً نشان‌کردن کتاب).
pub fn button_toggle(
    key: impl Into<String>,
    label: &str,
    glyph: &'static Icon,
    variant: Variant,
    active: bool,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    button_inner(key.into(), label, Some(glyph), variant, active, pal, on_press)
}

fn button_inner(
    key: String,
    label: &str,
    glyph: Option<&'static Icon>,
    variant: Variant,
    active: bool,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let style = variant_style(variant, active, pal);
    let mut element = el()
        .key(key)
        .role("button")
        .label(label)
        .focusable(true)
        .h(CTRL_MD)
        .px(sp(3.0))
        .center()
        .gap(sp(1.5));
    element = apply_variant(element, variant, active, pal).on_press(on_press);
    if let Some(glyph) = glyph {
        element = element.child(icon(glyph, ICON_XS).color(style.fg));
    }
    element.child(text(label.to_string()).font(medium(11.5)).color(style.fg))
}

fn mini_button_inner(
    key: String,
    label: &str,
    variant: Variant,
    active: bool,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let style = variant_style(variant, active, pal);
    apply_variant(
        el()
            .key(key)
            .role("button")
            .label(label)
            .focusable(true)
            .h(CTRL_SM)
            .px(sp(2.0))
            .center(),
        variant,
        active,
        pal,
    )
    .on_press(on_press)
    .child(text(label.to_string()).font(medium(10.5)).color(style.fg))
}

pub fn small_button(
    key: impl Into<String>,
    label: &str,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    mini_button_inner(key.into(), label, Variant::Outline, false, pal, on_press)
}

pub fn subtle_small_button(
    key: impl Into<String>,
    label: &str,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    mini_button_inner(key.into(), label, Variant::Subtle, false, pal, on_press)
}

pub fn ghost_small_button(
    key: impl Into<String>,
    label: &str,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    mini_button_inner(key.into(), label, Variant::Ghost, false, pal, on_press)
}

/// دکمهٔ شبح‌مانند و بی‌حاشیه برای اکشن‌های ناوبری مثل «بازگشت»؛ شبیه چیپ نیست.
pub fn ghost_button(
    key: impl Into<String>,
    label: &str,
    glyph: &'static Icon,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    apply_variant(
        el()
            .key(key.into())
            .role("button")
            .label(label)
            .focusable(true)
            .h(CTRL_SM)
            .px(sp(1.5))
            .center()
            .gap(sp(1.0)),
        Variant::Ghost,
        false,
        pal,
    )
    .on_press(on_press)
    .child(icon(glyph, ICON_XS).color(pal.muted))
    .child(
        text(label.to_string())
            .font(medium(11.0))
            .color(pal.text.mix(pal.muted, 0.12)),
    )
}

/// پیوند متنی با آیکون در انتها (سمت چپ در چیدمان راست‌به‌چپ)؛ برای «همهٔ تازه‌ها» و لینک‌های مشابه.
pub fn link_button(
    key: impl Into<String>,
    label: &str,
    glyph: &'static Icon,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    apply_variant(
        el()
            .key(key.into())
            .role("button")
            .label(label)
            .focusable(true)
            .h(CTRL_SM)
            .px(sp(1.5))
            .center()
            .gap(sp(1.0)),
        Variant::Ghost,
        false,
        pal,
    )
    .on_press(on_press)
    .child(text(label.to_string()).font(medium(11.0)).color(pal.brand))
    .child(icon(glyph, ICON_XS).color(pal.brand))
}

/// دکمهٔ مربعی آیکونی: غیرفعال = شبح، فعال = ملایم (Subtle) با رنگ برند.
pub fn icon_button(
    key: impl Into<String>,
    label: &str,
    glyph: &'static Icon,
    pal: &Palette,
    active: bool,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let variant = if active { Variant::Subtle } else { Variant::Ghost };
    let style = variant_style(variant, active, pal);
    apply_variant(
        el()
            .key(key.into())
            .role("button")
            .label(label)
            .focusable(true)
            .size(CTRL_MD, CTRL_MD)
            .center(),
        variant,
        active,
        pal,
    )
    .on_press(on_press)
    .child(
        icon(glyph, ICON_SM).color(if active {
            style.fg
        } else {
            pal.muted.mix(pal.text, 0.30)
        }),
    )
}

/// تراشهٔ انتخاب: غیرفعال = شبح، فعال = ملایم (Subtle) با رنگ برند.
pub fn chip(
    key: impl Into<String>,
    label: &str,
    active: bool,
    pal: &Palette,
    on_press: impl Fn(&mut State) + 'static,
) -> El {
    let variant = if active { Variant::Subtle } else { Variant::Ghost };
    let style = variant_style(variant, active, pal);
    apply_variant(
        el()
            .key(key.into())
            .role("button")
            .label(label)
            .focusable(true)
            .h(CTRL_SM)
            .px(sp(2.25))
            .center(),
        variant,
        active,
        pal,
    )
    .on_press(on_press)
    .child(
        text(label.to_string())
            .font(if active { medium(10.5) } else { body(10.5) })
            .color(if active {
                style.fg
            } else {
                pal.muted.mix(pal.text, 0.35)
            }),
    )
}


pub fn badge(label: &str, color: Color, pal: &Palette) -> El {
    el()
        .h(BADGE_H)
        .px(sp(1.5))
        .center()
        .radius(R_PILL)
        .fill(color.mix(pal.surface, 0.88))
        .border(1.0, color.mix(pal.border, 0.55))
        .child(
            text(label.to_string())
                .font(medium(9.0))
                .color(color)
                .dir(if label.chars().all(|c| c.is_ascii()) {
                    Direction::Ltr
                } else {
                    Direction::Auto
                }),
        )
}

/// برچسب فراداده‌ای کتاب؛ خنثی و کم‌سر‌و‌صدا مثل برچسب‌های یک کاتالوگ چاپی.
/// رنگ فقط برای وضعیت‌ها و اکشن‌ها نگه داشته می‌شود تا جلدها و دکمهٔ اصلی برجسته بمانند.
pub fn meta_tag(label: &str, pal: &Palette) -> El {
    el()
        .h(BADGE_H)
        .px(sp(1.25))
        .center()
        .radius(R_PILL)
        .fill(pal.surface2.mix(pal.surface, 0.55))
        .border(1.0, pal.border.mix(pal.surface, 0.25))
        .child(
            text(label.to_string())
                .font(mono(8.5))
                .color(pal.muted.mix(pal.text, 0.18))
                .dir(if label.chars().all(|c| c.is_ascii()) {
                    Direction::Ltr
                } else {
                    Direction::Auto
                }),
        )
}

pub fn field(edit: &TextEdit, pal: &Palette) -> El {
    text_input(edit, body(12.0))
        .placeholder_font(body(11.5))
        .single_line()
        .align_y(Align::Center)
        .h(CTRL_LG)
        .px(sp(2.5))
        .radius(R_PILL)
        .fill(pal.surface)
        .border(1.0, pal.control)
        .hover_border(pal.text)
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
    let mut col = col().gap(sp(0.5)).w_full();
    col = col.child(
        text(title.to_string())
            .font(display(23.0))
            .color(pal.text)
            .align(Align::Start),
    );
    if let Some(subtitle) = subtitle {
        col = col.child(
            text(subtitle.to_string())
                .font(body(11.5))
                .color(pal.muted)
                .wrap()
                .align(Align::Start)
                .max_w(sp(190.0)),
        );
    }
    col
}

fn cover_scheme(seed: &str, pal: &Palette) -> (Color, Color) {
    let hash: u32 = seed.bytes().fold(17_u32, |acc, b| acc.wrapping_mul(31).wrapping_add(b as u32));
    match hash % 4 {
        0 => (pal.brand, pal.violet),
        1 => (pal.emerald, pal.brand),
        2 => (pal.violet, pal.gold),
        _ => (pal.brand, pal.emerald),
    }
}

/// هنر جلد: در حالت بارگذاری یک اسکلت بلورشده با درخشش متحرک است و در حالت
/// جایگزین، یک جلد تمام‌قد طراحي‌شده (بدون «حرف اول» بزرگ).
pub fn cover_art(key: &str, seed: &str, pal: &Palette, title: &str, loading: bool) -> El {
    let (c1, c2) = cover_scheme(seed, pal);
    let (top, bottom) = if loading {
        let base_mix = if pal.dark { 0.68 } else { 0.80 };
        (
            c1.mix(pal.surface, base_mix),
            c2.mix(pal.surface, (base_mix + 0.08).min(0.92)),
        )
    } else if pal.dark {
        (c1.mix(pal.surface, 0.28), c2.mix(pal.surface, 0.50))
    } else {
        (c1.mix(Color::BLACK, 0.10), c2.mix(Color::BLACK, 0.18))
    };
    let blob1 = if loading {
        c1.mix(pal.surface, 0.25).alpha(0.38)
    } else {
        c1.mix(Color::WHITE, 0.10).alpha(0.40)
    };
    let blob2 = if loading {
        c2.mix(pal.surface, 0.20).alpha(0.30)
    } else {
        c2.mix(Color::WHITE, 0.08).alpha(0.34)
    };
    let mut base = el()
        .key(format!("{key}-art"))
        .w_full()
        .h_full()
        .fill(pal.surface2)
        .gradient(top, bottom);
    // لکه‌های نرم و بلورشده برای حس «لودینگ بلر»
    let blobs = col()
        .key(format!("{key}-blobs"))
        .absolute(0.0, 0.0)
        .w_full()
        .h_full()
        .justify_between()
        .child(
            el()
                .key(format!("{key}-blob1"))
                .w_frac(0.78)
                .h_frac(0.50)
                .fill(blob1)
                .blur(30.0),
        )
        .child(
            el()
                .key(format!("{key}-blob2"))
                .self_end()
                .w_frac(0.66)
                .h_frac(0.52)
                .fill(blob2)
                .blur(34.0),
        );
    base = base.child(blobs);

    if loading {
        let ink = pal.text;
        let art = col()
            .key(format!("{key}-loading"))
            .absolute(0.0, 0.0)
            .w_full()
            .h_full()
            .justify_between()
            .padding(sp(3.0))
            .child(
                el()
                    .self_start()
                    .size(sp(6.0), sp(6.0))
                    .center()
                    .child(icon(&icons::BOOK_OPEN, ICON_LG).color(ink.alpha(0.26))),
            )
            .child(
                col()
                    .w_full()
                    .gap(sp(1.25))
                    .child(el().w_frac(0.78).h(sp(1.5)).fill(ink.alpha(0.16)))
                    .child(el().w_frac(0.52).h(sp(1.5)).fill(ink.alpha(0.10))),
            );
        base = base.child(art);
        // نوار درخشان متحرک؛ فقط تا زمان آماده‌شدن یا خطای جلد اجرا می‌شود.
        let shine_alpha = if pal.dark { 0.075 } else { 0.30 };
        base = base.child(
            el()
                .key(format!("{key}-shine"))
                .absolute(0.0, 0.0)
                .w(sp(14.5))
                .h_full()
                .fill(Color::WHITE.alpha(shine_alpha))
                .looping(LoopSpec::slide(1.2, [-1.2, 0.0], [5.4, 0.0]).easing(Easing::LINEAR)),
        );
    } else {
        // جلد جایگزین ثابت و آرام (بدون انیمیشن)
        base = base.child(
            col()
                .key(format!("{key}-fallback"))
                .absolute(0.0, 0.0)
                .w_full()
                .h_full()
                .justify_between()
                .items_center()
                .padding(sp(3.5))
                .child(
                    el()
                        .size(sp(8.5), sp(8.5))
                        .border(1.0, Color::WHITE.alpha(0.26))
                        .center()
                        .child(icon(&icons::BOOK_OPEN, ICON_MD).color(Color::WHITE.alpha(0.92))),
                )
                .child(
                    col()
                        .w_full()
                        .items_center()
                        .gap(sp(1.0))
                        .child(
                            text(title.to_string())
                                .font(medium(11.0))
                                .color(Color::WHITE.alpha(0.95))
                                .wrap()
                                .max_lines(3)
                                .align(Align::Center)
                                .w_full(),
                        )
                        .child(
                            text("LIBRARY GENESIS".to_string())
                                .font(mono(7.0))
                                .color(Color::WHITE.alpha(0.60))
                                .dir(Direction::Ltr),
                        ),
                ),
        );
    }
    base
}

/// جلد کتاب: تا آماده‌شدن تصویر واقعی، اسکلت بلورشده با درخشش متحرک نمایش داده
/// می‌شود؛ پس از خطا هم یک جلد جایگزین ثابت و بدون «حرف اول» دیده می‌شود.
/// اگر `width <= 0` باشد، عرض پر می‌شود و ارتفاع از نسبت جلد کتاب به‌دست می‌آید.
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
        format!(
            "cover-static-{}",
            &title.chars().take(12).collect::<String>()
        )
    };
    let mut base = el()
        .key(key.clone())
        .radius(R_INNER)
        .clip_rounded(R_INNER)
        .fill(pal.surface2)
        .shrink();
    if width <= 0.0 {
        base = base.w_full().aspect_ratio(COVER_ASPECT);
    } else {
        base = base.w(width).h(height);
    }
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
            if image.error().is_some() {
                return base.child(cover_art(&key, md5, pal, title, false));
            }
        }
        if state.core.download_failed(md5) {
            return base.child(cover_art(&key, md5, pal, title, false));
        }
        return base.child(cover_art(&key, md5, pal, title, true));
    }
    base.child(cover_art(&key, title, pal, title, false))
}

pub fn rating_dot(color: Color, pal: &Palette) -> El {
    el().size(sp(1.75), sp(1.75)).radius(R_PILL).fill(color).border(1.0, pal.surface)
}

pub fn meta_badges(book: &Book, pal: &Palette) -> El {
    let mut meta_row = row().flex_wrap().gap(sp(0.75)).w_full();
    if !book.extension.is_empty() {
        meta_row = meta_row.child(meta_tag(&book.extension.to_uppercase(), pal));
    }
    if !book.language.is_empty() {
        meta_row = meta_row.child(meta_tag(&book.language, pal));
    }
    if !book.year.is_empty() {
        meta_row = meta_row.child(meta_tag(&book.year, pal));
    }
    if !book.size.is_empty() {
        meta_row = meta_row.child(meta_tag(&display_size(&book.size), pal));
    }
    meta_row
}

/// کارت کتاب به‌صورت شبکه‌ای با جلد بزرگ.
pub fn book_card(state: &State, book: &Book, pal: &Palette) -> El {
    let id = book.route_key();
    let can_open = !id.is_empty() && id.chars().all(|c| c.is_ascii_digit());
    let cover = cover_el(
        state,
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
        .child(meta_badges(book, pal));
    if !book.publisher.is_empty() {
        info = info.child(
            text(book.publisher.clone())
                .font(body(9.5))
                .color(pal.muted)
                .truncate()
                .w_full(),
        );
    }
    if !can_open {
        info = info.child(
            text("جزئیات فایل برای این مورد در دسترس نیست")
                .font(body(9.5))
                .color(pal.gold)
                .wrap()
                .w_full(),
        );
    }
    // شبکهٔ تصویرمحور: بدون کادر و بدون خط دور جلد؛ جدایی با فاصلهٔ سفید انجام می‌شود.
    let mut card_el = col()
        .key(format!("book-{id}-{}", book.md5))
        .w_full()
        .min_w(0.0)
        .gap(0.0)
        .fill(Color::TRANSPARENT)
        .child(cover)
        .child(info);
    if can_open {
        let open_id = id.clone();
        card_el = card_el
            .focusable(true)
            .role("button")
            .label(format!("جزئیات {}", book.title))
            .focus_ring(2.0, 2.0, pal.brand)
            .press_scale(0.995)
            .on_press(move |s: &mut State| s.open_detail(open_id.clone()));
    }
    card_el
}

/// ردیف کتاب برای نمای لیستی؛ خط جداکننده از لبهٔ متن شروع می‌شود و ردیف آخر خط ندارد.
pub fn book_row(state: &State, book: &Book, pal: &Palette, divider: bool) -> El {
    let id = book.route_key();
    let can_open = !id.is_empty() && id.chars().all(|c| c.is_ascii_digit());
    let cover = cover_el(
        state,
        &book.md5,
        book.cover_bucket,
        &book.title,
        &book.isbn,
        ROW_COVER_W,
        ROW_COVER_H,
        pal,
    );
    let mut info = col().grow(1.0).min_w(0.0).gap(sp(1.25));
    info = info
        .child(
            text(book.title.clone())
                .font(medium(13.0))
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
            .font(body(11.0))
            .color(pal.muted)
            .truncate()
            .w_full(),
        )
        .child(meta_badges(book, pal));
    if !book.publisher.is_empty() {
        info = info.child(
            text(book.publisher.clone())
                .font(body(10.0))
                .color(pal.muted)
                .truncate()
                .w_full(),
        );
    }
    let hint = el()
        .w(HINT_W)
        .h(ROW_COVER_H)
        .shrink()
        .center()
        .gap(sp(1.5))
        .fill(pal.surface2.mix(pal.surface, 0.55))
        .child(icon(&icons::BOOK_OPEN, ICON_MD).color(pal.brand))
        .child(
            text("مشاهدهٔ جزئیات")
                .font(medium(10.0))
                .color(pal.text.mix(pal.muted, 0.12)),
        )
        .child(
            row()
                .gap(sp(0.75))
                .center_y()
                .child(text("بازکردن").font(body(9.5)).color(pal.muted))
                .child(icon(&icons::FORWARD, ICON_2XS).color(pal.muted)),
        );
    let mut body = row()
        .key(format!("book-row-body-{id}-{}", book.md5))
        .w_full()
        .grow(1.0)
        .h(ROW_COVER_H)
        .gap(sp(3.0))
        .center_y()
        .child(info)
        .child(hint);
    if divider {
        body = body.border_sides([0.0, 0.0, 1.0, 0.0], pal.border);
    }
    let mut row_el = row()
        .key(format!("book-row-{id}-{}", book.md5))
        .w_full()
        .min_w(0.0)
        .gap(sp(3.0))
        .px(sp(2.5))
        .pt(sp(2.5))
        .pb(if divider { sp(0.0) } else { sp(2.5) })
        .fill(pal.bg)
        .hover_fill(pal.surface2.mix(pal.surface, 0.60))
        .child(cover)
        .child(body);
    if can_open {
        let open_id = id.clone();
        row_el = row_el
            .focusable(true)
            .role("button")
            .label(format!("جزئیات {}", book.title))
            .focus_ring(2.0, 2.0, pal.brand)
            .press_scale(0.995)
            .on_press(move |s: &mut State| s.open_detail(open_id.clone()));
    }
    row_el
}

/// کارت اسکلت کتاب برای حالت بارگذاری شبکهٔ نتایج/تازه‌ها؛ هم‌سبک با کارت‌های تصویرمحور و بدون کادر.
fn skeleton_card(pal: &Palette, index: usize) -> El {
    let seed = format!("skeleton-{index}");
    let bar = pal.surface2.mix(pal.border, 0.7);
    let cover = el()
        .key(format!("skel-cover-{index}"))
        .w_full()
        .aspect_ratio(COVER_ASPECT)
        .clip_rounded(R_INNER)
        .fill(pal.surface2)
        .child(cover_art(&seed, &seed, pal, "", true));
    let info = col()
        .w_full()
        .min_w(0.0)
        .gap(sp(1.5))
        .pt(sp(2.0))
        .pb(sp(1.0))
        .px(sp(0.25))
        .child(el().w_frac(0.92).h(sp(2.5)).fill(bar))
        .child(el().w_frac(0.64).h(sp(2.5)).fill(bar))
        .child(
            row()
                .gap(sp(1.25))
                .child(el().w(sp(10.5)).h(sp(4.25)).fill(bar))
                .child(el().w(sp(12.5)).h(sp(4.25)).fill(bar))
                .child(el().w(sp(8.5)).h(sp(4.25)).fill(bar)),
        )
        .child(el().w_frac(0.46).h(sp(2.0)).fill(bar));
    col()
        .key(format!("skeleton-card-{index}"))
        .w_full()
        .min_w(0.0)
        .gap(0.0)
        .fill(Color::TRANSPARENT)
        .child(cover)
        .child(info)
}

/// شبکه‌ای از کارت‌های اسکلت هم‌اندازهٔ نتایج واقعی؛ با همان فاصلهٔ شبکهٔ تصویرمحور.
pub fn skeleton_grid(pal: &Palette, count: usize) -> El {
    let mut grid = el().w_full().auto_fill_columns(GRID_MIN).gap(GRID_GAP);
    for index in 0..count {
        grid = grid.child(skeleton_card(pal, index));
    }
    grid
}

const PULSE: &[Beat] = &[
    Beat::new(0.0).opacity(0.25),
    Beat::new(0.45).opacity(1.0).easing(Easing::EASE_IN_OUT),
    Beat::new(0.9).opacity(0.25).easing(Easing::EASE_IN_OUT),
];

pub fn loading_box(label: &str, pal: &Palette) -> El {
    let mut dots = row().gap(sp(1.25)).center_y();
    for index in 0..3 {
        dots = dots.child(
            el()
                .key(format!("load-dot-{index}"))
                .size(sp(1.5), sp(1.5))
                .fill(pal.brand)
                .sequence(Sequence::new(PULSE).delay(f64::from(index) * 0.14).repeating()),
        );
    }
    col()
        .w_full()
        .padding(sp(2.5))
        .center_y()
        .gap(sp(2.0))
        .child(dots)
        .child(text(label.to_string()).font(body(11.5)).color(pal.muted))
}

pub fn error_box(message: &str, pal: &Palette) -> El {
    col()
        .w_full()
        .padding(sp(3.0))
        .gap(sp(1.0))
        .fill(pal.rose.mix(pal.surface, 0.94))
        .border(1.0, pal.rose.alpha(0.45))
        .child(
            row()
                .gap(sp(1.5))
                .center_y()
                .child(icon(&icons::ALERT, ICON_XS).color(pal.rose))
                .child(text("مشکلی پیش آمد").font(bold(12.0)).color(pal.rose)),
        )
        .child(
            text(message.to_string())
                .font(body(11.0))
                .color(pal.text)
                .wrap()
                .w_full()
                .dir(Direction::Auto),
        )
}

pub fn empty_box(title: &str, message: &str, pal: &Palette) -> El {
    col()
        .w_full()
        .padding(sp(6.0))
        .center()
        .gap(sp(1.25))
        .child(
            el()
                .size(sp(8.5), sp(8.5))
                .fill(pal.surface2)
                .center()
                .child(icon(&icons::LIBRARY, ICON_SM).color(pal.muted)),
        )
        .child(text(title.to_string()).font(medium(12.5)).color(pal.text))
        .child(
            text(message.to_string())
                .font(body(11.0))
                .color(pal.muted)
                .wrap()
                .align(Align::Center)
                .max_w(sp(115.0)),
        )
}

pub fn kv_row(label: &str, value: &str, ltr: bool, pal: &Palette, divider: bool) -> El {
    let mut val = text(value.to_string()).font(body(11.5)).color(pal.text);
    val = if ltr { val.dir(Direction::Ltr) } else { val.wrap() };
    let mut inner = row()
        .key("kv-inner")
        .w_full()
        .gap(sp(2.5))
        .py(sp(1.75))
        .child(
            text(label.to_string())
                .font(body(10.5))
                .color(pal.muted)
                .w(sp(24.0)),
        )
        .child(val.grow(1.0).shrink().min_w(0.0));
    if divider {
        // خط از لبهٔ متن (۱۲ پیکسل داخل‌تر) شروع می‌شود و تا انتهای متن ادامه دارد.
        inner = inner.border_sides([0.0, 0.0, 1.0, 0.0], pal.border);
    }
    row().w_full().px(sp(3.0)).child(inner)
}

pub fn number_label(value: u64) -> String {
    format_number(value)
}

pub fn divider(pal: &Palette) -> El {
    el().w_full().h(sp(0.25)).fill(pal.border)
}

pub fn spacer() -> El {
    el().grow(1.0)
}

pub fn vspace(height: f32) -> El {
    el().w_full().h(height)
}

pub fn hspace(width: f32) -> El {
    el().w(width).h(sp(0.25))
}

pub fn row_gap() -> f32 {
    SPACE_2
}

pub fn card_gap() -> f32 {
    SPACE_1
}
