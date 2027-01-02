#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod customize;
mod discord;
mod lyrics;
#[cfg(target_os = "windows")]
mod taskbar;
mod updates;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::Sender;
use std::sync::Mutex;
use std::time::Duration;

use serde::Deserialize;
use souvlaki::{
    MediaControlEvent, MediaControls, MediaMetadata, MediaPlayback, MediaPosition, PlatformConfig,
    SeekDirection,
};
use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, Wry};
use tauri_plugin_opener::OpenerExt;

const YTM_URL: &str = "https://music.youtube.com/";
const BRIDGE_JS: &str = include_str!("bridge.js");

/// WKWebView's default user agent leaves out the "Version/… Safari/…" part, and YouTube Music
/// answers that with "not optimised for your browser" (#18). It is the same engine as Safari,
/// so say so. 17.6 is the last Safari for macOS 12; the OS version is frozen in real Safari too.
#[cfg(target_os = "macos")]
const SAFARI_USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) \
    AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15";

/// WebView2 flags. Nearly all of the app's memory is WebView2 (browser, GPU, renderer and
/// utility processes), so this is where the savings are. The first group is wry's defaults,
/// which we must repeat because passing any args replaces them. `OPTIMUSIC_BROWSER_ARGS`
/// overrides the whole string, for experimenting with bench.ps1.
#[cfg(target_os = "windows")]
const BROWSER_ARGS: &str = concat!(
    // Edge/Chromium extras a music player never uses. SmartScreen and the browser's security
    // component updates are deliberately left on (wry's default turns SmartScreen off).
    "--disable-features=msWebOOUI,msPdfOOUI,",
    "Translate,msEdgeTranslate,OptimizationHints,MediaRouter,DialMediaRouteProvider,",
    "AutofillServerCommunication,InterestFeedContentSuggestions,",
    "SpareRendererForSitePerProcess,BackForwardCache,",
    // run the audio service inside the browser process...
    "AudioServiceOutOfProcess",
    // ...and the network service too (two fewer processes)
    " --enable-features=NetworkServiceInProcess2",
    // smaller caches, tile memory and V8 heaps (Chromium's "low-end device" preset)
    " --enable-low-end-device-mode",
    // one renderer per site instead of one per frame/origin (Google iframes)
    " --process-per-site",
    // fold the GPU process into the browser process
    " --in-process-gpu",
    " --disable-sync --no-pings",
);

struct AppState {
    media: Mutex<Option<MediaControls>>,
    now_playing: Mutex<Option<MenuItem<Wry>>>,
    play_pause: Mutex<Option<MenuItem<Wry>>>,
    quitting: AtomicBool,
    backgrounded: AtomicBool,
    discord: Mutex<Option<Sender<discord::Msg>>>,
}

#[derive(Deserialize, Clone)]
struct TrackInfo {
    title: String,
    artist: String,
    album: Option<String>,
    art: Option<String>,
    #[serde(rename = "videoId")]
    video_id: Option<String>,
    duration: f64,
    position: f64,
    playing: bool,
    #[serde(default)]
    video_playing: Option<bool>,
}

/// "Show on Discord" is on unless this marker file exists in the app's config folder.
fn discord_off_marker(app: &AppHandle) -> Option<std::path::PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("discord-off"))
}

/// Run a player action inside the page (see bridge.js).
fn control(app: &AppHandle, action: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.eval(format!(
            "window.__optimusic && window.__optimusic.control({:?})",
            action
        ));
    }
}

/// Hidden to tray or minimized: tell WebView2 nothing is on screen (it stops painting and
/// drops GPU tiles, like a background tab) and ask it to trim memory. Audio keeps playing.
fn set_backgrounded(w: &WebviewWindow, background: bool) {
    if w.state::<AppState>().backgrounded.swap(background, Ordering::SeqCst) == background {
        return;
    }
    #[cfg(target_os = "windows")]
    let _ = w.with_webview(move |wv| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        use windows_core::Interface;
        let controller = wv.controller();
        let _ = controller.SetIsVisible(!background);
        if let Ok(core) = controller.CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()) {
            let _ = core.SetMemoryUsageTargetLevel(if background {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            });
        }
    });
}

fn hide_window(w: &WebviewWindow) {
    set_backgrounded(w, true);
    let _ = w.hide();
}

fn toggle_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        if w.is_visible().unwrap_or(false) {
            hide_window(&w);
        } else {
            show_window(app);
        }
    }
}

fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        set_backgrounded(&w, false);
    }
}

/// The WebView2 flags for every window (they share one profile, so they must match).
#[cfg(target_os = "windows")]
fn browser_args() -> String {
    std::env::var("OPTIMUSIC_BROWSER_ARGS").unwrap_or_else(|_| BROWSER_ARGS.to_string())
}

