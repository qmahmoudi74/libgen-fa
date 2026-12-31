use rune::{Align, El, ScrollSpec, col, el, icon, row, text};

use crate::app::{Page, State};
use crate::core::format::{format_bytes, format_number};
use crate::ui::components::progress_bar;
use crate::ui::icons;
use crate::ui::theme::{Palette, R_INNER, R_PILL, body, display, medium, mono};

struct NavItem {
    page: Page,
    label: &'static str,
    icon: &'static rune::Icon,
}

fn nav_group(label: &str, items: &[NavItem], s: &State, pal: &Palette) -> El {
    let mut group = col().gap(4.0).w_full();
    group = group.child(
        text(label.to_string())
            .font(medium(10.0))
            .color(pal.muted)
            .px(12.0)
            .py(4.0)
            .dir(rune::Direction::Rtl),
    );
    for item in items {
        let active = s.page == item.page;
        let page = item.page;
        let mut entry = row()
            .key(format!("nav-{:?}", item.page))
            .role("button")
            .label(item.label)
            .focusable(true)
            .h(40.0)
            .w_full()
            .px(12.0)
            .gap(10.0)
            .center_y()
            .radius(R_PILL)
            .fill(if active { pal.brand_soft } else { pal.sidebar })
            .hover_fill(if active {
                pal.brand_soft.mix(pal.brand, 0.08)
            } else {
                pal.surface2
            })
            .press_scale(0.98)
            .on_press(move |st: &mut State| {
                st.navigate(page);
                if page == Page::Latest && !matches!(st.latest, crate::app::LoadState::Ready(_)) {
                    st.load_latest(st.latest_page.max(1));
                }
                if page == Page::Status && st.status.probe.is_none() && !st.status.loading {
                    st.refresh_probe();
                }
            })
            .child(icon(
                item.icon,
                17.0,
            )
            .color(if active { pal.brand } else { pal.muted }))
            .child(
                text(item.label.to_string())
                    .font(if active { medium(12.5) } else { body(12.5) })
                    .color(if active { pal.brand } else { pal.text })
                    .grow(1.0)
                    .align(Align::Start),
            );
        if active {
            entry = entry.child(
                el()
                    .size(6.0, 6.0)
                    .radius(R_PILL)
                    .fill(pal.brand),
            );
        }
        group = group.child(entry);
    }
    group
}

fn model_footer(s: &State, pal: &Palette) -> El {
    let model = s.core.model_status();
    let ai = s.core.ai_status();
    let mut block = col().gap(6.0).w_full();
    if model.state != "ready" {
        let percent = model.percent();
        let (label, color) = match model.state.as_str() {
            "downloading" => ("در حال دانلود مدل‌های هوش مصنوعی", pal.gold),
            "checking" => ("بررسی فایل‌های مدل…", pal.gold),
            "error" => ("دانلود مدل ناموفق بود", pal.rose),
            _ => ("آماده‌سازی مدل‌های هوش مصنوعی", pal.muted),
        };
        block = block.child(
            row().w_full().justify_between().center_y()
                .child(
                    text(label.to_string())
                        .font(medium(10.5))
                        .color(color)
                        .grow(1.0)
                        .wrap(),
                )
                .child(
                    text(format!("{}٪", format_number(percent.round() as u64)))
                        .font(mono(10.0))
                        .color(pal.muted),
                ),
        );
        block = block.child(progress_bar(
            percent / 100.0,
            if model.state == "error" { pal.rose } else { pal.brand },
            pal,
            6.0,
        ));
        let mut detail = format!(
            "{} از {}",
            format_bytes(model.downloaded_bytes),
            format_bytes(model.total_bytes)
        );
        if model.state == "downloading" && model.speed_bps > 1024 {
            detail.push_str(&format!(" · {}", format_bytes(model.speed_bps)));
        }
        block = block.child(
            text(detail)
                .font(mono(9.5))
                .color(pal.muted)
                .dir(rune::Direction::Ltr),
        );
        if let Some(error) = &model.error {
            block = block.child(
                text(error.clone())
                    .font(body(9.5))
                    .color(pal.rose)
                    .wrap()
                    .max_lines(2)
                    .w_full()
                    .dir(rune::Direction::Auto),
            );
        }
        if model.state == "error" || model.state == "idle" {
            block = block.child(
                el()
                    .self_start()
                    .child(
                        el()
                            .key("sidebar-model-retry")
                            .role("button")
                            .label("تلاش دوباره برای دانلود مدل")
                            .focusable(true)
                            .h(28.0)
                            .px(10.0)
                            .center()
                            .radius(R_PILL)
                            .fill(pal.surface2)
                            .border(1.0, pal.border)
                            .hover_fill(pal.brand_soft)
                            .press_scale(0.97)
                            .on_press(|st: &mut State| {
                                st.core.retry_models();
                                st.notify("تلاش دوباره برای دانلود مدل‌ها شروع شد");
                            })
                            .child(
                                text("تلاش دوباره")
                                    .font(medium(10.5))
                                    .color(pal.text),
                            ),
                    ),
            );
        }
    } else {
        let (label, color) = match ai.state.as_str() {
            "ready" => ("هوش مصنوعی محلی آماده", pal.emerald),
            "loading" => ("بارگذاری مدل‌های هوش مصنوعی…", pal.gold),
            "error" => ("خطای مدل هوش مصنوعی", pal.gold),
            _ => ("در انتظار بارگذاری هوش مصنوعی", pal.muted),
        };
        block = block.child(
            row().w_full().gap(7.0).center_y()
                .child(el().size(7.0, 7.0).radius(R_PILL).fill(color))
                .child(
                    text(label.to_string())
                        .font(medium(10.5))
                        .color(color)
                        .grow(1.0)
                        .wrap(),
                ),
        );
        if ai.state == "loading" || ai.state == "idle" {
            block = block.child(
                text("مدل‌ها روی همین دستگاه بارگذاری می‌شوند.")
                    .font(body(10.0))
                    .color(pal.muted)
                    .wrap(),
            );
        }
    }
    col()
        .w_full()
        .gap(6.0)
        .padding(12.0)
        .radius(R_INNER)
        .fill(pal.surface)
        .border(1.0, pal.border)
        .child(block)
}

