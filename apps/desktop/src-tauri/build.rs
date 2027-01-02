fn main() {
    for name in ["KEEPMARBLE_SITE", "KEEPMARBLE_API", "KEEPMARBLE_API_KEY"] { println!("cargo:rerun-if-env-changed={name}"); }
    // Listed here, a command is refused to every window until a capability grants it. Without the list, every window could call it.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
        "look", "connect", "disconnect", "keep", "answer", "set_options", "set_autostart", "open_web", "sync_now",
    ]))).expect("the app could not be prepared");
}
