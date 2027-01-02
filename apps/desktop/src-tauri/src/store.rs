//! What is kept between starts: a file for the copy, the system's keychain for the key.
use keepmarble_logic::Saved;
use std::{fs, path::{Path, PathBuf}};

pub fn load(file: &Path) -> Saved {
    let Ok(text) = fs::read_to_string(file) else { return Saved::default() };
    serde_json::from_str(&text).unwrap_or_else(|error| {
        // Kept beside the new one: it may hold notes that were not sent yet.
        eprintln!("The saved copy could not be read: {error}");
        let _ = fs::rename(file, file.with_extension("broken.json"));
        Saved::default()
    })
}
/// Writes beside the file and swaps, so a power cut leaves the old one or the new one, never half.
pub fn save(file: &Path, saved: &Saved) -> Result<(), String> {
    let next: PathBuf = file.with_extension("new.json");
    if let Some(folder) = file.parent() { fs::create_dir_all(folder).map_err(|e| e.to_string())?; }
    fs::write(&next, serde_json::to_vec(saved).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    fs::rename(&next, file).map_err(|e| e.to_string())
}

/// `waiting` holds a key whose computer the person has not confirmed yet.
fn entry(name: &str) -> Result<keyring::Entry, String> { keyring::Entry::new("app.keepmarble.desktop", name).map_err(|e| e.to_string()) }
pub fn key(name: &str) -> Option<String> { entry(name).ok()?.get_password().ok() }
pub fn set_key(name: &str, key: &str) -> Result<(), String> { entry(name)?.set_password(key).map_err(|e| e.to_string()) }
pub fn drop_key(name: &str) { if let Ok(e) = entry(name) { let _ = e.delete_credential(); } }
