pub mod commands;
pub mod discord;
pub mod error;
pub mod logger;
pub mod state;
pub mod storage;
pub mod tray;
pub mod wfm;

use std::sync::atomic::Ordering;

use tauri::{Manager, WindowEvent};

use crate::discord::DiscordNotifier;
use crate::logger::AppLogger;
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

            let logger = AppLogger::new(app.handle().clone());
            logger.info("app", "Warframe Market Helper started");

            let proxy_settings = storage::load_proxy_settings(&data_dir).unwrap_or_default();
            let http = match WfmHttpClient::new_with_proxy(&proxy_settings) {
                Ok(client) => client,
                Err(err) => {
                    logger.warn(
                        "network",
                        format!("Saved proxy settings invalid ({err}); falling back to system proxy"),
                    );
                    WfmHttpClient::new().map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?
                }
            };
            let ws = WsManager::spawn(app.handle().clone(), logger.clone(), proxy_settings.clone());
            let discord_settings = storage::load_discord_settings(&data_dir).unwrap_or_default();
            let discord_webhook = storage::load_discord_webhook_url().ok().flatten();
            let discord = match DiscordNotifier::new(
                app.handle().clone(),
                logger.clone(),
                &proxy_settings,
                discord_settings.clone(),
                discord_webhook.clone(),
            ) {
                Ok(notifier) => notifier,
                Err(err) => {
                    logger.warn(
                        "discord",
                        format!("Saved proxy settings invalid for Discord ({err}); falling back to system proxy"),
                    );
                    DiscordNotifier::new(
                        app.handle().clone(),
                        logger.clone(),
                        &crate::wfm::models::ProxySettings::default(),
                        discord_settings,
                        discord_webhook,
                    )
                    .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?
                }
            };
            let items_cache = storage::load_items_cache(&data_dir).unwrap_or(None);
            let favorites = storage::load_favorites(&data_dir).unwrap_or_default();

            app.manage(AppState::new(
                http,
                ws,
                discord,
                logger,
                data_dir,
                items_cache,
                favorites,
                proxy_settings,
            ));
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
            commands::get_cached_image,
            commands::get_image_cache_stats,
            commands::clear_image_cache,
            commands::get_ui_settings,
            commands::save_ui_settings,
            commands::get_app_logs,
            commands::clear_app_logs,
            commands::reconnect_ws,
            commands::get_proxy_settings,
            commands::set_proxy_settings,
            commands::get_discord_settings,
            commands::save_discord_settings,
            commands::test_discord_webhook,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Warframe Market Helper");
}
