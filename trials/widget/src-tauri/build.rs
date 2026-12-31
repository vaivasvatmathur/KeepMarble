fn main() {
    // Without this list, every window may call every command, remote pages included.
    let manifest = tauri_build::AppManifest::new().commands(&["ping"]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest)).unwrap();
}
