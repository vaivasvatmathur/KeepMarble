#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Two windows. "widget" is made of files inside the app and may call the commands below.
//! "main" shows the website and may call nothing: see build.rs and capabilities/widget.json.
mod api;
mod store;

use api::Problem;
use keepmarble_logic::{text_of, Answer, Copy, Draft, Options, Saved};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    path::PathBuf,
    sync::{atomic::{AtomicBool, Ordering}, mpsc::{channel, Receiver, Sender}, Mutex, MutexGuard},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, LogicalSize, Manager, RunEvent, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt as _, Shortcut, ShortcutState};
use tauri_plugin_notification::NotificationExt as _;
use tauri_plugin_opener::OpenerExt as _;

const SYNC_EVERY: Duration = Duration::from_secs(60);
/// The longest sleep between looks at the clock. A timer set before the computer sleeps would fire late.
const LOOK_EVERY: Duration = Duration::from_secs(20);

struct Desk {
    saved: Mutex<Saved>,
    file: PathBuf,
    poke: Mutex<Sender<()>>,
    /// "" | "waiting" | "connected"
    link: Mutex<&'static str>,
    problem: Mutex<Option<String>>,
    quitting: AtomicBool,
}
#[derive(Serialize)]
struct View { link: &'static str, problem: Option<String>, saved: Saved, autostart: bool, site: &'static str, now: i64 }

fn now() -> i64 { SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0) }
fn hold<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> { lock.lock().unwrap_or_else(|e| e.into_inner()) }
fn hex(bytes: &[u8]) -> String { bytes.iter().map(|b| format!("{b:02x}")).collect() }

impl Desk {
    /// Changes what is saved, writes it, and only then reports success.
    fn change<T>(&self, work: impl FnOnce(&mut Saved) -> T) -> Result<T, String> {
        let mut saved = hold(&self.saved);
        let result = work(&mut saved);
        store::save(&self.file, &saved).map(|()| result).map_err(|e| format!("This could not be saved on your computer: {e}"))
    }
    fn wake(&self) { let _ = hold(&self.poke).send(()); }
}

