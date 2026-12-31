use std::time::Duration;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager, WebviewUrl, WebviewWindowBuilder,
};

#[tauri::command]
fn ping(from: String) -> String {
    println!("PING {from}");
    format!("native call allowed for {from}")
}

// The remote page tries the same command. The result lands in the URL hash.
const PROBE: &str = r#"addEventListener("load",()=>{const t=window.__TAURI_INTERNALS__;
if(!t){location.hash="no-ipc";return}
t.invoke("ping",{from:"main"}).then(()=>location.hash="ALLOWED",()=>location.hash="denied")})"#;

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ping])
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External("https://example.com".parse()?))
                .title("Keepmarble trial main")
                .inner_size(700.0, 500.0)
                .initialization_script(PROBE)
                .build()?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&quit])?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .on_menu_event(|app, e| if e.id.as_ref() == "quit" { app.exit(0) })
                .build(app)?;
            let handle = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(Duration::from_secs(3));
                let main = handle.get_webview_window("main").and_then(|w| w.url().ok()).map(|u| u.to_string());
                let widget = handle.get_webview_window("widget").and_then(|w| w.is_visible().ok());
                println!("STATE main={main:?} widget_visible={widget:?}");
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("tauri failed");
}