fn open_settings_window(app: &AppHandle) {
    #[cfg(target_os = "windows")]
    customize::open_window(app, Some(&browser_args()));
    #[cfg(not(target_os = "windows"))]
    customize::open_window(app, None);
}

/// From the settings button that bridge.js adds to YouTube Music's top bar (or Ctrl+,).
/// Async on purpose: creating a window from a synchronous command deadlocks on Windows.
#[tauri::command]
async fn open_settings(app: AppHandle) {
    open_settings_window(&app);
}

/// Called from bridge.js whenever the track or play state changes.
#[tauri::command]
fn track_update(app: AppHandle, info: TrackInfo, state: State<'_, AppState>) {
    #[cfg(target_os = "windows")]
    taskbar::update(
        &app,
        &info.title,
        &info.artist,
        info.playing,
        info.art.as_deref(),
        info.video_playing,
    );
    #[cfg(not(target_os = "windows"))]
    let _ = app;
    if let Some(mc) = state.media.lock().unwrap().as_mut() {
        let _ = mc.set_metadata(MediaMetadata {
            title: Some(&info.title),
            artist: Some(&info.artist),
            album: info.album.as_deref(),
            cover_url: info.art.as_deref(),
            duration: (info.duration > 0.0).then(|| Duration::from_secs_f64(info.duration)),
        });
        let progress = Some(MediaPosition(Duration::from_secs_f64(info.position.max(0.0))));
        let _ = mc.set_playback(if info.playing {
            MediaPlayback::Playing { progress }
        } else {
            MediaPlayback::Paused { progress }
        });
    }
    if let Some(item) = state.now_playing.lock().unwrap().as_ref() {
        let mut label = format!("{} — {}", info.title, info.artist);
        if label.chars().count() > 60 {
            label = label.chars().take(57).collect::<String>() + "…";
        }
        let _ = item.set_text(label);
    }
    if let Some(item) = state.play_pause.lock().unwrap().as_ref() {
        let _ = item.set_text(if info.playing { "Pause" } else { "Play" });
    }
    if let Some(tx) = state.discord.lock().unwrap().as_ref() {
        let _ = tx.send(discord::Msg::Track(info));
    }
}

/// Hook into MPRIS (Linux) / SMTC (Windows) / Now Playing (macOS).
fn setup_media_controls(app: &AppHandle) -> Option<MediaControls> {
    #[cfg(target_os = "windows")]
    let hwnd = {
        let w = app.get_webview_window("main")?;
        Some(w.hwnd().ok()?.0 as *mut std::ffi::c_void)
    };
    #[cfg(not(target_os = "windows"))]
    let hwnd = None;

    let mut mc = MediaControls::new(PlatformConfig {
        dbus_name: "optimusic",
        display_name: "Optimusic",
        hwnd,
    })
    .ok()?;

    let handle = app.clone();
    mc.attach(move |event| match event {
        MediaControlEvent::Play => control(&handle, "play"),
        MediaControlEvent::Pause => control(&handle, "pause"),
        MediaControlEvent::Toggle => control(&handle, "toggle"),
        MediaControlEvent::Stop => control(&handle, "pause"),
        MediaControlEvent::Next => control(&handle, "next"),
        MediaControlEvent::Previous => control(&handle, "prev"),
        MediaControlEvent::Seek(SeekDirection::Forward) => control(&handle, "seekBy:10"),
        MediaControlEvent::Seek(SeekDirection::Backward) => control(&handle, "seekBy:-10"),
        MediaControlEvent::SeekBy(dir, d) => {
            let s = d.as_secs_f64();
            let s = if matches!(dir, SeekDirection::Backward) { -s } else { s };
            control(&handle, &format!("seekBy:{s}"));
        }
        MediaControlEvent::SetPosition(MediaPosition(d)) => {
            control(&handle, &format!("seekTo:{}", d.as_secs_f64()))
        }
        MediaControlEvent::Raise => show_window(&handle),
        MediaControlEvent::Quit => {
            handle.state::<AppState>().quitting.store(true, Ordering::SeqCst);
            handle.exit(0);
        }
        _ => {}
    })
    .ok()?;
    Some(mc)
}

/// Keep YouTube / Google sign-in inside the app; send every other link to the system browser.
fn allowed_in_app(url: &url::Url) -> bool {
    if url.scheme() != "https" {
        return url.as_str() == "about:blank";
    }
    let host = url.host_str().unwrap_or("");
    host == "youtube.com"
        || host.ends_with(".youtube.com")
        || host.ends_with(".google.com")
        || host == "google.com"
        || host.strip_prefix("accounts.google.").is_some_and(google_country_suffix)
}

