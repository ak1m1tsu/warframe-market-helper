use std::path::PathBuf;
use std::sync::atomic::AtomicBool;

use tauri::{AppHandle, Emitter};
use tokio::sync::RwLock;

use crate::storage;
use crate::tray;
use crate::wfm::http::WfmHttpClient;
use crate::wfm::models::{ItemsCache, UserPrivate, UserStatus, WsConnectionState};
use crate::wfm::ws::WsManager;

pub struct AppState {
    pub http: WfmHttpClient,
    pub ws: WsManager,
    pub data_dir: PathBuf,
    pub token: RwLock<Option<String>>,
    pub user: RwLock<Option<UserPrivate>>,
    pub status: RwLock<UserStatus>,
    pub ws_state: RwLock<WsConnectionState>,
    pub items_cache: RwLock<Option<ItemsCache>>,
    pub favorites: RwLock<Vec<String>>,
    pub is_exiting: AtomicBool,
}

impl AppState {
    pub fn new(
        http: WfmHttpClient,
        ws: WsManager,
        data_dir: PathBuf,
        items_cache: Option<ItemsCache>,
        favorites: Vec<String>,
    ) -> Self {
        Self {
            http,
            ws,
            data_dir,
            token: RwLock::new(None),
            user: RwLock::new(None),
            status: RwLock::new(UserStatus::Invisible),
            ws_state: RwLock::new(WsConnectionState::Disconnected),
            items_cache: RwLock::new(items_cache),
            favorites: RwLock::new(favorites),
            is_exiting: AtomicBool::new(false),
        }
    }
}

pub async fn handle_auth_expired(app: &AppHandle, state: &AppState) {
    *state.token.write().await = None;
    *state.user.write().await = None;
    *state.status.write().await = UserStatus::Invisible;
    let _ = storage::clear_token();
    state.ws.disconnect();
    tray::sync_tray_status(app, UserStatus::Invisible, false);
    let _ = app.emit("wfm:auth-expired", ());
    let _ = app.emit("wfm:status-changed", UserStatus::Invisible);
}
