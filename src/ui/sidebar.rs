use rune::{Align, Color, Direction, El, ScrollSpec, col, el, icon, row, text};

use crate::app::{LoadState, Page, State};
use crate::core::format::{format_bytes, format_number};
use crate::ui::components::{Variant, apply_variant, progress_bar};
use crate::ui::icons;
use crate::ui::theme::{
    CTRL_LG, CTRL_SM, ICON_MD, ICON_SM, Palette, PROGRESS_H, SIDEBAR_RAIL_W, SIDEBAR_W, TOPBAR_H,
    body, display, medium, mono, sp,
};

struct NavItem {
    page: Page,
    label: &'static str,
    icon: &'static rune::Icon,
}

fn nav_entry(item: &NavItem, active: bool, pal: &Palette) -> El {
    let page = item.page;
    let variant = if active { Variant::Subtle } else { Variant::Ghost };
    apply_variant(
        row()
            .key(format!("nav-{:?}", item.page))
            .role("button")
            .label(item.label)
            .focusable(true)
            .h(CTRL_LG)
            .w_full()
            .px(sp(3.0))
            .gap(sp(2.0))
            .center_y(),
        variant,
        active,
        pal,
    )
    .on_press(move |st: &mut State| {
        st.navigate(page);
        if page == Page::Latest && !matches!(st.latest, LoadState::Ready(_)) {
            st.load_latest(st.latest_page.max(1));
        }
        if page == Page::Settings && !st.status.attempted && !st.status.loading {
            st.refresh_probe();
        }
    })
    .child(icon(item.icon, ICON_SM).color(if active { pal.brand } else { pal.muted }))
    .child(
        text(item.label.to_string())
            .font(if active { medium(11.5) } else { body(11.5) })
            .color(if active {
                pal.text
            } else {
                pal.muted.mix(pal.text, 0.28)
            })
            .grow(1.0)
            .align(Align::Start),
    )
}

fn sidebar_toggle(pal: &Palette, expanded: bool) -> El {
    let label = if expanded {
        "جمع‌کردن نوار کناری"
    } else {
        "بازکردن نوار کناری"
    };
    apply_variant(
        el()
            .key("sidebar-toggle")
            .role("button")
            .label(label)
            .help(label)
            .focusable(true)
            .size(CTRL_SM, CTRL_SM)
            .center(),
        Variant::Ghost,
        false,
        pal,
    )
    .on_press(|st: &mut State| st.toggle_sidebar())
    .child(icon(&icons::SIDEBAR_PANEL, ICON_SM).color(pal.muted.mix(pal.text, 0.15)))
}

fn rail_nav_entry(item: &NavItem, active: bool, pal: &Palette) -> El {
    let page = item.page;
    let variant = if active { Variant::Subtle } else { Variant::Ghost };
    apply_variant(
        el()
            .key(format!("rail-nav-{:?}", item.page))
            .role("button")
            .label(item.label)
            .help(item.label)
            .focusable(true)
            .size(CTRL_LG, CTRL_LG)
            .center(),
        variant,
        active,
        pal,
    )
    .on_press(move |st: &mut State| {
        st.navigate(page);
        if page == Page::Latest && !matches!(st.latest, LoadState::Ready(_)) {
            st.load_latest(st.latest_page.max(1));
        }
        if page == Page::Settings && !st.status.attempted && !st.status.loading {
            st.refresh_probe();
        }
    })
    .child(
        icon(item.icon, ICON_MD).color(if active {
            pal.brand
        } else {
            pal.muted.mix(pal.text, 0.25)
        }),
    )
}

