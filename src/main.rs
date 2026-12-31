#![forbid(unsafe_code)]
#![allow(dead_code)]
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
fn windows_install_hook() {
    use rune_update::win_install::{cli::run_if_asked_with_product, ProductSpec};
    run_if_asked_with_product(
        || {
            Some(
                ProductSpec::new(
                    "کتابخانهٔ فارسی",
                    "com.qmahmoudi.libgenfa",
                    "libgen-fa.exe",
                    env!("CARGO_PKG_VERSION"),
                )
                .with_folder("libgen-fa")
                .with_scheme("libgen-fa")
                .with_publisher("qmahmoudi74")
                .with_homepage("https://github.com/qmahmoudi74/libgen-fa")
                .with_app_artifact("libgen-fa", "libgen-fa"),
            )
        },
        || Some(libgen_fa::core::storage::app_data_dir()),
    );
}

fn main() {
    #[cfg(windows)]
    windows_install_hook();
    libgen_fa::app::run();
}
