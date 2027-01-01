use std::sync::Arc;

use chrono::Utc;
use tauri::{AppHandle, Emitter, State};
use tokio::sync::Mutex;

use crate::discord::{
    validate_and_normalize_webhook_url, validate_mention_user_id, TradeClosedNotification,
};
use crate::error::AppError;
use crate::logger::LogEntry;
use crate::riven::matcher::validate_filter;
use crate::riven::models::{
    RivenCatalogCache, RivenCatalogResponse, RivenSearchFilter, RivenSearchResponse,
    RivenSniperConfig, RivenSniperSnapshot, RivenWeaponDetailsCache, RivenWeaponDetailsResponse,
};
use crate::riven::search::execute_riven_search;
use crate::riven::variants::fetch_wfcd_weapon_details;
use crate::state::{handle_auth_expired, AppState};
use crate::storage;
use crate::tray;
use crate::wfm::http::{compute_market_check, normalize_asset_path, normalize_token};
use crate::wfm::models::{
    AuthSessionInfo, CreateOrderRequest, DiscordConfigView, DiscordSettings, ImageCacheStats,
    ItemsCache, ItemsResponse, MarketCheckResult, Order, OrderWithUser, ProxyMode, ProxySettings,
    SaveDiscordSettingsRequest, Transaction, UpdateCheckResult, UpdateOrderRequest,
    UpdateSettings, UserStatus,
};
use crate::wfm::ws::validate_and_normalize_proxy_url;

async fn require_token(state: &AppState) -> Result<String, AppError> {
    state
        .token
        .read()
        .await
        .clone()
        .ok_or_else(|| AppError::Auth("Not signed in".to_string()))
}

async fn map_auth_error<T>(
    app: &AppHandle,
    state: &AppState,
    result: Result<T, AppError>,
) -> Result<T, AppError> {
    if matches!(&result, Err(AppError::Auth(_))) {
        handle_auth_expired(app, state).await;
    }
    result
}

async fn unauthenticated_session(state: &AppState) -> AuthSessionInfo {
    AuthSessionInfo {
        authenticated: false,
        user: None,
        status: UserStatus::Invisible,
        ws_state: state.ws_state.read().await.clone(),
    }
}

async fn complete_sign_in(
    app: &AppHandle,
    state: &AppState,
    raw_token: String,
) -> Result<AuthSessionInfo, AppError> {
    let token = normalize_token(&raw_token);
    if token.is_empty() {
        return Err(AppError::Validation("Token cannot be empty".to_string()));
    }

    let user = match state.http.get_me(&token).await {
        Ok(u) => u,
        Err(err) => {
            state
                .logger
                .error("auth", format!("Sign-in failed fetching profile: {err}"));
            return Err(err);
        }
    };
    storage::save_token(&token)?;

    *state.token.write().await = Some(token.clone());
    *state.user.write().await = Some(user.clone());
    *state.status.write().await = UserStatus::Invisible;
    state.discord.on_authenticated().await;

    state
        .logger
        .info("auth", format!("Signed in as {}", user.ingame_name));
    tray::sync_tray_status(app, UserStatus::Invisible, true);
    state.ws.set_status(UserStatus::Invisible);
    state.ws.connect(token);
    let _ = app.emit("wfm:status-changed", UserStatus::Invisible);

    Ok(AuthSessionInfo {
        authenticated: true,
        user: Some(user),
        status: UserStatus::Invisible,
        ws_state: state.ws_state.read().await.clone(),
    })
}