fn rail_ai_status(s: &State, pal: &Palette) -> El {
    let model = s.core.model_status();
    let ai = s.core.ai_status();
    let (color, label) = if model.state != "ready" {
        match model.state.as_str() {
            "downloading" => (
                pal.gold,
                format!(
                    "دریافت مدل‌های هوش مصنوعی · {}٪",
                    format_number(model.percent().round() as u64)
                ),
            ),
            "checking" => (pal.gold, "بررسی مدل‌ها…".to_string()),
            "error" => (pal.rose, "دانلود مدل ناموفق بود".to_string()),
            _ => (pal.muted, "آماده‌سازی مدل‌ها".to_string()),
        }
    } else {
        match ai.state.as_str() {
            "ready" => (pal.emerald, "هوش مصنوعی محلی آماده".to_string()),
            "loading" => (pal.gold, "بارگذاری مدل‌ها…".to_string()),
            "error" => (pal.rose, "خطای مدل هوش مصنوعی".to_string()),
            _ => (pal.muted, "در انتظار بارگذاری مدل‌ها".to_string()),
        }
    };
    el()
        .key("rail-ai-status")
        .size(CTRL_SM, CTRL_SM)
        .center()
        .help(label)
        .child(el().size(sp(1.5), sp(1.5)).fill(color))
}

fn sidebar_rail(s: &State, pal: &Palette) -> El {
    let item = |page: Page, label: &'static str, icon: &'static rune::Icon| NavItem { page, label, icon };
    let settings = NavItem {
        page: Page::Settings,
        label: "تنظیمات",
        icon: &icons::SETTINGS,
    };
    col()
        .key("sidebar")
        .w(SIDEBAR_RAIL_W)
        .h_full()
        .min_h(0.0)
        .fill(pal.sidebar)
        .gap(sp(0.0))
        .child(
            row()
                .key("sidebar-head")
                .w_full()
                .h(TOPBAR_H)
                .center()
                .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
                .child(sidebar_toggle(pal, false)),
        )
        .child(
            col()
                .key("rail-scroll")
                .w_full()
                .grow(1.0)
                .min_h(0.0)
                .shrink()
                .scroll(ScrollSpec { stick_bottom: false })
                .center_y()
                .gap(sp(1.0))
                .py(sp(1.5))
                .child(rail_nav_entry(
                    &item(Page::Home, "خانه", &icons::HOME),
                    s.page == Page::Home,
                    pal,
                ))
                .child(rail_nav_entry(
                    &item(Page::Latest, "تازه‌ترین‌ها", &icons::CLOCK),
                    s.page == Page::Latest,
                    pal,
                ))
                .child(rail_nav_entry(
                    &item(Page::ForYou, "پیشنهاد هوشمند", &icons::SPARKLE),
                    s.page == Page::ForYou,
                    pal,
                ))
                .child(el().key("rail-group-gap").w_full().h(sp(2.0)))
                .child(rail_nav_entry(
                    &item(Page::Bookmarks, "نشان‌شده‌ها", &icons::BOOKMARK),
                    s.page == Page::Bookmarks,
                    pal,
                ))
                .child(rail_nav_entry(
                    &item(Page::Batch, "جست‌وجوی دسته‌ای", &icons::LIST),
                    s.page == Page::Batch,
                    pal,
                )),
        )
        .child(
            col()
                .key("rail-footer")
                .w_full()
                .center_y()
                .gap(sp(2.0))
                .py(sp(2.0))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(rail_ai_status(s, pal))
                .child(rail_nav_entry(&settings, s.page == Page::Settings, pal)),
        )
}

fn nav_group(label: &str, items: &[NavItem], s: &State, pal: &Palette, first: bool) -> El {
    let mut group = col().w_full().gap(0.0);
    group = group.child(
        el()
            .w_full()
            .px(sp(3.0))
            .pt(if first { sp(1.25) } else { sp(4.0) })
            .pb(sp(1.25))
            .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
            .child(
                text(label.to_string())
                    .font(medium(8.5))
                    .color(pal.muted)
                    .dir(Direction::Rtl),
            ),
    );
    for item in items {
        group = group.child(nav_entry(item, s.page == item.page, pal));
    }
    group
}