#[tauri::command]
fn look(app: AppHandle, desk: State<Desk>) -> View {
    View {
        link: *hold(&desk.link), problem: hold(&desk.problem).clone(), saved: hold(&desk.saved).clone(),
        autostart: app.autolaunch().is_enabled().unwrap_or(false), site: api::SITE, now: now(),
    }
}
/// Makes a key here and sends only its hash. The person then confirms this computer on the website.
#[tauri::command(async)]
fn connect(desk: State<Desk>, code: String) -> Result<(), String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    let token = hex(&bytes);
    let name = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")).unwrap_or_default();
    match api::claim(&code, &hex(&Sha256::digest(token.as_bytes())), &name) {
        Ok(true) => {}
        Ok(false) => return Err("That code did not work. It may have ended. Make a new one on the website.".into()),
        Err(Problem::Refused(words)) => return Err(words),
        Err(_) => return Err("Keepmarble could not be reached. Check your connection.".into()),
    }
    store::set_key("waiting", &token).map_err(|e| format!("Your system's keychain did not accept the key: {e}"))?;
    *hold(&desk.link) = "waiting";
    desk.wake();
    Ok(())
}
#[tauri::command]
fn disconnect(desk: State<Desk>) -> Result<(), String> {
    store::drop_key("waiting");
    store::drop_key("key");
    *hold(&desk.link) = "";
    desk.change(Saved::forget)
}
#[tauri::command]
fn keep(desk: State<Desk>, note_id: String, edit_id: String, content: serde_json::Value) -> Result<(), String> {
    if *hold(&desk.link) != "connected" { return Err("Connect this computer first.".into()); }
    desk.change(|s| s.add_draft(Draft { note_id, edit_id, at: text_of(now()), content }))?.map_err(String::from)?;
    desk.wake();
    Ok(())
}
#[tauri::command]
fn answer(desk: State<Desk>, reminder: String, occurrence: String, minutes: Option<i64>) -> Result<(), String> {
    let until = minutes.map(|m| text_of(now() + m.clamp(1, 7 * 24 * 60) * 60));
    desk.change(|s| s.answer(Answer { reminder, occurrence, until }))?;
    desk.wake();
    Ok(())
}
#[tauri::command]
fn set_options(app: AppHandle, desk: State<Desk>, options: Options) -> Result<(), String> {
    let before = hold(&desk.saved).options.clone();
    if (&before.capture_keys, &before.show_keys) != (&options.capture_keys, &options.show_keys) {
        if let Err(words) = shortcuts(&app, &options) {
            let _ = shortcuts(&app, &before);
            return Err(words);
        }
    }
    let topic = before.topic != options.topic;
    desk.change(|s| s.options = options.clone())?;
    if let Some(w) = app.get_webview_window("widget") { let _ = w.set_size(size_of(&options)); }
    if topic { desk.wake(); }
    Ok(())
}
#[tauri::command]
fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let start = app.autolaunch();
    if on { start.enable() } else { start.disable() }.map_err(|e| format!("Your system did not allow this: {e}"))
}
#[tauri::command(async)]
fn open_web(app: AppHandle, note: Option<String>) -> Result<(), String> {
    // Only letters, digits and dashes, so a note can never lead to another page.
    let note = note.filter(|n| n.len() <= 40 && n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'));
    let path = note.map_or("/app".into(), |n| format!("/app/note?id={n}"));
    open_main(&app, &path).map_err(|e| e.to_string())
}
#[tauri::command]
fn sync_now(desk: State<Desk>) { desk.wake(); }

/// Both windows share one browser, so both need the same options. The first ones are the library's own.
const BROWSER: &str = if cfg!(feature = "journey") {
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --remote-debugging-port=9222"
} else {
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection"
};
fn size_of(o: &Options) -> LogicalSize<f64> {
    match o.size.as_str() { "small" => LogicalSize::new(280.0, 280.0), "large" => LogicalSize::new(400.0, 560.0), _ => LogicalSize::new(330.0, 400.0) }
}
fn open_main(app: &AppHandle, path: &str) -> tauri::Result<()> {
    let url: tauri::Url = format!("{}{path}", api::SITE).parse().expect("the site's address is set when the app is built");
    if let Some(w) = app.get_webview_window("main") {
        w.navigate(url)?;
        w.unminimize()?;
        w.show()?;
        return w.set_focus();
    }
    let handle = app.clone();
    let ours: Vec<_> = [api::SITE, api::API].iter().filter_map(|u| u.parse::<tauri::Url>().ok()).map(|u| u.origin()).collect();
    WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url)).additional_browser_args(BROWSER).title("Keepmarble").inner_size(1180.0, 800.0).min_inner_size(360.0, 480.0)
        .on_navigation(move |to| {
            // Other sites open in the person's own browser, where they can see the address.
            let here = ours.contains(&to.origin());
            if !here && matches!(to.scheme(), "http" | "https" | "mailto") { let _ = handle.opener().open_url(to.as_str(), None::<&str>); }
            here
        })
        .build()?.set_focus()
}
fn show_widget(app: &AppHandle) -> Option<WebviewWindow> {
    let w = app.get_webview_window("widget")?;
    let _ = w.show();
    // "Show desktop" can leave it behind everything. Up, then back to its place at the bottom.
    let _ = w.set_focus();
    Some(w)
}
fn shortcuts(app: &AppHandle, o: &Options) -> Result<(), String> {
    let keys = app.global_shortcut();
    keys.unregister_all().map_err(|e| e.to_string())?;
    for (text, capture) in [(&o.capture_keys, true), (&o.show_keys, false)] {
        if text.is_empty() { continue; }
        let key: Shortcut = text.parse().map_err(|_| format!("{text} is not a shortcut. Try something like Ctrl+Alt+K."))?;
        keys.on_shortcut(key, move |app, _, event| {
            if event.state() != ShortcutState::Pressed { return; }
            if let (Some(w), true) = (show_widget(app), capture) { let _ = w.emit_to("widget", "capture", ()); }
        }).map_err(|_| format!("Another program already uses {text}."))?;
    }
    Ok(())
}