fn update_footer(s: &State, pal: &Palette) -> El {
    let update = s.core.update_status();
    if update.state == "latest" || update.state == "idle" || update.state == "checking" {
        return col();
    }
    let mut block = col().w_full().gap(6.0);
    match update.state.as_str() {
        "available" => {
            let info = update.info.clone();
            let version = info.as_ref().map(|i| i.version.clone()).unwrap_or_default();
            block = block
                .child(
                    text(format!("نسخهٔ جدید {version} موجود است"))
                        .font(medium(10.5))
                        .color(pal.emerald)
                        .wrap(),
                )
                .child(
                    el()
                        .self_start()
                        .child(
                            el()
                                .key("sidebar-update-install")
                                .role("button")
                                .label("دریافت و نصب به‌روزرسانی")
                                .focusable(true)
                                .h(28.0)
                                .px(10.0)
                                .center()
                                .radius(R_PILL)
                                .fill(pal.brand)
                                .hover_fill(pal.brand.mix(rune::Color::WHITE, 0.12))
                                .press_scale(0.97)
                                .on_press(move |st: &mut State| {
                                    if cfg!(windows) {
                                        st.notify("دانلود به‌روزرسانی شروع شد");
                                        st.core.install_update();
                                    } else if let Some(info) = st.core.update_status().info {
                                        st.pending_open = Some(info.page_url);
                                    }
                                })
                                .child(
                                    text(if cfg!(windows) {
                                        "دریافت و نصب"
                                    } else {
                                        "دریافت نسخهٔ جدید"
                                    })
                                    .font(medium(10.5))
                                    .color(pal.on_brand),
                                ),
                        ),
                );
        }
        "downloading" => {
            let fraction = if update.total > 0 {
                update.downloaded as f32 / update.total as f32
            } else {
                0.0
            };
            block = block
                .child(
                    text("در حال دریافت به‌روزرسانی…")
                        .font(medium(10.5))
                        .color(pal.gold),
                )
                .child(progress_bar(fraction, pal.brand, pal, 6.0))
                .child(
                    text(format!(
                        "{} از {}",
                        format_bytes(update.downloaded),
                        format_bytes(update.total)
                    ))
                    .font(mono(9.5))
                    .color(pal.muted)
                    .dir(rune::Direction::Ltr),
                );
        }
        "installing" => {
            block = block.child(
                text("در حال نصب به‌روزرسانی؛ برنامه به‌زودی بازمی‌گردد…")
                    .font(medium(10.5))
                    .color(pal.emerald)
                    .wrap(),
            );
        }
        "error" => {
            let info = update.info.clone();
            block = block
                .child(
                    text("به‌روزرسانی ناموفق بود")
                        .font(medium(10.5))
                        .color(pal.rose),
                )
                .child(
                    text(update.error.clone().unwrap_or_default())
                        .font(body(9.5))
                        .color(pal.muted)
                        .wrap()
                        .max_lines(3)
                        .dir(rune::Direction::Auto),
                );
            if info.is_some() {
                block = block.child(
                    el()
                        .self_start()
                        .child(
                            el()
                                .key("sidebar-update-retry")
                                .role("button")
                                .label("تلاش دوباره")
                                .focusable(true)
                                .h(28.0)
                                .px(10.0)
                                .center()
                                .radius(R_PILL)
                                .fill(pal.surface2)
                                .border(1.0, pal.border)
                                .hover_fill(pal.brand_soft)
                                .press_scale(0.97)
                                .on_press(|st: &mut State| {
                                    if cfg!(windows) {
                                        st.core.install_update();
                                    } else if let Some(info) = st.core.update_status().info {
                                        st.pending_open = Some(info.page_url);
                                    }
                                })
                                .child(
                                    text("تلاش دوباره")
                                        .font(medium(10.5))
                                        .color(pal.text),
                                ),
                        ),
                );
            }
        }
        _ => return col(),
    }
    col()
        .w_full()
        .padding(12.0)
        .radius(R_INNER)
        .fill(pal.surface)
        .border(1.0, pal.border)
        .child(block)
}