fn status_footer(s: &State, pal: &Palette) -> El {
    let model = s.core.model_status();
    let ai = s.core.ai_status();
    let mut block = col().w_full().gap(sp(1.0));
    if model.state != "ready" {
        let percent = model.percent();
        let (label, color) = match model.state.as_str() {
            "downloading" => ("دریافت مدل‌های هوش مصنوعی", pal.gold),
            "checking" => ("بررسی مدل‌ها…", pal.gold),
            "error" => ("دانلود مدل ناموفق بود", pal.rose),
            _ => ("آماده‌سازی مدل‌ها", pal.muted),
        };
        block = block.child(
            row()
                .key("sidebar-model-state")
                .w_full()
                .justify_between()
                .center_y()
                .child(
                    text(label.to_string())
                        .font(medium(10.0))
                        .color(color)
                        .grow(1.0)
                        .wrap(),
                )
                .child(
                    text(format!("{}٪", format_number(percent.round() as u64)))
                        .font(mono(9.5))
                        .color(pal.muted),
                ),
        );
        block = block.child(
            progress_bar(
                percent / 100.0,
                if model.state == "error" { pal.rose } else { pal.brand },
                pal,
                PROGRESS_H,
            )
            .key("sidebar-model-bar"),
        );
        let mut detail = format!(
            "{} / {}",
            format_bytes(model.downloaded_bytes),
            format_bytes(model.total_bytes)
        );
        if model.state == "downloading" && model.speed_bps > 1024 {
            detail.push_str(&format!(" · {}/s", format_bytes(model.speed_bps)));
        }
        block = block.child(
            text(detail)
                .key("sidebar-model-detail")
                .font(mono(9.0))
                .color(pal.muted)
                .dir(Direction::Ltr),
        );
        if let Some(error) = &model.error {
            block = block.child(
                text(error.clone())
                    .key("sidebar-model-error")
                    .font(body(9.0))
                    .color(pal.rose)
                    .wrap()
                    .max_lines(2)
                    .w_full()
                    .dir(Direction::Auto),
            );
        }
        if model.state == "error" || model.state == "idle" {
            block = block.child(
                el()
                    .key("sidebar-model-retry-wrap")
                    .self_start()
                    .child(
                        el()
                            .key("sidebar-model-retry")
                            .role("button")
                            .label("تلاش دوباره برای دانلود مدل")
                            .focusable(true)
                            .h(CTRL_SM)
                            .px(sp(2.0))
                            .center()
                            .fill(Color::TRANSPARENT)
                            .border(1.0, pal.control)
                            .hover_fill(pal.surface2.mix(pal.bg, 0.35))
                            .hover_border(pal.text)
                            .press_fill(pal.surface2)
                            .press_scale(0.97)
                            .focus_ring(2.0, 2.0, pal.brand)
                            .on_press(|st: &mut State| {
                                st.core.retry_models();
                                st.notify("تلاش دوباره برای دانلود مدل‌ها شروع شد");
                            })
                            .child(text("تلاش دوباره").font(medium(10.0)).color(pal.text)),
                    ),
            );
        }
    } else {
        let (label, color) = match ai.state.as_str() {
            "ready" => ("هوش مصنوعی محلی آماده", pal.emerald),
            "loading" => ("بارگذاری مدل‌ها…", pal.gold),
            "error" => ("خطای مدل هوش مصنوعی", pal.rose),
            _ => ("در انتظار بارگذاری مدل‌ها", pal.muted),
        };
        block = block.child(
            row()
                .key("sidebar-ai-state")
                .w_full()
                .gap(sp(1.5))
                .center_y()
                .child(el().size(sp(1.5), sp(1.5)).fill(color))
                .child(
                    text(label.to_string())
                        .font(medium(10.0))
                        .color(pal.text.mix(pal.muted, 0.25))
                        .grow(1.0)
                        .wrap(),
                ),
        );
    }
    block
}

