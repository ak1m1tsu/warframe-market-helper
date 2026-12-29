pub mod commands;
pub mod error;
pub mod state;
pub mod storage;
pub mod tray;
pub mod wfm;

use std::sync::atomic::Ordering;

use tauri::{Manager, WindowEvent};

use crate::state::AppState;
use crate::wfm::http::WfmHttpClient;
use crate::wfm::ws::WsManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            std::fs::create_dir_all(&data_dir)?;

            let http =
                WfmHttpClient::new().map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            let ws = WsManager::spawn(app.handle().clone());
            let items_cache = storage::load_items_cache(&data_dir).unwrap_or(None);
            let favorites = storage::load_favorites(&data_dir).unwrap_or_default();

            app.manage(AppState::new(http, ws, data_dir, items_cache, favorites));
            tray::setup_tray(app).map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let is_exiting = window
                    .app_handle()
                    .try_state::<AppState>()
                    .map(|state| state.is_exiting.load(Ordering::SeqCst))
                    .unwrap_or(false);

                if !is_exiting {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap_session,
            commands::sign_in_password,
            commands::sign_in_token,
            commands::sign_out,
            commands::set_status,
            commands::get_items,
            commands::get_favorites,
            commands::toggle_favorite,
            commands::get_item_orders,
            commands::get_my_orders,
            commands::create_order,
            commands::update_order,
            commands::close_order,
            commands::delete_order,
            commands::check_market_for_order,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Warframe Market Helper");
}