pub fn sidebar(s: &State, pal: &Palette) -> El {
    let brand = row().w_full().gap(10.0).center_y()
        .child(
            el()
                .size(42.0, 42.0)
                .radius(R_INNER)
                .fill(pal.brand)
                .center()
                .child(
                    text("ک")
                        .font(display(22.0))
                        .color(pal.on_brand),
                ),
        )
        .child(
            col().gap(1.0).grow(1.0).min_w(0.0)
                .child(
                    text("کتابخانهٔ فارسی")
                        .font(display(21.0))
                        .color(pal.text)
                        .truncate(),
                )
                .child(
                    text("Library Genesis")
                        .font(mono(9.5))
                        .color(pal.muted)
                        .dir(rune::Direction::Ltr),
                ),
        );

    let groups = [
        (
            "مرور",
            vec![
                NavItem { page: Page::Home, label: "خانه", icon: &icons::HOME },
                NavItem { page: Page::Search, label: "جست‌وجو", icon: &icons::SEARCH },
                NavItem { page: Page::Latest, label: "تازه‌ترین‌ها", icon: &icons::CLOCK },
                NavItem { page: Page::ForYou, label: "پیشنهاد هوشمند", icon: &icons::SPARKLE },
            ],
        ),
        (
            "کتابخانه",
            vec![
                NavItem { page: Page::Bookmarks, label: "نشان‌شده‌ها", icon: &icons::BOOKMARK },
                NavItem { page: Page::Batch, label: "جست‌وجوی دسته‌ای", icon: &icons::LIST },
            ],
        ),
        (
            "سامانه",
            vec![
                NavItem { page: Page::Status, label: "وضعیت سامانه", icon: &icons::PULSE },
                NavItem { page: Page::About, label: "درباره", icon: &icons::INFO },
            ],
        ),
    ];

    let mut nav = col().w_full().gap(14.0).padding(4.0);
    for (label, items) in &groups {
        nav = nav.child(nav_group(label, items, s, pal));
    }

    let mut sidebar_col = col()
        .key("sidebar")
        .w(254.0)
        .h_full()
        .fill(pal.sidebar)
        .border_sides([0.0, 0.0, 0.0, 1.0], pal.border)
        .padding(16.0)
        .gap(14.0)
        .child(brand)
        .child(
            col()
                .key("nav-scroll")
                .w_full()
                .grow(1.0)
                .min_h(0.0)
                .shrink()
                .scroll(ScrollSpec { stick_bottom: false })
                .child(nav),
        );

    if let Some((message, _)) = &s.toast {
        sidebar_col = sidebar_col.child(
            el()
                .w_full()
                .padding(10.0)
                .radius(R_INNER)
                .fill(pal.brand_soft)
                .border(1.0, pal.brand.mix(pal.border, 0.4))
                .child(
                    text(message.clone())
                        .font(body(10.5))
                        .color(pal.text)
                        .wrap()
                        .w_full(),
                ),
        );
    }

    sidebar_col = sidebar_col.child(update_footer(s, pal));
    sidebar_col = sidebar_col.child(model_footer(s, pal));

    let theme_button = el()
        .key("theme-toggle")
        .role("button")
        .label(if s.dark { "حالت روشن" } else { "حالت تیره" })
        .focusable(true)
        .h(38.0)
        .w_full()
        .px(12.0)
        .gap(8.0)
        .center_y()
        .radius(R_PILL)
        .fill(pal.surface2)
        .border(1.0, pal.border)
        .hover_fill(pal.brand_soft)
        .press_scale(0.98)
        .on_press(|st: &mut State| {
            st.dark = !st.dark;
            st.prefs.dark = st.dark;
            crate::core::storage::save_preferences(&st.prefs);
        })
        .child(icon(if s.dark { &icons::SUN } else { &icons::MOON }, 16.0).color(pal.text))
        .child(
            text(if s.dark { "حالت روشن" } else { "حالت تیره" }.to_string())
                .font(medium(11.5))
                .color(pal.text),
        );
    sidebar_col = sidebar_col.child(theme_button);

    sidebar_col
}