fn update_footer(s: &State, pal: &Palette) -> El {
    let update = s.core.update_status();
    if update.state == "latest" || update.state == "idle" || update.state == "checking" {
        return col();
    }
    let mut block = col().w_full().gap(sp(1.25));
    match update.state.as_str() {
        "available" => {
            let info = update.info.clone();
            let version = info.as_ref().map(|i| i.version.clone()).unwrap_or_default();
            block = block
                .child(
                    text(format!("به‌روزرسانی {version} موجود است"))
                        .key("sidebar-update-label")
                        .font(medium(9.5))
                        .color(pal.emerald)
                        .wrap(),
                )
                .child(
                    el().key("sidebar-update-action").self_start().child(
                        el()
                            .key("sidebar-update-install")
                            .role("button")
                            .label("دریافت و نصب به‌روزرسانی")
                            .focusable(true)
                            .h(CTRL_SM)
                            .px(sp(2.0))
                            .center()
                            .fill(pal.brand)
                            .border(1.0, pal.brand)
                            .hover_fill(pal.brand.mix(Color::WHITE, 0.10))
                            .press_fill(pal.brand.mix(Color::BLACK, 0.14))
                            .press_scale(0.97)
                            .focus_ring(2.0, 2.0, pal.text)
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
                                .font(medium(10.0))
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
                        .key("sidebar-update-label")
                        .font(medium(9.5))
                        .color(pal.gold),
                )
                .child(progress_bar(fraction, pal.brand, pal, PROGRESS_H).key("sidebar-update-bar"));
        }
        "installing" => {
            block = block.child(
                text("در حال نصب به‌روزرسانی…")
                    .key("sidebar-update-label")
                    .font(medium(9.5))
                    .color(pal.emerald)
                    .wrap(),
            );
        }
        "error" => {
            block = block
                .child(
                    text("به‌روزرسانی ناموفق بود")
                        .key("sidebar-update-label")
                        .font(medium(9.5))
                        .color(pal.rose),
                )
                .child(
                    text(update.error.clone().unwrap_or_default())
                        .key("sidebar-update-error")
                        .font(body(9.0))
                        .color(pal.muted)
                        .wrap()
                        .max_lines(2)
                        .dir(Direction::Auto),
                );
        }
        _ => return col(),
    }
    block
}

pub fn sidebar(s: &State, pal: &Palette) -> El {
    if !s.sidebar_open {
        return sidebar_rail(s, pal);
    }
    let groups = [
        (
            "مرور",
            vec![
                NavItem { page: Page::Home, label: "خانه", icon: &icons::HOME },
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
    ];

    let mut nav = col().w_full().gap(0.0);
    for (index, (label, items)) in groups.iter().enumerate() {
        nav = nav.child(nav_group(label, items, s, pal, index == 0));
    }

    let settings_active = s.page == Page::Settings;
    let settings_item = nav_entry(
        &NavItem {
            page: Page::Settings,
            label: "تنظیمات",
            icon: &icons::SETTINGS,
        },
        settings_active,
        pal,
    );

    let mut footer = col().key("sidebar-footer").w_full().gap(0.0);
    let update_state = s.core.update_status().state;
    if update_state != "latest" && update_state != "idle" && update_state != "checking" {
        footer = footer.child(
            el()
                .key("sidebar-update-panel")
                .w_full()
                .padding(sp(2.25))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(update_footer(s, pal)),
        );
    }
    footer = footer
        .child(
            el()
                .key("sidebar-status-panel")
                .w_full()
                .padding(sp(2.25))
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(status_footer(s, pal)),
        )
        .child(
            el()
                .key("sidebar-settings")
                .w_full()
                .border_sides([1.0, 0.0, 0.0, 0.0], pal.border)
                .child(settings_item),
        );

    col()
        .key("sidebar")
        .w(SIDEBAR_W)
        .h_full()
        .min_h(0.0)
        .fill(pal.sidebar)
        .gap(0.0)
        .child(
            row()
                .key("sidebar-head")
                .w_full()
                .h(TOPBAR_H)
                .px(sp(3.0))
                .center_y()
                .justify_end()
                .border_sides([0.0, 0.0, 1.0, 0.0], pal.border)
                .child(sidebar_toggle(pal, true)),
        )
        .child(
            col()
                .key("nav-scroll")
                .w_full()
                .grow(1.0)
                .min_h(0.0)
                .shrink()
                .scroll(ScrollSpec { stick_bottom: false })
                .child(nav),
        )
        .child(footer)
}

pub fn brand_mark(pal: &Palette) -> El {
    row()
        .gap(sp(2.0))
        .center_y()
        .child(
            el()
                .key("brand-logo")
                .size(sp(6.0), sp(6.0))
                .fill(pal.brand)
                .center()
                .child(icon(&icons::BOOK_OPEN, ICON_SM).color(pal.on_brand)),
        )
        .child(
            text("کتابخانهٔ فارسی")
                .font(display(14.0))
                .color(pal.text),
        )
        .child(
            text("Library Genesis")
                .font(mono(8.5))
                .color(pal.muted)
                .dir(Direction::Ltr),
        )
}
