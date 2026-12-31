pub mod components;
pub mod icons;
pub mod pages;
pub mod sidebar;
pub mod theme;

use rune::{Cx, Direction, El, ScrollSpec, Tx, col, el, icon, row, text};

use crate::app::{Page, State};
use crate::ui::components::{Variant, apply_variant, icon_button};
use crate::ui::theme::{
    CONTENT_MAX, CONTENT_PAD_X, CONTENT_PAD_Y, CTRL_MD, ICON_XS, Palette, TITLEBAR_H, TOAST_H,
    TOPBAR_H, WINDOW_CONTROL_W, body, medium, palette, palette_increased_contrast,
    palette_system_contrast, sp,
};

fn active_palette(s: &State, cx: &Cx<State>) -> Palette {
    if let Some(system) = cx.system_contrast() {
        return palette_system_contrast(s.dark, &system);
    }
    if cx.system_increased_contrast() {
        return palette_increased_contrast(s.dark);
    }
    palette(s.dark)
}

fn page_label(s: &State) -> &'static str {
    match s.page {
        Page::Home => "جست‌وجو",
        Page::Search => "نتایج جست‌وجو",
        Page::Latest => "تازه‌ترین‌ها",
        Page::Detail => "جزئیات کتاب",
        Page::ForYou => "پیشنهاد هوشمند",
        Page::Batch => "جست‌وجوی دسته‌ای",
        Page::Bookmarks => "نشان‌شده‌ها",
        Page::Settings | Page::Status => "تنظیمات",
        Page::About => "درباره",
    }
}

fn window_control(
    key: &'static str,
    label: &'static str,
    glyph: &'static rune::Icon,
    hover: rune::Color,
    fg: rune::Color,
    ring: rune::Color,
    action: fn(&mut Tx),
) -> El {
    el()
        .key(key)
        .no_window_drag()
        .role("button")
        .label(label)
        .focusable(true)
        .w(WINDOW_CONTROL_W)
        .h(TITLEBAR_H)
        .center()
        .fill(rune::Color::TRANSPARENT)
        .hover_fill(hover)
        .focus_ring(2.0, -2.0, ring)
        .on_press(move |_s: &mut State, tx: &mut Tx| action(tx))
        .child(icon(glyph, ICON_XS).color(fg))
}

fn titlebar(pal: &Palette) -> El {
    let brand = sidebar::brand_mark(pal);
    let brand_button = el()
        .key("titlebar-brand")
        .no_window_drag()
        .role("button")
        .label("رفتن به خانه")
        .focusable(true)
        .px(sp(3.0))
        .h(TITLEBAR_H)
        .center_y()
        .hover_fill(pal.surface2.mix(pal.bg, 0.4))
        .focus_ring(2.0, -2.0, pal.brand)
        .on_press(|st: &mut State| st.navigate(Page::Home))
        .child(brand);
    let close_hover = theme::hexc("#d64545");
    let controls = row()
        .key("window-controls")
        .h(TITLEBAR_H)
        .gap(0.0)
        .child(window_control(
            "win-min",
            "کوچک‌کردن پنجره",
            &icons::MINIMIZE,
            pal.surface2,
            pal.muted,
            pal.brand,
            |tx| tx.minimize(),
        ))
        .child(window_control(
            "win-max",
            "بزرگ‌کردن یا بازگردانی پنجره",
            &icons::MAXIMIZE,
            pal.surface2,
            pal.muted,
            pal.brand,
            |tx| tx.toggle_maximized(),
        ))
        .child(window_control(
            "win-close",
            "بستن پنجره",
            &icons::CLOSE,
            close_hover,
            pal.text,
            pal.brand,
            |tx| tx.close_window(),
        ));
    row()
        .key("app-titlebar")
        .window_drag()
        .w_full()
        .h(TITLEBAR_H)
        .fill(pal.bg)
        .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
        .center_y()
        .child(brand_button)
        .child(el().grow(1.0).h(TITLEBAR_H))
        .child(controls)
}

