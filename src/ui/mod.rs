pub mod components;
pub mod icons;
pub mod pages;
pub mod sidebar;
pub mod theme;

use rune::{Cx, Direction, El, ScrollSpec, col, row};

use crate::app::State;
use theme::palette;

pub fn view(s: &State, _cx: &mut Cx<State>) -> El {
    let pal = palette(s.dark);
    let side = sidebar::sidebar(s, &pal);
    let page = pages::view_for_page(s, &pal);
    let main = col()
        .key("main")
        .grow(1.0)
        .min_h(0.0)
        .h_full()
        .fill(pal.bg)
        .child(
            col()
                .key("page-scroll")
                .grow(1.0)
                .min_h(0.0)
                .shrink()
                .w_full()
                .scroll(ScrollSpec { stick_bottom: false })
                .child(
                    col()
                        .w_full()
                        .padding(26.0)
                        .gap(16.0)
                        .child(page),
                ),
        );
    row()
        .dir(Direction::Rtl)
        .w_full()
        .h_full()
        .fill(pal.bg)
        .child(side)
        .child(main)
}