fn ring(app: &AppHandle, desk: &Desk) {
    // Saved before it shows. If saving fails it may ring again after a restart, which is better than never.
    let alerts = {
        let mut saved = hold(&desk.saved);
        let alerts = saved.ring(now());
        if !alerts.is_empty() { if let Err(e) = store::save(&desk.file, &saved) { eprintln!("{e}"); } }
        alerts
    };
    for a in &alerts {
        let body = if a.missed { "Reminder, missed while your computer was off" } else { "Reminder" };
        if let Err(e) = app.notification().builder().title(&a.title).body(body).show() { eprintln!("A notification did not show: {e}"); }
    }
    if !alerts.is_empty() { let _ = app.emit_to("widget", "changed", ()); }
}
fn forget(desk: &Desk) {
    for name in ["key", "waiting"] { store::drop_key(name); }
    *hold(&desk.link) = "";
    if let Err(e) = desk.change(Saved::forget) { eprintln!("{e}"); }
}
fn sync(desk: &Desk) -> Result<(), Problem> {
    let waiting = *hold(&desk.link) == "waiting";
    let Some(token) = store::key(if waiting { "waiting" } else { "key" }) else { return Ok(()) };
    let mut refused = None;
    let (drafts, answers) = { let s = hold(&desk.saved); (s.waiting.clone(), s.answers.clone()) };
    for d in &drafts {
        match api::capture(&token, d) {
            Ok(_) => { let _ = desk.change(|s| s.waiting.retain(|w| w.edit_id != d.edit_id)); }
            // The note stays here. It is sent again once there is room.
            Err(Problem::Refused(words)) => refused = Some(words),
            Err(other) => return Err(other),
        }
    }
    for a in &answers {
        match api::answer(&token, a) {
            Ok(_) | Err(Problem::Refused(_)) => { let _ = desk.change(|s| if let Some(i) = s.answers.iter().position(|x| x == a) { s.answers.remove(i); }); }
            Err(other) => return Err(other),
        }
    }
    let topic = hold(&desk.saved).options.topic.clone();
    let copy: Copy = serde_json::from_value(api::sync(&token, topic.as_deref())?).map_err(|e| { eprintln!("The copy had an unknown shape: {e}"); Problem::Later })?;
    if waiting {
        if store::set_key("key", &token).is_err() { return Err(Problem::Later); }
        store::drop_key("waiting");
        *hold(&desk.link) = "connected";
    }
    if let Err(e) = desk.change(|s| s.take(copy, now())) { refused = Some(e); }
    match refused { Some(words) => Err(Problem::Refused(words)), None => Ok(()) }
}
fn work(app: AppHandle, poked: Receiver<()>) {
    let desk = app.state::<Desk>();
    let mut waiting_since = Instant::now();
    let mut next_sync = Instant::now();
    loop {
        ring(&app, &desk);
        if Instant::now() >= next_sync {
            let waiting = *hold(&desk.link) == "waiting";
            let problem = match sync(&desk) {
                Ok(()) => None,
                // Before the person confirms, the key opens nothing. That is expected for five minutes.
                Err(Problem::Disconnected) if waiting && waiting_since.elapsed() < Duration::from_secs(330) => None,
                Err(Problem::Disconnected) => { forget(&desk); Some("This computer was disconnected.".into()) }
                Err(Problem::Refused(words)) => Some(words),
                Err(Problem::Later) => Some("offline".into()),
            };
            *hold(&desk.problem) = problem;
            next_sync = Instant::now() + if waiting { Duration::from_secs(3) } else { SYNC_EVERY };
            let _ = app.emit_to("widget", "changed", ());
            ring(&app, &desk);
        }
        let until = hold(&desk.saved).next_ring(now()).map_or(LOOK_EVERY, |at| Duration::from_secs((at - now()).max(1) as u64));
        let rest = until.min(LOOK_EVERY).min(next_sync.saturating_duration_since(Instant::now())).max(Duration::from_millis(200));
        if poked.recv_timeout(rest).is_ok() {
            while poked.try_recv().is_ok() {}
            if *hold(&desk.link) == "waiting" { waiting_since = Instant::now(); }
            next_sync = Instant::now();
        }
    }
}