fn download_indicator(s: &State, pal: &Palette) -> El {
    let tasks = s.core.download_tasks();
    let active: Vec<_> = tasks
        .iter()
        .filter(|task| task.state == "downloading")
        .collect();
    if active.is_empty() {
        return col();
    }
    let percent = active
        .iter()
        .map(|task| task.percent())
        .max()
        .unwrap_or(0);
    let label = if active.len() == 1 {
        format!("دانلود کتاب · {percent}٪")
    } else {
        format!("{} دانلود فعال · {percent}٪", active.len())
    };
    apply_variant(
        el()
            .key("topbar-download")
            .role("button")
            .label("نمایش دانلودهای در حال انجام")
            .focusable(true)
            .h(CTRL_MD)
            .px(sp(2.5))
            .center()
            .gap(sp(1.5)),
        Variant::Subtle,
        true,
        pal,
    )
    .on_press(|st: &mut State| st.navigate(Page::Settings))
    .child(icon(&icons::DOWNLOAD, ICON_XS).color(pal.brand))
    .child(
        text(label)
            .font(medium(10.5))
            .color(pal.brand),
    )
}

fn topbar(s: &State, pal: &Palette) -> El {
    let theme_icon = if s.dark { &icons::SUN } else { &icons::MOON };
    let mut actions = row()
        .key("topbar-actions")
        .gap(sp(1.0))
        .center_y()
        .child(icon_button(
            "topbar-theme",
            if s.dark { "حالت روشن" } else { "حالت تیره" },
            theme_icon,
            pal,
            false,
            |st: &mut State| {
                st.dark = !st.dark;
                st.prefs.dark = st.dark;
                crate::core::storage::save_preferences(&st.prefs);
            },
        ));
    // وقتی سایدبار بسته است، دکمهٔ بازکردن در کنار سایر ابزارهای نوار بالا (سمت چپ) می‌نشیند،
    // نه کنار عنوان صفحه؛ بنابراین شبیه دکمهٔ بازگشت دیده نمی‌شود.
    if !s.sidebar_open {
        actions = actions.child(
            icon_button(
                "sidebar-open",
                "بازکردن نوار کناری",
                &icons::SIDEBAR_PANEL,
                pal,
                false,
                |st: &mut State| st.toggle_sidebar(),
            )
            .help("بازکردن نوار کناری"),
        );
    }
    row()
        .key("topbar")
        .w_full()
        .h(TOPBAR_H)
        .px(sp(3.0))
        .gap(sp(1.5))
        .center_y()
        .fill(pal.bg)
        .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
        .child(
            col()
                .gap(0.0)
                .grow(1.0)
                .min_w(0.0)
                .child(
                    text(page_label(s).to_string())
                        .font(medium(12.5))
                        .color(pal.text)
                        .align(rune::Align::Start),
                ),
        )
        .child(download_indicator(s, pal))
        .child(actions)
}

fn toast_banner(s: &State, pal: &Palette) -> El {
    let Some((message, _)) = &s.toast else {
        return col();
    };
    row()
        .key("toast-banner")
        .w_full()
        .h(TOAST_H)
        .px(sp(3.0))
        .gap(sp(1.5))
        .center_y()
        .fill(pal.surface2)
        .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
        .child(icon(&icons::INFO, ICON_XS).color(pal.brand))
        .child(
            text(message.clone())
                .font(body(11.0))
                .color(pal.text)
                .truncate()
                .grow(1.0),
        )
}

pub fn view(s: &State, cx: &mut Cx<State>) -> El {
    let pal = active_palette(s, cx);
    let page = pages::view_for_page(s, &pal);
    let mut body = row()
        .w_full()
        .grow(1.0)
        .min_h(0.0)
        .dir(Direction::Rtl)
        .fill(pal.bg);
    if s.sidebar_open {
        body = body.child(sidebar::sidebar(s, &pal));
        // جداکنندهٔ عمودی صریح بین سایدبار و ستون اصلی (۱px، از همان توکن خط مویی).
        body = body.child(
            el()
                .key("sidebar-divider")
                .w(sp(0.25))
                .h_full()
                .fill(pal.border),
        );
    }
    let main = col()
        .key("main")
        .grow(1.0)
        .min_w(0.0)
        .min_h(0.0)
        .h_full()
        .fill(pal.bg)
        .child(topbar(s, &pal))
        .child(toast_banner(s, &pal))
        .child(
            col()
                .key("page-scroll")
                .grow(1.0)
                .min_h(0.0)
                .shrink()
                .w_full()
                .scroll(ScrollSpec { stick_bottom: false })
                .child(
                    row()
                        .w_full()
                        .justify_center()
                        .child(
                            col()
                                .w_full()
                                .max_w(CONTENT_MAX)
                                .px(CONTENT_PAD_X)
                                .py(CONTENT_PAD_Y)
                                .gap(0.0)
                                .child(page),
                        ),
                ),
        );
    body = body.child(main);
    col()
        .w_full()
        .h_full()
        .fill(pal.bg)
        .child(titlebar(&pal))
        .child(body)
}
