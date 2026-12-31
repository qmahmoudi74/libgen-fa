#[cfg(not(all(target_os = "macos", target_arch = "x86_64")))]
include!("ai_native.rs");

#[cfg(all(target_os = "macos", target_arch = "x86_64"))]
include!("ai_stub.rs");