fn main() {
    let built = tauri::Builder::default()
        // First, so a second start only brings back the first.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| { show_widget(app); }))
        .plugin(tauri_plugin_window_state::Builder::new().with_state_flags(tauri_plugin_window_state::StateFlags::POSITION).build())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        // Alt+F4 puts the widget away. The tray and the shortcut bring it back.
        .on_window_event(|window, event| {
            if let ("widget", tauri::WindowEvent::CloseRequested { api, .. }) = (window.label(), event) { api.prevent_close(); let _ = window.hide(); }
        })
        .invoke_handler(tauri::generate_handler![look, connect, disconnect, keep, answer, set_options, set_autostart, open_web, sync_now])
        .setup(|app| {
            let file = app.path().app_local_data_dir()?.join("copy.json");
            let saved = store::load(&file);
            let options = saved.options.clone();
            let link = if store::key("key").is_some() { "connected" } else if store::key("waiting").is_some() { "waiting" } else { "" };
            let (send, receive) = channel();
            app.manage(Desk { saved: Mutex::new(saved), file, poke: Mutex::new(send), link: Mutex::new(link), problem: Mutex::new(None), quitting: AtomicBool::new(false) });

            let size = size_of(&options);
            // Linux has no "always at the bottom", so there it is a normal small window.
            let linux = cfg!(target_os = "linux");
            let widget = WebviewWindowBuilder::new(app, "widget", WebviewUrl::App("index.html".into())).additional_browser_args(BROWSER).title("Keepmarble widget")
                .inner_size(size.width, size.height).resizable(false).maximizable(false).focused(false).decorations(linux).skip_taskbar(!linux).always_on_bottom(!linux);
            #[cfg(not(target_os = "macos"))]
            let widget = widget.transparent(true).shadow(false);
            widget.build()?;

            let items = [("show", "Show the widget"), ("open", "Open Keepmarble"), ("quit", "Quit: stops reminders on this computer")]
                .map(|(id, text)| MenuItem::with_id(app, id, text, true, None::<&str>));
            let [show, open, quit] = items;
            let menu = Menu::with_items(app, &[&show?, &open?, &quit?])?;
            TrayIconBuilder::new().icon(app.default_window_icon().expect("the app has an icon").clone()).tooltip("Keepmarble").menu(&menu).show_menu_on_left_click(false)
                .on_menu_event(|app, e| match e.id.as_ref() {
                    "show" => { show_widget(app); }
                    "open" => if let Err(e) = open_main(app, "/app") { eprintln!("{e}"); },
                    _ => { app.state::<Desk>().quitting.store(true, Ordering::Relaxed); app.exit(0) }
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e { show_widget(tray.app_handle()); }
                })
                .build(app)?;
            if let Err(words) = shortcuts(app.handle(), &options) { *hold(&app.state::<Desk>().problem) = Some(words); }
            let handle = app.handle().clone();
            std::thread::Builder::new().name("reminders".into()).spawn(move || work(handle, receive))?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Keepmarble could not start");
    built.run(|app, event| {
        if let RunEvent::ExitRequested { api, .. } = event {
            // Closing windows never stops the reminders. Only Quit in the tray does.
            if !app.state::<Desk>().quitting.load(Ordering::Relaxed) { api.prevent_exit(); }
        }
    });
}
