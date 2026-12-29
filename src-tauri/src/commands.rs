use chrono::Utc;
use tauri::{AppHandle, Emitter, State};

use crate::error::AppError;
use crate::state::{handle_auth_expired, AppState};
use crate::storage;
use crate::tray;
use crate::wfm::http::{compute_market_check, normalize_token};
use crate::wfm::models::{
    AuthSessionInfo, CreateOrderRequest, ItemsCache, ItemsResponse, MarketCheckResult, Order,
    OrderWithUser, Transaction, UpdateOrderRequest, UserStatus,
};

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

    let user = state.http.get_me(&token).await?;
    storage::save_token(&token)?;

    *state.token.write().await = Some(token.clone());
    *state.user.write().await = Some(user.clone());
    *state.status.write().await = UserStatus::Invisible;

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

            let _ = storage::save_token(&token);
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
            handle_auth_expired(&app, &state).await;
            Ok(unauthenticated_session(&state).await)
        }
        Err(err) => Err(err),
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
    let raw_token = state
        .http
        .signin_v1(email.trim(), &password, &device_id)
        .await?;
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
    let _ = storage::clear_token();
    state.ws.disconnect();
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
                return Ok(ItemsResponse {
                    items: cache.items.clone(),
                    fetched_at_unix: cache.fetched_at_unix,
                    from_cache: true,
                });
            }
        }
    }

    let items = state.http.get_items().await?;
    let cache = ItemsCache {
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
    state.http.get_item_orders(&slug).await
}

#[tauri::command]
pub async fn get_my_orders(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<Order>, AppError> {
    let token = require_token(&state).await?;
    map_auth_error(&app, &state, state.http.get_my_orders(&token).await).await
}

#[tauri::command]
pub async fn create_order(
    app: AppHandle,
    state: State<'_, AppState>,
    req: CreateOrderRequest,
) -> Result<Order, AppError> {
    let token = require_token(&state).await?;
    map_auth_error(&app, &state, state.http.create_order(&token, &req).await).await
}

#[tauri::command]
pub async fn update_order(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    req: UpdateOrderRequest,
) -> Result<Order, AppError> {
    let token = require_token(&state).await?;
    map_auth_error(
        &app,
        &state,
        state.http.update_order(&token, &id, &req).await,
    )
    .await
}

#[tauri::command]
pub async fn close_order(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
    quantity: u32,
) -> Result<Transaction, AppError> {
    let token = require_token(&state).await?;
    map_auth_error(
        &app,
        &state,
        state.http.close_order(&token, &id, quantity).await,
    )
    .await
}

#[tauri::command]
pub async fn delete_order(
    app: AppHandle,
    state: State<'_, AppState>,
    id: String,
) -> Result<(), AppError> {
    let token = require_token(&state).await?;
    map_auth_error(&app, &state, state.http.delete_order(&token, &id).await).await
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

    Ok(compute_market_check(
        my_order,
        &all_orders,
        my_user_id.as_deref(),
    ))
}