#[tauri::command]
pub async fn bootstrap_session(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<AuthSessionInfo, AppError> {
    let Some(raw_token) = storage::load_token().ok().flatten() else {
        state.logger.info("auth", "No saved session found");
        tray::sync_tray_status(&app, UserStatus::Invisible, false);
        return Ok(unauthenticated_session(&state).await);
    };

    let token = normalize_token(&raw_token);
    if token.is_empty() {
        let _ = storage::clear_token();
        tray::sync_tray_status(&app, UserStatus::Invisible, false);
        return Ok(unauthenticated_session(&state).await);
    }

    match state.http.get_me(&token).await {
        Ok(user) => {
            *state.token.write().await = Some(token.clone());
            *state.user.write().await = Some(user.clone());
            *state.status.write().await = UserStatus::Invisible;
            state.discord.on_authenticated().await;

            let _ = storage::save_token(&token);
            state
                .logger
                .info("auth", format!("Restored session for {}", user.ingame_name));
            tray::sync_tray_status(&app, UserStatus::Invisible, true);
            state.ws.set_status(UserStatus::Invisible);
            state.ws.connect(token);
            let _ = app.emit("wfm:status-changed", UserStatus::Invisible);

            Ok(AuthSessionInfo {
                authenticated: true,
                user: Some(user),
                status: UserStatus::Invisible,
                ws_state: state.ws_state.read().await.clone(),
            })
        }
        Err(AppError::Auth(_)) => {
            state.logger.warn("auth", "Saved session token expired");
            handle_auth_expired(&app, &state).await;
            Ok(unauthenticated_session(&state).await)
        }
        Err(err) => {
            state
                .logger
                .error("auth", format!("Failed restoring session: {err}"));
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn sign_in_password(
    app: AppHandle,
    state: State<'_, AppState>,
    email: String,
    password: String,
) -> Result<AuthSessionInfo, AppError> {
    if email.trim().is_empty() || password.is_empty() {
        return Err(AppError::Validation(
            "Email and password are required".to_string(),
        ));
    }

    let device_id = storage::load_or_create_device_id(&state.data_dir)?;
    let raw_token = match state
        .http
        .signin_v1(email.trim(), &password, &device_id)
        .await
    {
        Ok(t) => t,
        Err(err) => {
            state
                .logger
                .error("auth", format!("Password sign-in failed: {err}"));
            return Err(err);
        }
    };
    complete_sign_in(&app, &state, raw_token).await
}

#[tauri::command]
pub async fn sign_in_token(
    app: AppHandle,
    state: State<'_, AppState>,
    token: String,
) -> Result<AuthSessionInfo, AppError> {
    complete_sign_in(&app, &state, token).await
}

#[tauri::command]
pub async fn sign_out(app: AppHandle, state: State<'_, AppState>) -> Result<(), AppError> {
    *state.token.write().await = None;
    *state.user.write().await = None;
    *state.status.write().await = UserStatus::Invisible;
    state.my_orders.write().await.clear();
    let _ = storage::clear_token();
    state.ws.disconnect();
    state.discord.on_ws_intentional_disconnect().await;
    state.logger.info("auth", "Signed out");
    tray::sync_tray_status(&app, UserStatus::Invisible, false);
    let _ = app.emit("wfm:status-changed", UserStatus::Invisible);
    Ok(())
}

#[tauri::command]
pub async fn set_status(
    app: AppHandle,
    state: State<'_, AppState>,
    status: UserStatus,
) -> Result<UserStatus, AppError> {
    let _ = require_token(&state).await?;
    *state.status.write().await = status;
    if status == UserStatus::Invisible {
        state.discord.on_status_changed_to_invisible().await;
    }
    state
        .logger
        .info("status", format!("Status changed to {}", status.as_str()));
    state.ws.set_status(status);
    tray::sync_tray_status(&app, status, true);
    let _ = app.emit("wfm:status-changed", status);
    Ok(status)
}

#[tauri::command]
pub async fn get_items(
    state: State<'_, AppState>,
    force_refresh: bool,
) -> Result<ItemsResponse, AppError> {
    let now = Utc::now().timestamp();
    if !force_refresh {
        if let Some(cache) = state.items_cache.read().await.as_ref() {
            if storage::is_cache_fresh(cache, now) {
                state.logger.debug(
                    "catalog",
                    format!("Loaded {} items from cache", cache.items.len()),
                );
                return Ok(ItemsResponse {
                    items: cache.items.clone(),
                    fetched_at_unix: cache.fetched_at_unix,
                    from_cache: true,
                });
            }
        }
    }

    let items = match state.http.get_items().await {
        Ok(list) => list,
        Err(err) => {
            state
                .logger
                .error("catalog", format!("Failed fetching item catalog: {err}"));
            return Err(err);
        }
    };
    state
        .logger
        .info("catalog", format!("Fetched {} items from API", items.len()));
    let cache = ItemsCache {
        schema_version: crate::wfm::models::ITEMS_CACHE_SCHEMA_VERSION,
        fetched_at_unix: now,
        items: items.clone(),
    };
    *state.items_cache.write().await = Some(cache.clone());
    let _ = storage::save_items_cache(&state.data_dir, &cache);

    Ok(ItemsResponse {
        items,
        fetched_at_unix: now,
        from_cache: false,
    })
}

#[tauri::command]
pub async fn get_favorites(state: State<'_, AppState>) -> Result<Vec<String>, AppError> {
    Ok(state.favorites.read().await.clone())
}

#[tauri::command]
pub async fn toggle_favorite(
    state: State<'_, AppState>,
    slug: String,
) -> Result<Vec<String>, AppError> {
    let mut favs = state.favorites.write().await;
    if let Some(pos) = favs.iter().position(|s| s == &slug) {
        favs.remove(pos);
    } else {
        favs.push(slug);
    }
    storage::save_favorites(&state.data_dir, &favs)?;
    Ok(favs.clone())
}

#[tauri::command]
pub async fn get_item_orders(
    state: State<'_, AppState>,
    slug: String,
) -> Result<Vec<OrderWithUser>, AppError> {
    match state.http.get_item_orders(&slug).await {
        Ok(orders) => {
            state.logger.debug(
                "market",
                format!("Fetched {} orders for {slug}", orders.len()),
            );
            Ok(orders)
        }
        Err(err) => {
            state
                .logger
                .error("market", format!("Failed fetching orders for {slug}: {err}"));
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn get_my_orders(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Order>, AppError> {
    let token = require_token(&state).await?;
    let res = map_auth_error(&app, &state, state.http.get_my_orders(&token).await).await;
    match &res {
        Ok(orders) => {
            *state.my_orders.write().await = orders.clone();
            state
                .logger
                .debug("orders", format!("Fetched {} personal orders", orders.len()));
        }
        Err(err) => state
            .logger
            .error("orders", format!("Failed fetching personal orders: {err}")),
    }
    res
}

#[tauri::command]
pub async fn create_order(
    app: AppHandle,
    state: State<'_, AppState>,
    req: CreateOrderRequest,
) -> Result<Order, AppError> {
    let token = require_token(&state).await?;
    let cached_item = state
        .items_cache
        .read()
        .await
        .as_ref()
        .and_then(|cache| cache.items.iter().find(|item| item.id == req.item_id).cloned());
    let prepared = match cached_item {
        Some(item) => req.prepare_for_item(&item).map_err(AppError::Validation)?,
        None => {
            req.validate().map_err(AppError::Validation)?;
            req
        }
    };
    let res = map_auth_error(
        &app,
        &state,
        state.http.create_order(&token, &prepared).await,
    )
    .await;
    match &res {
        Ok(order) => {
            state.my_orders.write().await.insert(0, order.clone());
            if let Some(per_trade) = order.per_trade.filter(|&p| p > 1) {
                state.logger.info(
                    "orders",
                    format!("Created bulk order {} (perTrade={per_trade})", order.id),
                );
            } else {
                state
                    .logger
                    .info("orders", format!("Created order {}", order.id));
            }
        }
        Err(err) => state
            .logger
            .error("orders", format!("Failed creating order: {err}")),
    }
    res
}

#[tauri::command]
pub async fn update_order(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    req: UpdateOrderRequest,
) -> Result<Order, AppError> {
    let token = require_token(&state).await?;
    let existing_order = state
        .my_orders
        .read()
        .await
        .iter()
        .find(|o| o.id == id)
        .cloned();
    let cached_item = match &existing_order {
        Some(existing) => state
            .items_cache
            .read()
            .await
            .as_ref()
            .and_then(|cache| cache.items.iter().find(|item| item.id == existing.item_id).cloned()),
        None => None,
    };
    let prepared = match cached_item {
        Some(item) => req
            .prepare_for_item(&item, existing_order.as_ref())
            .map_err(AppError::Validation)?,
        None => {
            req.validate().map_err(AppError::Validation)?;
            req
        }
    };
    let res = map_auth_error(
        &app,
        &state,
        state.http.update_order(&token, &id, &prepared).await,
    )
    .await;
    match &res {
        Ok(updated) => {
            let mut orders = state.my_orders.write().await;
            if let Some(existing) = orders.iter_mut().find(|o| o.id == id) {
                *existing = updated.clone();
            }
            state.logger.info("orders", format!("Updated order {id}"));
        }
        Err(err) => state
            .logger
            .error("orders", format!("Failed updating order {id}: {err}")),
    }
    res
}

#[tauri::command]
pub async fn close_order(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    quantity: u32,
) -> Result<Transaction, AppError> {
    let token = require_token(&state).await?;
    let order_snapshot = state
        .my_orders
        .read()
        .await
        .iter()
        .find(|o| o.id == id)
        .cloned();
    let res = map_auth_error(
        &app,
        &state,
        state.http.close_order(&token, &id, quantity).await,
    )
    .await;
    match &res {
        Ok(tx) => {
            state
                .logger
                .info("orders", format!("Closed {quantity} unit(s) of order {id}"));

            let remaining_quantity = {
                let mut orders = state.my_orders.write().await;
                if let Some(pos) = orders.iter().position(|o| o.id == id) {
                    let next_qty = orders[pos].quantity.saturating_sub(quantity);
                    if next_qty == 0 {
                        orders.remove(pos);
                    } else {
                        orders[pos].quantity = next_qty;
                    }
                    Some(next_qty)
                } else {
                    None
                }
            };

            let ingame_name = state
                .user
                .read()
                .await
                .as_ref()
                .map(|u| u.ingame_name.clone());

            let notification = if let Some(order) = order_snapshot {
                let item_meta = state.items_cache.read().await.as_ref().and_then(|cache| {
                    cache.items.iter().find(|item| item.id == order.item_id).map(|item| {
                        let en = item.i18n.en.as_ref();
                        let name = en
                            .map(|e| e.name.clone())
                            .unwrap_or_else(|| item.slug.clone());
                        let thumb = item.preferred_asset_path().map(|s| s.to_string());
                        (name, item.slug.clone(), thumb)
                    })
                });
                let (item_name, item_slug, item_thumb) = match item_meta {
                    Some((name, slug, thumb)) => (name, Some(slug), thumb),
                    None => (order.item_id.clone(), None, None),
                };

                Some(TradeClosedNotification {
                    order_type: order.order_type,
                    item_name,
                    item_slug,
                    item_thumb,
                    unit_platinum: tx.platinum.unwrap_or(order.platinum),
                    closed_quantity: quantity,
                    per_trade: order.per_trade,
                    remaining_quantity,
                    rank: order.rank,
                    charges: order.charges,
                    subtype: order.subtype,
                    amber_stars: order.amber_stars,
                    cyan_stars: order.cyan_stars,
                    ingame_name,
                })
            } else if let Some(order_type) = tx.order_type {
                Some(TradeClosedNotification {
                    order_type,
                    item_name: format!("Order {id}"),
                    item_slug: None,
                    item_thumb: None,
                    unit_platinum: tx.platinum.unwrap_or(0),
                    closed_quantity: tx.quantity.unwrap_or(quantity),
                    per_trade: None,
                    remaining_quantity,
                    rank: None,
                    charges: None,
                    subtype: None,
                    amber_stars: None,
                    cyan_stars: None,
                    ingame_name,
                })
            } else {
                None
            };

            if let Some(note) = notification {
                state.discord.notify_trade_closed(note).await;
            }
        }
        Err(err) => state
            .logger
            .error("orders", format!("Failed closing order {id}: {err}")),
    }
    res
}

#[tauri::command]
pub async fn delete_order(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), AppError> {
    let token = require_token(&state).await?;
    let res = map_auth_error(&app, &state, state.http.delete_order(&token, &id).await).await;
    match &res {
        Ok(()) => {
            state.my_orders.write().await.retain(|o| o.id != id);
            state.logger.info("orders", format!("Deleted order {id}"));
        }
        Err(err) => state
            .logger
            .error("orders", format!("Failed deleting order {id}: {err}")),
    }
    res
}

#[tauri::command]
pub async fn check_market_for_order(
    app: AppHandle,
    state: State<'_, AppState>,
    order_id: String,
    item_slug: String,
) -> Result<MarketCheckResult, AppError> {
    let token = require_token(&state).await?;
    let my_orders = map_auth_error(&app, &state, state.http.get_my_orders(&token).await).await?;
    let my_order = my_orders
        .iter()
        .find(|o| o.id == order_id)
        .ok_or_else(|| AppError::Validation("Order not found in your orders".to_string()))?;

    let all_orders = state.http.get_item_orders(&item_slug).await?;
    let my_user_id = state.user.read().await.as_ref().map(|u| u.id.clone());

    let result = compute_market_check(my_order, &all_orders, my_user_id.as_deref());
    state.logger.info(
        "market",
        format!(
            "Checked market for {item_slug} ({} competitors)",
            result.competitors.len()
        ),
    );
    Ok(result)
}

#[tauri::command]
pub async fn get_cached_image(
    state: State<'_, AppState>,
    thumb_path: Option<String>,
    icon_path: Option<String>,
    sub_icon_path: Option<String>,
) -> Result<tauri::ipc::Response, AppError> {
    let mut candidates = Vec::new();
    for raw in [sub_icon_path, thumb_path, icon_path].into_iter().flatten() {
        if let Some(norm) = normalize_asset_path(&raw) {
            if !candidates.contains(&norm) {
                candidates.push(norm);
            }
        }
    }

    if candidates.is_empty() {
        return Err(AppError::Validation("No valid image path provided".to_string()));
    }

    let mut last_err: Option<AppError> = None;
    for candidate in candidates {
        if let Ok(Some(bytes)) = storage::read_cached_image(&state.data_dir, &candidate) {
            return Ok(tauri::ipc::Response::new(bytes));
        }

        let lock: Arc<Mutex<()>> = {
            let mut map = state.image_locks.lock().await;
            map.entry(candidate.clone())
                .or_insert_with(|| Arc::new(Mutex::new(())))
                .clone()
        };

        let _guard = lock.lock().await;
        if let Ok(Some(bytes)) = storage::read_cached_image(&state.data_dir, &candidate) {
            return Ok(tauri::ipc::Response::new(bytes));
        }

        match state.http.fetch_asset_bytes(&candidate).await {
            Ok(bytes) => {
                let _ = storage::write_cached_image(&state.data_dir, &candidate, &bytes);
                return Ok(tauri::ipc::Response::new(bytes));
            }
            Err(err) => {
                state
                    .logger
                    .warn("image", format!("Failed fetching asset {candidate}: {err}"));
                last_err = Some(err);
            }
        }
    }

    Err(last_err.unwrap_or_else(|| AppError::Api {
        status: 404,
        message: "Image could not be loaded".to_string(),
    }))
}

#[tauri::command]
pub async fn get_image_cache_stats(
    state: State<'_, AppState>,
) -> Result<ImageCacheStats, AppError> {
    storage::get_image_cache_stats(&state.data_dir)
}

#[tauri::command]
pub async fn clear_image_cache(
    state: State<'_, AppState>,
) -> Result<ImageCacheStats, AppError> {
    let stats = storage::clear_image_cache(&state.data_dir)?;
    state.logger.info("image", "Image cache cleared");
    Ok(stats)
}

#[tauri::command]
pub async fn get_ui_settings(
    state: State<'_, AppState>,
) -> Result<Option<String>, AppError> {
    storage::load_ui_settings(&state.data_dir)
}

#[tauri::command]
pub async fn save_ui_settings(
    state: State<'_, AppState>,
    settings_json: String,
) -> Result<(), AppError> {
    storage::save_ui_settings(&state.data_dir, &settings_json)
}

#[tauri::command]
pub async fn get_app_logs(state: State<'_, AppState>) -> Result<Vec<LogEntry>, AppError> {
    Ok(state.logger.list())
}

#[tauri::command]
pub async fn clear_app_logs(state: State<'_, AppState>) -> Result<(), AppError> {
    state.logger.clear();
    Ok(())
}

#[tauri::command]
pub async fn reconnect_ws(state: State<'_, AppState>) -> Result<(), AppError> {
    if state.token.read().await.is_none() {
        state
            .logger
            .warn("ws", "Reconnect requested while not signed in");
        return Err(AppError::Auth("Not signed in".to_string()));
    }
    state.ws.reconnect();
    Ok(())
}

#[tauri::command]
pub async fn get_proxy_settings(state: State<'_, AppState>) -> Result<ProxySettings, AppError> {
    Ok(state.proxy_settings.read().await.clone())
}

#[tauri::command]
pub async fn set_proxy_settings(
    state: State<'_, AppState>,
    settings: ProxySettings,
) -> Result<ProxySettings, AppError> {
    let (normalized, log_desc) = match settings.mode {
        ProxyMode::Custom => {
            let (norm_url, redacted) =
                validate_and_normalize_proxy_url(&settings.url).map_err(AppError::Validation)?;
            (
                ProxySettings {
                    mode: ProxyMode::Custom,
                    url: norm_url,
                },
                format!("custom ({redacted})"),
            )
        }
        ProxyMode::Direct => (
            ProxySettings {
                mode: ProxyMode::Direct,
                url: settings.url.trim().to_string(),
            },
            "direct".to_string(),
        ),
        ProxyMode::System => (
            ProxySettings {
                mode: ProxyMode::System,
                url: settings.url.trim().to_string(),
            },
            "system".to_string(),
        ),
    };

    state.http.apply_proxy(&normalized)?;
    state.riven_market.apply_proxy(&normalized)?;
    state.discord.apply_proxy(&normalized)?;
    storage::save_proxy_settings(&state.data_dir, &normalized)?;
    *state.proxy_settings.write().await = normalized.clone();
    state.ws.set_proxy(normalized.clone());
    state
        .logger
        .info("network", format!("Proxy settings updated: {log_desc}"));
    Ok(normalized)
}

#[tauri::command]
pub async fn get_discord_settings(
    state: State<'_, AppState>,
) -> Result<DiscordConfigView, AppError> {
    Ok(state.discord.get_config_view().await)
}

#[tauri::command]
pub async fn save_discord_settings(
    state: State<'_, AppState>,
    req: SaveDiscordSettingsRequest,
) -> Result<DiscordConfigView, AppError> {
    let mention_user_id = validate_mention_user_id(req.mention_user_id.as_deref())
        .map_err(AppError::Validation)?;

    let next_webhook = if req.clear_webhook_url {
        storage::clear_discord_webhook_url()?;
        state.logger.info("discord", "Cleared saved webhook URL");
        None
    } else if let Some(raw_url) = req
        .new_webhook_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let normalized =
            validate_and_normalize_webhook_url(raw_url).map_err(AppError::Validation)?;
        storage::save_discord_webhook_url(&normalized)?;
        state.logger.info(
            "discord",
            format!(
                "Saved webhook URL ({})",
                crate::discord::redact_webhook_url(&normalized)
            ),
        );
        Some(normalized)
    } else {
        storage::load_discord_webhook_url().ok().flatten()
    };

    let settings = DiscordSettings {
        enabled: req.enabled,
        notify_trade_closed: req.notify_trade_closed,
        notify_auth_expired: req.notify_auth_expired,
        notify_ws_disconnect: req.notify_ws_disconnect,
        notify_riven_sniper: req.notify_riven_sniper,
        mention_user_id,
    };
    storage::save_discord_settings(&state.data_dir, &settings)?;
    let view = state.discord.update_config(settings, next_webhook).await;
    state.logger.info(
        "discord",
        format!(
            "Discord settings saved (enabled={}, configured={})",
            view.settings.enabled, view.has_webhook_url
        ),
    );
    Ok(view)
}

#[tauri::command]
pub async fn test_discord_webhook(
    state: State<'_, AppState>,
) -> Result<DiscordConfigView, AppError> {
    let ingame_name = state
        .user
        .read()
        .await
        .as_ref()
        .map(|u| u.ingame_name.clone());
    state.discord.send_test(ingame_name).await
}

async fn load_or_fetch_riven_catalog(
    state: &AppState,
    force_refresh: bool,
) -> Result<RivenCatalogResponse, AppError> {
    let now = Utc::now().timestamp();
    if !force_refresh {
        if let Some(cache) = state.riven_catalog.read().await.clone() {
            if storage::is_riven_catalog_fresh(&cache, now) {
                return Ok(RivenCatalogResponse {
                    weapons: cache.weapons,
                    attributes: cache.attributes,
                    fetched_at_unix: cache.fetched_at_unix,
                    from_cache: true,
                });
            }
        }
    }

    let weapons = state.http.get_riven_weapons().await?;
    let attributes = state.http.get_riven_attributes().await?;
    let cache = RivenCatalogCache {
        fetched_at_unix: now,
        weapons: weapons.clone(),
        attributes: attributes.clone(),
    };
    if let Err(err) = storage::save_riven_catalog_cache(&state.data_dir, &cache) {
        state
            .logger
            .warn("riven", format!("Failed to persist riven catalog cache: {err}"));
    }
    *state.riven_catalog.write().await = Some(cache);
    state.logger.info(
        "riven",
        format!(
            "Refreshed riven catalog ({} weapons, {} attributes)",
            weapons.len(),
            attributes.len()
        ),
    );
    Ok(RivenCatalogResponse {
        weapons,
        attributes,
        fetched_at_unix: now,
        from_cache: false,
    })
}

#[tauri::command]
pub async fn get_riven_catalog(
    state: State<'_, AppState>,
    force_refresh: bool,
) -> Result<RivenCatalogResponse, AppError> {
    load_or_fetch_riven_catalog(&state, force_refresh).await
}

#[tauri::command]
pub async fn get_riven_weapon_details(
    state: State<'_, AppState>,
    force_refresh: bool,
) -> Result<RivenWeaponDetailsResponse, AppError> {
    let now = Utc::now().timestamp();
    if !force_refresh {
        if let Some(cache) = state.riven_variants.read().await.clone() {
            if storage::is_riven_variants_fresh(&cache, now) {
                return Ok(RivenWeaponDetailsResponse {
                    weapons: cache.weapons,
                    fetched_at_unix: cache.fetched_at_unix,
                    from_cache: true,
                    warning: None,
                });
            }
        }
    }

    let catalog = load_or_fetch_riven_catalog(&state, false).await?;
    let (weapons, warning) =
        fetch_wfcd_weapon_details(&state.http, &catalog.weapons, &state.logger).await;

    if weapons.is_empty() {
        if let Some(stale) = state.riven_variants.read().await.clone() {
            return Ok(RivenWeaponDetailsResponse {
                weapons: stale.weapons,
                fetched_at_unix: stale.fetched_at_unix,
                from_cache: true,
                warning,
            });
        }
        return Ok(RivenWeaponDetailsResponse {
            weapons,
            fetched_at_unix: now,
            from_cache: false,
            warning,
        });
    }

    let cache = RivenWeaponDetailsCache {
        fetched_at_unix: now,
        weapons: weapons.clone(),
    };
    if let Err(err) = storage::save_riven_variants_cache(&state.data_dir, &cache) {
        state
            .logger
            .warn("riven", format!("Failed to persist riven variants cache: {err}"));
    }
    *state.riven_variants.write().await = Some(cache);
    state.logger.info(
        "riven",
        format!("Cached WFCD variant details for {} weapons", weapons.len()),
    );

    Ok(RivenWeaponDetailsResponse {
        weapons,
        fetched_at_unix: now,
        from_cache: false,
        warning,
    })
}

#[tauri::command]
pub async fn search_rivens(
    state: State<'_, AppState>,
    filter: RivenSearchFilter,
) -> Result<RivenSearchResponse, AppError> {
    let catalog = load_or_fetch_riven_catalog(&state, false).await?;
    let resp = execute_riven_search(
        &state.http,
        &state.riven_market,
        &state.logger,
        &filter,
        &catalog.weapons,
        &catalog.attributes,
    )
    .await?;
    state.logger.info(
        "riven",
        format!(
            "Riven search returned {} listing(s) from {} fetched ({} warning(s))",
            resp.listings.len(),
            resp.total_fetched,
            resp.warnings.len()
        ),
    );
    Ok(resp)
}

#[tauri::command]
pub async fn get_riven_snipers(
    state: State<'_, AppState>,
) -> Result<RivenSniperSnapshot, AppError> {
    Ok(state.riven_sniper.snapshot().await)
}

#[tauri::command]
pub async fn save_riven_sniper(
    state: State<'_, AppState>,
    config: RivenSniperConfig,
) -> Result<RivenSniperSnapshot, AppError> {
    let catalog = load_or_fetch_riven_catalog(&state, false).await?;
    validate_filter(&config.filter, &catalog.weapons, &catalog.attributes)
        .map_err(AppError::Validation)?;
    let snap = state.riven_sniper.save_config(config).await?;
    Ok(snap)
}

#[tauri::command]
pub async fn toggle_riven_sniper(
    state: State<'_, AppState>,
    id: String,
    enabled: bool,
) -> Result<RivenSniperSnapshot, AppError> {
    state.riven_sniper.toggle_config(&id, enabled).await
}

#[tauri::command]
pub async fn delete_riven_sniper(
    state: State<'_, AppState>,
    id: String,
) -> Result<RivenSniperSnapshot, AppError> {
    state.riven_sniper.delete_config(&id).await
}

#[tauri::command]
pub async fn scan_riven_sniper_now(
    state: State<'_, AppState>,
    id: String,
) -> Result<RivenSniperSnapshot, AppError> {
    state.riven_sniper.scan_now(&id).await
}

#[tauri::command]
pub async fn clear_riven_sniper_hits(
    state: State<'_, AppState>,
) -> Result<RivenSniperSnapshot, AppError> {
    state.riven_sniper.clear_hits().await
}

fn validate_external_url(raw: &str) -> Result<reqwest::Url, AppError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::Validation("URL cannot be empty".to_string()));
    }
    if trimmed.chars().any(|c| c.is_control() || c == '"') {
        return Err(AppError::Validation("URL contains invalid characters".to_string()));
    }
    let parsed = reqwest::Url::parse(trimmed)
        .map_err(|_| AppError::Validation("Invalid URL".to_string()))?;
    if parsed.scheme() != "https" {
        return Err(AppError::Validation(
            "Only https:// URLs are allowed".to_string(),
        ));
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err(AppError::Validation(
            "URL must not contain credentials".to_string(),
        ));
    }
    let host = parsed
        .host_str()
        .map(|h| h.to_ascii_lowercase())
        .unwrap_or_default();
    if host != "warframe.market" && host != "riven.market" && host != "github.com" {
        return Err(AppError::Validation(
            "Only warframe.market, riven.market, and github.com URLs are allowed".to_string(),
        ));
    }
    Ok(parsed)
}

#[tauri::command]
pub async fn open_external_url(url: String) -> Result<(), AppError> {
    let parsed = validate_external_url(&url)?;
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", parsed.as_str()])
            .spawn()
            .map_err(|e| AppError::Internal(format!("Failed to open URL: {e}")))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = parsed;
        return Err(AppError::Internal(
            "External URL launching is only supported on Windows".to_string(),
        ));
    }
    Ok(())
}

#[tauri::command]
pub async fn get_update_settings(state: State<'_, AppState>) -> Result<UpdateSettings, AppError> {
    Ok(state.updater.get_settings().await)
}

#[tauri::command]
pub async fn save_update_settings(
    state: State<'_, AppState>,
    settings: UpdateSettings,
) -> Result<UpdateSettings, AppError> {
    storage::save_update_settings(&state.data_dir, &settings)?;
    let updated = state.updater.set_settings(settings).await;
    state.logger.info(
        "updater",
        format!(
            "Update settings saved (auto_check={}, include_dev={})",
            updated.auto_check_enabled, updated.include_dev_builds
        ),
    );
    Ok(updated)
}

#[tauri::command]
pub async fn check_for_update(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<UpdateCheckResult, AppError> {
    let proxy = state.proxy_settings.read().await.clone();
    state
        .updater
        .check_for_update(&app, &proxy, &state.logger)
        .await
}

#[tauri::command]
pub async fn install_update(app: AppHandle, state: State<'_, AppState>) -> Result<(), AppError> {
    state.updater.install_update(&app, &state).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validate_external_url_allows_known_https_hosts() {
        let valid_urls = [
            "https://warframe.market/items/blind_rage",
            "https://riven.market/list/PC/Torid",
            "https://github.com/ak1m1tsu/warframe-market-helper",
            "HTTPS://GITHUB.COM/ak1m1tsu/warframe-market-helper",
        ];

        for url in valid_urls {
            let parsed = validate_external_url(url);
            assert!(parsed.is_ok(), "Expected URL to be allowed: {url}");
        }
    }

    #[test]
    fn validate_external_url_rejects_disallowed_and_malformed_urls() {
        let invalid_urls = [
            "",
            "   ",
            "http://github.com/ak1m1tsu/warframe-market-helper",
            "https://user:pass@github.com/ak1m1tsu/warframe-market-helper",
            "https://github.com/ak1m1tsu/\"bad",
            "https://example.com",
            "https://github.com.evil.com/ak1m1tsu/warframe-market-helper",
        ];

        for url in invalid_urls {
            let result = validate_external_url(url);
            assert!(
                matches!(result, Err(AppError::Validation(_))),
                "Expected validation error for URL: {url}"
            );
        }
    }
}
