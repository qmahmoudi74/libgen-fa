use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, RunEvent};
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;

struct ServerState(Mutex<Option<CommandChild>>);

fn pick_port() -> u16 {
    TcpListener::bind(("127.0.0.1", 0))
        .and_then(|listener| listener.local_addr())
        .map(|addr| addr.port())
        .unwrap_or(3123)
}

fn wait_for_port(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    while Instant::now() < deadline {
        if TcpStream::connect_timeout(&addr, Duration::from_millis(400)).is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(250));
    }
    false
}

fn show_error(app: &AppHandle, message: &str) {
    eprintln!("{message}");
    if let Some(window) = app.get_webview_window("main") {
        let safe = message.replace('\\', "\\\\").replace('\'', "\\'");
        let _ = window.eval(&format!(
            "window.__LIBGEN_ERROR__ && window.__LIBGEN_ERROR__('{safe}')"
        ));
    }
}

fn start_local_server(app: &AppHandle) -> Result<u16, String> {
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|error| format!("resource_dir: {error}"))?;
    let app_dir = resource_dir.join("app");
    if !app_dir.join("server.js").exists() {
        return Err(format!("server.js در {} پیدا نشد", app_dir.display()));
    }
    let port = pick_port();
    let command = app
        .shell()
        .sidecar("node")
        .map_err(|error| format!("node sidecar: {error}"))?
        .args(["server.js"])
        .current_dir(app_dir)
        .env("PORT", port.to_string())
        .env("HOSTNAME", "127.0.0.1")
        .env("NODE_ENV", "production");

    let (mut rx, child) = command
        .spawn()
        .map_err(|error| format!("spawn node sidecar: {error}"))?;

    tauri::async_runtime::spawn(async move {
        while let Some(event) = rx.recv().await {
            if let tauri_plugin_shell::process::CommandEvent::Error(error) = event {
                eprintln!("[server] {error}");
            }
        }
    });

    if !wait_for_port(port, Duration::from_secs(45)) {
        let state = app.state::<ServerState>();
        let mut guard = state.0.lock().unwrap();
        if let Some(child) = guard.take() {
            let _ = child.kill();
        }
        return Err("سرور محلی در زمان مقرر بالا نیامد".into());
    }
    let state = app.state::<ServerState>();
    state.0.lock().unwrap().replace(child);
    Ok(port)
}

async fn check_for_updates(app: AppHandle) {
    use tauri_plugin_updater::UpdaterExt;

    let updater = match app.updater() {
        Ok(updater) => updater,
        Err(error) => {
            eprintln!("[updater] init failed: {error}");
            return;
        }
    };
    match updater.check().await {
        Ok(Some(update)) => {
            eprintln!("[updater] downloading version {}", update.version);
            let result = update
                .download_and_install(
                    |_chunk_len, _content_len| {},
                    || {
                        eprintln!("[updater] download finished");
                    },
                )
                .await;
            match result {
                Ok(()) => {
                    eprintln!("[updater] installed; restarting");
                    app.restart();
                }
                Err(error) => eprintln!("[updater] install failed: {error}"),
            }
        }
        Ok(None) => {}
        Err(error) => eprintln!("[updater] check failed: {error}"),
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(ServerState(Mutex::new(None)))
        .setup(|app| {
            let handle = app.handle().clone();
            match start_local_server(&handle) {
                Ok(port) => {
                    let url = format!("http://127.0.0.1:{port}/");
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.eval(&format!(
                            "window.location.replace('{}')",
                            url.replace('\'', "\\'")
                        ));
                    }
                }
                Err(error) => show_error(&handle, &error),
            }
            let update_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                check_for_updates(update_handle).await;
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building libgen-fa")
        .run(|app_handle, event| {
            if let RunEvent::ExitRequested { .. } = event {
                let state = app_handle.state::<ServerState>();
                let mut guard = state.0.lock().unwrap();
                if let Some(child) = guard.take() {
                    let _ = child.kill();
                }
            }
        });
}
