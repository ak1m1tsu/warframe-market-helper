use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

use tauri::{AppHandle, Emitter};
use tokio::sync::{Mutex, RwLock};

use crate::discord::DiscordNotifier;
use crate::logger::AppLogger;
use crate::riven::models::{RivenCatalogCache, RivenWeaponDetailsCache};
use crate::riven::riven_market::RivenMarketClient;
use crate::riven::sniper::RivenSniperManager;
use crate::storage;
use crate::tray;
use crate::updater::UpdaterManager;
use crate::wfm::http::WfmHttpClient;
use crate::wfm::models::{
    ItemsCache, Order, ProxySettings, UserPrivate, UserStatus, WsConnectionState,
};
use crate::wfm::ws::WsManager;

pub struct AppState {
    pub http: WfmHttpClient,
    pub riven_market: RivenMarketClient,
    pub riven_sniper: RivenSniperManager,
    pub ws: WsManager,
    pub discord: DiscordNotifier,
    pub updater: UpdaterManager,
    pub logger: AppLogger,
    pub data_dir: PathBuf,
    pub token: RwLock<Option<String>>,
    pub user: RwLock<Option<UserPrivate>>,
    pub status: RwLock<UserStatus>,
    pub ws_state: RwLock<WsConnectionState>,
    pub items_cache: RwLock<Option<ItemsCache>>,
    pub riven_catalog: Arc<RwLock<Option<RivenCatalogCache>>>,
    pub riven_variants: RwLock<Option<RivenWeaponDetailsCache>>,
    pub favorites: RwLock<Vec<String>>,
    pub my_orders: RwLock<Vec<Order>>,
    pub proxy_settings: RwLock<ProxySettings>,
    pub image_locks: Mutex<HashMap<String, Arc<Mutex<()>>>>,
    pub is_exiting: AtomicBool,
}

impl AppState {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        http: WfmHttpClient,
        riven_market: RivenMarketClient,
        riven_sniper: RivenSniperManager,
        ws: WsManager,
        discord: DiscordNotifier,
        updater: UpdaterManager,
        logger: AppLogger,
        data_dir: PathBuf,
        items_cache: Option<ItemsCache>,
        riven_catalog: Arc<RwLock<Option<RivenCatalogCache>>>,
        riven_variants: Option<RivenWeaponDetailsCache>,
        favorites: Vec<String>,
        proxy_settings: ProxySettings,
    ) -> Self {
        Self {
            http,
            riven_market,
            riven_sniper,
            ws,
            discord,
            updater,
            logger,
            data_dir,
            token: RwLock::new(None),
            user: RwLock::new(None),
            status: RwLock::new(UserStatus::Invisible),
            ws_state: RwLock::new(WsConnectionState::Disconnected),
            items_cache: RwLock::new(items_cache),
            riven_catalog,
            riven_variants: RwLock::new(riven_variants),
            favorites: RwLock::new(favorites),
            my_orders: RwLock::new(Vec::new()),
            proxy_settings: RwLock::new(proxy_settings),
            image_locks: Mutex::new(HashMap::new()),
            is_exiting: AtomicBool::new(false),
        }
    }
}

pub async fn handle_auth_expired(app: &AppHandle, state: &AppState) {
    state
        .logger
        .warn("auth", "Session expired or unauthorized; cleared local session");
    let ingame_name = state
        .user
        .read()
        .await
        .as_ref()
        .map(|u| u.ingame_name.clone());
    *state.token.write().await = None;
    *state.user.write().await = None;
    *state.status.write().await = UserStatus::Invisible;
    state.my_orders.write().await.clear();
    let _ = storage::clear_token();
    state.ws.disconnect();
    state
        .discord
        .notify_auth_expired(
            Some("Session token expired or unauthorized".to_string()),
            ingame_name,
        )
        .await;
    tray::sync_tray_status(app, UserStatus::Invisible, false);
    let _ = app.emit("wfm:auth-expired", ());
    let _ = app.emit("wfm:status-changed", UserStatus::Invisible);
}
