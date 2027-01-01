pub mod commands;
pub mod discord;
pub mod error;
pub mod logger;
pub mod riven;
pub mod state;
pub mod storage;
pub mod tray;
pub mod updater;
pub mod wfm;

use std::sync::atomic::Ordering;
use std::sync::Arc;

use tauri::{Manager, WindowEvent};
use tokio::sync::RwLock;

use crate::discord::DiscordNotifier;
use crate::logger::AppLogger;
use crate::riven::riven_market::RivenMarketClient;
use crate::riven::sniper::RivenSniperManager;
use crate::state::AppState;
use crate::updater::UpdaterManager;
use crate::wfm::http::WfmHttpClient;
use crate::wfm::ws::WsManager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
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
            let riven_market = match RivenMarketClient::new_with_proxy(&proxy_settings) {
                Ok(client) => client,
                Err(err) => {
                    logger.warn(
                        "network",
                        format!("Saved proxy settings invalid for riven.market ({err}); falling back to system proxy"),
                    );
                    RivenMarketClient::new().map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?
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
            let riven_catalog = Arc::new(RwLock::new(
                storage::load_riven_catalog_cache(&data_dir).unwrap_or(None),
            ));
            let riven_variants = storage::load_riven_variants_cache(&data_dir).unwrap_or(None);
            let riven_snipers = storage::load_riven_snipers(&data_dir).unwrap_or_default();
            let riven_sniper = RivenSniperManager::spawn(
                app.handle().clone(),
                http.clone(),
                riven_market.clone(),
                discord.clone(),
                logger.clone(),
                data_dir.clone(),
                riven_catalog.clone(),
                riven_snipers,
            );
            let favorites = storage::load_favorites(&data_dir).unwrap_or_default();
            let update_settings = storage::load_update_settings(&data_dir).unwrap_or_default();
            let updater = UpdaterManager::new(update_settings);

            app.manage(AppState::new(
                http,
                riven_market,
                riven_sniper,
                ws,
                discord,
                updater,
                logger,
                data_dir,
                items_cache,
                riven_catalog,
                riven_variants,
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
            commands::get_riven_catalog,
            commands::get_riven_weapon_details,
            commands::search_rivens,
            commands::get_riven_snipers,
            commands::save_riven_sniper,
            commands::toggle_riven_sniper,
            commands::delete_riven_sniper,
            commands::scan_riven_sniper_now,
            commands::clear_riven_sniper_hits,
            commands::open_external_url,
            commands::get_update_settings,
            commands::save_update_settings,
            commands::check_for_update,
            commands::install_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Warframe Market Helper");
}