/// Sign-in hops through Google's country domains (accounts.google.co.in, accounts.google.de…).
/// Accepts only a country-style ending, so "accounts.google.evil.com" is not mistaken for one.
fn google_country_suffix(rest: &str) -> bool {
    let country = |s: &str| s.len() == 2 && s.bytes().all(|b| b.is_ascii_lowercase());
    match rest.split_once('.') {
        None => country(rest),
        Some((second, cc)) => matches!(second, "co" | "com") && country(cc),
    }
}

fn main() {
    let window_state = tauri_plugin_window_state::Builder::default();
    #[cfg(target_os = "windows")]
    let window_state = window_state.skip_initial_state("main");

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_window(app);
        }))
        .plugin(window_state.build())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState {
            media: Mutex::new(None),
            now_playing: Mutex::new(None),
            play_pause: Mutex::new(None),
            quitting: AtomicBool::new(false),
            backgrounded: AtomicBool::new(false),
            discord: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            track_update,
            open_settings,
            customize::customize_state,
            customize::set_theme,
            customize::set_hide_promos,
            customize::set_extension,
            customize::open_customize_folder,
            customize::reload_music_page,
            customize::set_synced_lyrics,
            lyrics::synced_lyrics,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            customize::manage(&handle);
            lyrics::manage(&handle);

            // ---- Main window: YouTube Music itself ----
            let nav_handle = handle.clone();
            let mut builder = WebviewWindowBuilder::new(
                app,
                "main",
                WebviewUrl::External(YTM_URL.parse().unwrap()),
            )
            .title("Optimusic")
            .inner_size(1200.0, 800.0)
            .min_inner_size(400.0, 300.0)
            .initialization_script(&customize::init_script(&handle, BRIDGE_JS))
            .on_page_load(|w, payload| {
                if payload.event() == tauri::webview::PageLoadEvent::Finished {
                    customize::on_page_load(&w);
                }
            })
            .on_navigation(move |url| {
                if allowed_in_app(url) {
                    true
                } else {
                    let _ = nav_handle.opener().open_url(url.as_str(), None::<&str>);
                    false
                }
            });
            #[cfg(target_os = "macos")]
            {
                builder = builder.user_agent(SAFARI_USER_AGENT);
            }
            // Optional override if Google ever rejects the default user agent.
            if let Ok(ua) = std::env::var("OPTIMUSIC_USER_AGENT") {
                builder = builder.user_agent(&ua);
            }
            // macOS 14+ suspends hidden web views after a few minutes; keep the music going.
            #[cfg(target_os = "macos")]
            {
                builder = builder
                    .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled);
            }
            #[cfg(target_os = "windows")]
            {
                // Install the taskbar hook before the first TaskbarButtonCreated message.
                builder = builder.additional_browser_args(&browser_args()).visible(false);
            }
            let main_window = builder.build()?;
            #[cfg(target_os = "windows")]
            {
                use tauri_plugin_window_state::{StateFlags, WindowExt};

                if let Err(error) = taskbar::setup(&handle) {
                    eprintln!("Could not initialize taskbar media controls: {error}");
                }
                if main_window.restore_state(StateFlags::all()).is_err() {
                    let _ = main_window.show();
                }
            }
            #[cfg(not(target_os = "windows"))]
            let _ = main_window;

            // ---- Tray ----
            let now_playing = MenuItem::with_id(app, "np", "Nothing playing", false, None::<&str>)?;
            let play_pause = MenuItem::with_id(app, "toggle", "Play", true, None::<&str>)?;
            let next = MenuItem::with_id(app, "next", "Next", true, None::<&str>)?;
            let prev = MenuItem::with_id(app, "prev", "Previous", true, None::<&str>)?;
            let show = MenuItem::with_id(app, "show", "Show / Hide", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let discord_on = !discord_off_marker(&handle).is_some_and(|p| p.exists());
            let discord_item =
                CheckMenuItem::with_id(app, "discord", "Show on Discord", true, discord_on, None::<&str>)?;
            let mut items: Vec<&dyn IsMenuItem<Wry>> =
                vec![&now_playing, &sep1, &play_pause, &next, &prev, &sep2];
            if let Some(id) = discord::client_id() {
                *app.state::<AppState>().discord.lock().unwrap() = Some(discord::spawn(id, discord_on));
                items.push(&discord_item);
            }
            let (update_modes, check_now) = updates::menu_items(&handle)?;
            let sep3 = PredefinedMenuItem::separator(app)?;
            let mut update_items: Vec<&dyn IsMenuItem<Wry>> =
                update_modes.iter().map(|i| i as &dyn IsMenuItem<Wry>).collect();
            update_items.extend([&sep3 as &dyn IsMenuItem<Wry>, &check_now]);
            let updates_menu = Submenu::with_items(app, "Updates", true, &update_items)?;
            let customize_item =
                MenuItem::with_id(app, "customize-open", "Themes & extensions…", true, None::<&str>)?;
            items.extend([&customize_item as &dyn IsMenuItem<Wry>, &updates_menu, &show, &quit]);
            let menu = Menu::with_items(app, &items)?;
            updates::start(&handle, menu.clone(), update_modes.clone(), check_now.clone())?;

            let discord_toggle = discord_item.clone();
            // macOS menu bar icons are monochrome "templates" that follow light/dark mode, and
            // clicking one opens its menu; elsewhere left-click toggles the window instead.
            #[cfg(target_os = "macos")]
            let (icon, mac) = (tauri::image::Image::from_bytes(include_bytes!("../icons/tray-template.png"))?, true);
            #[cfg(not(target_os = "macos"))]
            let (icon, mac) = (app.default_window_icon().unwrap().clone(), false);
            TrayIconBuilder::with_id("main")
                .icon(icon)
                .icon_as_template(mac)
                .tooltip("Optimusic")
                .menu(&menu)
                .show_menu_on_left_click(mac)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "toggle" => control(app, "toggle"),
                    "next" => control(app, "next"),
                    "prev" => control(app, "prev"),
                    "show" => toggle_window(app),
                    "discord" => {
                        let on = discord_toggle.is_checked().unwrap_or(true);
                        if let Some(tx) = app.state::<AppState>().discord.lock().unwrap().as_ref() {
                            let _ = tx.send(discord::Msg::Enabled(on));
                        }
                        if let Some(marker) = discord_off_marker(app) {
                            let _ = if on {
                                std::fs::remove_file(&marker)
                            } else {
                                std::fs::create_dir_all(marker.parent().unwrap())
                                    .and_then(|_| std::fs::write(&marker, ""))
                            };
                        }
                    }
                    "quit" => {
                        app.state::<AppState>().quitting.store(true, Ordering::SeqCst);
                        app.exit(0);
                    }
                    "customize-open" => open_settings_window(app),
                    "updates-check" => updates::check_now(app),
                    "update-install" => updates::install_clicked(app),
                    id => {
                        if let Some(mode) = updates::Mode::from_menu_id(id) {
                            updates::set_mode(app, mode);
                        }
                    }
                })
                // Left-click toggles the window (Windows; Linux trays only show the menu)
                .on_tray_icon_event(move |tray, event| {
                    if mac {
                        return;
                    }
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        toggle_window(tray.app_handle());
                    }
                })
                .build(app)?;

            let state = app.state::<AppState>();
            *state.now_playing.lock().unwrap() = Some(now_playing);
            *state.play_pause.lock().unwrap() = Some(play_pause);
            *state.media.lock().unwrap() = setup_media_controls(&handle);
            Ok(())
        })
        // Closing the main window hides it to the tray; music keeps playing. (The settings
        // window really closes, which frees its memory.)
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            let Some(w) = window.app_handle().get_webview_window("main") else {
                return;
            };
            match event {
                tauri::WindowEvent::CloseRequested { api, .. } => {
                    if !window.state::<AppState>().quitting.load(Ordering::SeqCst) {
                        api.prevent_close();
                        hide_window(&w);
                    }
                }
                // Minimize / restore from the taskbar
                tauri::WindowEvent::Resized(_) => {
                    let minimized = w.is_minimized().unwrap_or(false);
                    if minimized || w.is_visible().unwrap_or(false) {
                        set_backgrounded(&w, minimized);
                    }
                }
                _ => {}
            }
        })
        .build(tauri::generate_context!())
        .expect("error while running Optimusic")
        .run(|app, event| match event {
            // macOS: clicking the Dock icon brings the hidden window back
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => show_window(app),
            // Quit from the app menu / Cmd+Q must not be swallowed by hide-on-close
            tauri::RunEvent::ExitRequested { .. } => {
                app.state::<AppState>().quitting.store(true, Ordering::SeqCst);
            }
            _ => {}
        });
}

#[cfg(test)]
mod tests {
    use super::allowed_in_app;

    #[test]
    fn only_youtube_and_google_pages_stay_in_the_app() {
        let allowed = |u: &str| allowed_in_app(&u.parse().unwrap());
        for url in [
            "https://music.youtube.com/watch?v=x",
            "https://accounts.google.com/signin",
            "https://accounts.google.co.in/accounts/SetSID",
            "https://accounts.google.com.au/x",
            "https://accounts.google.de/x",
            "https://accounts.youtube.com/x",
            "about:blank",
        ] {
            assert!(allowed(url), "{url}");
        }
        for url in [
            "https://accounts.google.evil.com/signin",
            "https://accounts.google.com.evil.io/signin",
            "https://accounts.google.co.evil/x",
            "https://notyoutube.com/",
            "https://youtube.com.evil.com/",
            "http://music.youtube.com/",
            "data:text/html,<h1>hi</h1>",
            "blob:https://music.youtube.com/1234",
            "https://example.com/",
        ] {
            assert!(!allowed(url), "{url}");
        }
    }
}
