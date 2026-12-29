use std::sync::atomic::Ordering;

use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, AppHandle, Emitter, Manager, Wry};

use crate::error::AppError;
use crate::state::AppState;
use crate::wfm::models::UserStatus;

const MENU_SHOW_ID: &str = "show";
const MENU_INGAME_ID: &str = "status_ingame";
const MENU_ONLINE_ID: &str = "status_online";
const MENU_INVISIBLE_ID: &str = "status_invisible";
const MENU_EXIT_ID: &str = "exit";

pub struct TrayState {
    pub in_game: MenuItem<Wry>,
    pub online: MenuItem<Wry>,
    pub invisible: MenuItem<Wry>,
}

fn status_label(target: UserStatus, active: UserStatus) -> String {
    if target == active {
        format!("● {}", target.display_label())
    } else {
        target.display_label().to_string()
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn setup_tray(app: &App) -> Result<(), AppError> {
    let show_item = MenuItem::with_id(app, MENU_SHOW_ID, "Show Window", true, None::<&str>)
        .map_err(|e| AppError::Internal(format!("Failed to create tray item: {e}")))?;
    let sep1 = PredefinedMenuItem::separator(app)
        .map_err(|e| AppError::Internal(format!("Failed to create tray separator: {e}")))?;

    let in_game = MenuItem::with_id(
        app,
        MENU_INGAME_ID,
        status_label(UserStatus::Ingame, UserStatus::Invisible),
        false,
        None::<&str>,
    )
    .map_err(|e| AppError::Internal(format!("Failed to create tray item: {e}")))?;

    let online = MenuItem::with_id(
        app,
        MENU_ONLINE_ID,
        status_label(UserStatus::Online, UserStatus::Invisible),
        false,
        None::<&str>,
    )
    .map_err(|e| AppError::Internal(format!("Failed to create tray item: {e}")))?;

    let invisible = MenuItem::with_id(
        app,
        MENU_INVISIBLE_ID,
        status_label(UserStatus::Invisible, UserStatus::Invisible),
        false,
        None::<&str>,
    )
    .map_err(|e| AppError::Internal(format!("Failed to create tray item: {e}")))?;

    let sep2 = PredefinedMenuItem::separator(app)
        .map_err(|e| AppError::Internal(format!("Failed to create tray separator: {e}")))?;
    let exit_item = MenuItem::with_id(app, MENU_EXIT_ID, "Exit", true, None::<&str>)
        .map_err(|e| AppError::Internal(format!("Failed to create tray item: {e}")))?;

    let menu = Menu::with_items(
        app,
        &[&show_item, &sep1, &in_game, &online, &invisible, &sep2, &exit_item],
    )
    .map_err(|e| AppError::Internal(format!("Failed to build tray menu: {e}")))?;

    app.manage(TrayState {
        in_game,
        online,
        invisible,
    });

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .tooltip("Warframe Market Helper")
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        })
        .on_menu_event(|app_handle, event| {
            let id = event.id.as_ref();
            match id {
                MENU_SHOW_ID => show_main_window(app_handle),
                MENU_INGAME_ID | MENU_ONLINE_ID | MENU_INVISIBLE_ID => {
                    let target = match id {
                        MENU_INGAME_ID => UserStatus::Ingame,
                        MENU_ONLINE_ID => UserStatus::Online,
                        _ => UserStatus::Invisible,
                    };
                    let handle = app_handle.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Some(state) = handle.try_state::<AppState>() {
                            if state.token.read().await.is_some() {
                                *state.status.write().await = target;
                                if target == UserStatus::Invisible {
                                    state.discord.on_status_changed_to_invisible().await;
                                }
                                state.logger.info(
                                    "tray",
                                    format!("Status changed via tray to {}", target.as_str()),
                                );
                                state.ws.set_status(target);
                                sync_tray_status(&handle, target, true);
                                let _ = handle.emit("wfm:status-changed", target);
                            }
                        }
                    });
                }
                MENU_EXIT_ID => {
                    let handle = app_handle.clone();
                    if let Some(state) = handle.try_state::<AppState>() {
                        state.is_exiting.store(true, Ordering::SeqCst);
                    }
                    tauri::async_runtime::spawn(async move {
                        if let Some(state) = handle.try_state::<AppState>() {
                            state.discord.on_ws_intentional_disconnect().await;
                            state.ws.shutdown().await;
                        }
                        handle.exit(0);
                    });
                }
                _ => {}
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder
        .build(app)
        .map_err(|e| AppError::Internal(format!("Failed to build tray icon: {e}")))?;

    Ok(())
}

pub fn sync_tray_status(app: &AppHandle, status: UserStatus, authenticated: bool) {
    if let Some(tray_state) = app.try_state::<TrayState>() {
        let _ = tray_state
            .in_game
            .set_text(status_label(UserStatus::Ingame, status));
        let _ = tray_state
            .online
            .set_text(status_label(UserStatus::Online, status));
        let _ = tray_state
            .invisible
            .set_text(status_label(UserStatus::Invisible, status));

        let _ = tray_state.in_game.set_enabled(authenticated);
        let _ = tray_state.online.set_enabled(authenticated);
        let _ = tray_state.invisible.set_enabled(authenticated);
    }
}
