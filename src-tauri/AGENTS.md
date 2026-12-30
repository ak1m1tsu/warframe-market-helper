# src-tauri/AGENTS.md — Backend (Rust + Tauri v2)

## File Map
- `src/lib.rs`: Tauri setup, `AppState` init, close-to-tray hook, `invoke_handler` command registration.
- `src/commands.rs`: IPC commands (auth, status, items, favorites, orders CRUD, Riven market/sniper, image cache, UI settings, logs, WS reconnect, proxy settings, Discord webhook settings/test, updater settings/check/download-and-install).
- `src/updater.rs`: `UpdaterManager` (`tauri-plugin-updater` integration, dual-channel `stable` + rolling `dev-channel` manifest selection, proxy-aware update checks/downloads emitting `wfm:update-progress`, sets `is_exiting` before NSIS install so close-to-tray never blocks installer).
- `src/discord.rs`: `DiscordNotifier` (webhook URL/mention validation, redaction, rich embed builders, proxy-aware HTTP client with `429` retry, background queue, debounced WS outage/recovery alerts, deduplicated auth-expired alert).
- `src/state.rs`: `AppState` (`http`, `ws`, `discord`, `updater`, `logger`, `data_dir`, `items_cache`, `favorites`, `my_orders`, `proxy_settings`, `session`, `is_exiting`).
- `src/storage.rs`: Persistence in `app_data_dir()` (`device_id.txt`, `items_cache.json` [24h TTL], `favorites.json`, `ui_settings.json`, `proxy_settings.json`, `discord_settings.json`, `update_settings.json`, `image_cache/`) + Windows Credential Manager (`keyring` service `warframe-market-helper`, users `wfm-jwt` and `discord-webhook-url`).
- `src/logger.rs`: 500-entry ring buffer `AppLogger` emitting `wfm:app-log`.
- `src/tray.rs`: System tray icon and status/quit menu.
- `src/error.rs`: `AppError` enum serialized as `{ code, message }`.
- `src/wfm/http.rs`: `WfmHttpClient` for `https://api.warframe.market` (v2 REST + v1 `/v1/auth/signin`) and `https://warframe.market/static/assets/` (max 5 MiB, 6 concurrent, path-traversal sanitized). Uses `Arc<std::sync::RwLock<HttpClients>>` so `apply_proxy` builds before swapping atomically.
- `src/wfm/ws.rs`: `WsManager` for `wss://ws.warframe.market/socket` (requires `Origin: https://warframe.market`), HTTP `CONNECT` proxy tunneling, `validate_and_normalize_proxy_url` (accepts `http://`, `https://`, bare `host:port`; rejects `socks5://`; redacts creds to `host:port`), `WsCommand::SetProxy` / `SetStatus` / `Reconnect`.
- `src/wfm/models.rs`: All serde structs (`#[serde(rename_all = "camelCase")]`), `ProxyMode` / `ProxySettings`, order/item/user models.
- `src/wfm/rate_limit.rs`: Async `RateLimiter` (`DEFAULT_MIN_INTERVAL = 340ms`, <= 3 req/s).
- `tauri.conf.json`, `tauri.release.conf.json`, `capabilities/default.json`: Window defaults, updater `pubkey`, release `createUpdaterArtifacts: true` overlay, and plugin permissions (clipboard only; updater runs from Rust, so no frontend updater permission is needed).

## Backend Gotchas
- Keep `#[serde(skip_serializing_if = "Option::is_none")]` on all optional fields in `models.rs`; omitting it leaks `null` into TS and WFM API payloads.
- In `ws.rs`, pass `ProxySettings` by value into `connect_ws_stream` (avoid borrowing `current_proxy` across `tokio::select!`). Never abort an in-flight handshake when `SetStatus` arrives — apply status after auth completes.
- Never log raw proxy URLs, userinfo, or JWTs; log only `mode` + redacted `host:port`.
- Run backend checks via the root `Makefile` (`make test-rust`, `make clippy`, `make build`); all three require unsandboxed execution on Windows for MSVC `link.exe`.
