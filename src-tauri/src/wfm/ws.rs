use std::fmt;
use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::handshake::client::Request;
use tokio_tungstenite::tungstenite::http::HeaderValue;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::{MaybeTlsStream, WebSocketStream};
use uuid::Uuid;

use crate::logger::AppLogger;
use crate::state::AppState;
use crate::wfm::models::{ProxyMode, ProxySettings, UserStatus, WsConnectionState};

pub const WFM_WS_URL: &str = "wss://ws.warframe.market/socket";
pub const WFM_WS_HOST: &str = "ws.warframe.market";
pub const WFM_WS_PORT: u16 = 443;
pub const WFM_ORIGIN: &str = "https://warframe.market";
pub const USER_AGENT: &str = "WarframeMarketHelper/0.1.0 (+local-desktop-app)";

const PROXY_CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const WS_HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_CONNECT_RESPONSE_BYTES: usize = 8192;

#[derive(Clone, PartialEq, Eq)]
struct ProxyConfig {
    host: String,
    port: u16,
    /// Pre-encoded base64 `user:pass`; never log or expose in `Debug`.
    basic_auth: Option<String>,
}

impl fmt::Debug for ProxyConfig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("ProxyConfig")
            .field("host", &self.host)
            .field("port", &self.port)
            .field("basic_auth", &self.basic_auth.as_ref().map(|_| "<redacted>"))
            .finish()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WsMessage {
    pub route: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub payload: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ref_id: Option<String>,
}

pub fn parse_route(text: &str) -> Option<WsMessage> {
    serde_json::from_str(text).ok()
}

pub fn make_msg_id() -> String {
    let raw = Uuid::new_v4().simple().to_string();
    raw[..11].to_string()
}

fn base64_encode(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    let mut i = 0;
    while i < input.len() {
        let b0 = input[i];
        let b1 = if i + 1 < input.len() { input[i + 1] } else { 0 };
        let b2 = if i + 2 < input.len() { input[i + 2] } else { 0 };

        out.push(TABLE[(b0 >> 2) as usize] as char);
        out.push(TABLE[(((b0 & 0x03) << 4) | (b1 >> 4)) as usize] as char);
        if i + 1 < input.len() {
            out.push(TABLE[(((b1 & 0x0f) << 2) | (b2 >> 6)) as usize] as char);
        } else {
            out.push('=');
        }
        if i + 2 < input.len() {
            out.push(TABLE[(b2 & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        i += 3;
    }
    out
}

fn should_bypass_proxy(host: &str, no_proxy: &str) -> bool {
    let target = host.trim().to_ascii_lowercase();
    let is_local = target == "localhost"
        || target == "127.0.0.1"
        || target == "::1"
        || !target.contains('.');

    for raw in no_proxy.split([',', ';']) {
        let entry = raw.trim().to_ascii_lowercase();
        if entry.is_empty() {
            continue;
        }
        if entry == "*" {
            return true;
        }
        if entry == "<local>" {
            if is_local {
                return true;
            }
            continue;
        }

        // Strip optional :port suffix (skip IPv6 bracketed forms for simplicity).
        let entry_host = if entry.starts_with('[') {
            entry.as_str()
        } else if let Some((h, _p)) = entry.rsplit_once(':') {
            h
        } else {
            entry.as_str()
        };

        if let Some(stripped) = entry_host.strip_prefix("*.") {
            if target == stripped || target.ends_with(&format!(".{stripped}")) {
                return true;
            }
        } else if let Some(stripped) = entry_host.strip_prefix('.') {
            if target == stripped || target.ends_with(entry_host) {
                return true;
            }
        } else if target == entry_host {
            return true;
        }
    }
    false
}

fn parse_host_port(authority: &str, default_port: u16) -> Option<(String, u16)> {
    let trimmed = authority.trim();
    if trimmed.is_empty() {
        return None;
    }

    if let Some(rest) = trimmed.strip_prefix('[') {
        let (ipv6, after) = rest.split_once(']')?;
        if ipv6.is_empty() {
            return None;
        }
        if after.is_empty() {
            return Some((ipv6.to_string(), default_port));
        }
        let port_str = after.strip_prefix(':')?;
        let port = port_str.parse::<u16>().ok()?;
        return Some((ipv6.to_string(), port));
    }

    if let Some((host, port_str)) = trimmed.rsplit_once(':') {
        if host.is_empty() || host.contains(':') {
            return None;
        }
        let port = port_str.parse::<u16>().ok()?;
        Some((host.to_string(), port))
    } else {
        Some((trimmed.to_string(), default_port))
    }
}

fn parse_proxy_url(raw: &str) -> Result<Option<ProxyConfig>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let (default_port, rest) = if let Some((scheme, after)) = trimmed.split_once("://") {
        let scheme_lc = scheme.to_ascii_lowercase();
        match scheme_lc.as_str() {
            "http" => (8080, after),
            "https" => (443, after),
            other => {
                return Err(format!("Unsupported proxy scheme '{other}://' for WebSocket"));
            }
        }
    } else {
        (8080, trimmed)
    };

    let authority = rest.split('/').next().unwrap_or("").trim();
    if authority.is_empty() {
        return Ok(None);
    }

    let (basic_auth, host_port) = if let Some((userinfo, hp)) = authority.rsplit_once('@') {
        let encoded = if userinfo.is_empty() {
            None
        } else {
            Some(base64_encode(userinfo.as_bytes()))
        };
        (encoded, hp)
    } else {
        (None, authority)
    };

    let Some((host, port)) = parse_host_port(host_port, default_port) else {
        return Err("Invalid proxy host or port format".to_string());
    };

    Ok(Some(ProxyConfig {
        host,
        port,
        basic_auth,
    }))
}

/// Validate a custom HTTP/HTTPS proxy URL and return `(normalized_url, redacted_host_port)`.
/// Accepts bare `host:port` (normalized to `http://host:port`), `http://`, and `https://`.
/// Never includes credentials in `redacted_host_port`.
pub fn validate_and_normalize_proxy_url(raw: &str) -> Result<(String, String), String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Proxy URL cannot be empty".to_string());
    }
    let cfg = parse_proxy_url(trimmed)?
        .ok_or_else(|| "Proxy URL cannot be empty".to_string())?;
    let normalized = if trimmed.contains("://") {
        trimmed.to_string()
    } else {
        format!("http://{trimmed}")
    };
    let redacted = format!("{}:{}", cfg.host, cfg.port);
    Ok((normalized, redacted))
}

fn parse_windows_proxy_server(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    if !trimmed.contains('=') {
        return Some(trimmed.to_string());
    }

    let mut http_entry: Option<String> = None;
    let mut https_entry: Option<String> = None;

    for part in trimmed.split(';') {
        let part = part.trim();
        let Some((scheme, addr)) = part.split_once('=') else {
            continue;
        };
        let addr = addr.trim();
        if addr.is_empty() {
            continue;
        }
        match scheme.trim().to_ascii_lowercase().as_str() {
            "https" => https_entry = Some(addr.to_string()),
            "http" => http_entry = Some(addr.to_string()),
            _ => {}
        }
    }

    https_entry.or(http_entry)
}

#[cfg(windows)]
fn read_windows_system_proxy(target_host: &str) -> (Option<ProxyConfig>, Option<String>) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let output = std::process::Command::new("reg")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings",
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let Ok(output) = output else {
        return (None, None);
    };
    if !output.status.success() {
        return (None, None);
    }

    let text = String::from_utf8_lossy(&output.stdout);
    let mut proxy_enabled = false;
    let mut proxy_server: Option<String> = None;
    let mut proxy_override: Option<String> = None;

    for line in text.lines() {
        let trimmed = line.trim();
        let mut parts = trimmed.split_whitespace();
        let Some(name) = parts.next() else { continue };
        let Some(_reg_type) = parts.next() else { continue };
        let value: String = parts.collect::<Vec<_>>().join(" ");
        match name {
            "ProxyEnable" => {
                proxy_enabled = value.trim().eq_ignore_ascii_case("0x1") || value.trim() == "1";
            }
            "ProxyServer" => {
                if !value.trim().is_empty() {
                    proxy_server = Some(value.trim().to_string());
                }
            }
            "ProxyOverride" => {
                if !value.trim().is_empty() {
                    proxy_override = Some(value.trim().to_string());
                }
            }
            _ => {}
        }
    }

    if !proxy_enabled {
        return (None, None);
    }
    if let Some(ov) = proxy_override {
        if should_bypass_proxy(target_host, &ov) {
            return (None, None);
        }
    }
    let Some(server_raw) = proxy_server else {
        return (None, None);
    };
    let Some(chosen) = parse_windows_proxy_server(&server_raw) else {
        return (
            None,
            Some("Windows system proxy is enabled, but no HTTP/HTTPS entry was found".to_string()),
        );
    };

    match parse_proxy_url(&chosen) {
        Ok(cfg) => (cfg, None),
        Err(warn) => (None, Some(warn)),
    }
}

#[cfg(not(windows))]
fn read_windows_system_proxy(_target_host: &str) -> (Option<ProxyConfig>, Option<String>) {
    (None, None)
}

async fn resolve_ws_proxy(
    target_host: &'static str,
    proxy_settings: &ProxySettings,
) -> Result<(Option<ProxyConfig>, Option<String>), String> {
    match proxy_settings.mode {
        ProxyMode::Direct => return Ok((None, None)),
        ProxyMode::Custom => {
            let trimmed = proxy_settings.url.trim();
            if trimmed.is_empty() {
                return Err("Custom proxy URL is empty".to_string());
            }
            let cfg = parse_proxy_url(trimmed)?
                .ok_or_else(|| "Custom proxy URL is empty".to_string())?;
            return Ok((Some(cfg), None));
        }
        ProxyMode::System => {}
    }

    for var in ["NO_PROXY", "no_proxy"] {
        if let Ok(val) = std::env::var(var) {
            if !val.trim().is_empty() && should_bypass_proxy(target_host, &val) {
                return Ok((None, None));
            }
        }
    }

    let mut warning: Option<String> = None;
    for var in [
        "HTTPS_PROXY",
        "https_proxy",
        "ALL_PROXY",
        "all_proxy",
        "HTTP_PROXY",
        "http_proxy",
    ] {
        if let Ok(val) = std::env::var(var) {
            let trimmed = val.trim();
            if trimmed.is_empty() {
                continue;
            }
            match parse_proxy_url(trimmed) {
                Ok(Some(cfg)) => return Ok((Some(cfg), None)),
                Ok(None) => {}
                Err(err) => {
                    warning = Some(format!("{var}: {err}"));
                }
            }
        }
    }

    let (sys_cfg, sys_warn) =
        tokio::task::spawn_blocking(move || read_windows_system_proxy(target_host))
            .await
            .unwrap_or((None, None));
    if sys_cfg.is_some() {
        return Ok((sys_cfg, None));
    }

    Ok((None, sys_warn.or(warning)))
}

async fn connect_ws_stream(
    request: Request,
    proxy_settings: ProxySettings,
    logger: &AppLogger,
) -> Result<WebSocketStream<MaybeTlsStream<TcpStream>>, String> {
    let (proxy_opt, proxy_warning) = resolve_ws_proxy(WFM_WS_HOST, &proxy_settings).await?;
    if let Some(warn) = proxy_warning {
        logger.warn("ws", warn);
    }

    if let Some(proxy) = proxy_opt {
        logger.info(
            "ws",
            format!("Connecting to {WFM_WS_HOST}:{WFM_WS_PORT} via proxy {}:{}", proxy.host, proxy.port),
        );

        let mut tcp = tokio::time::timeout(
            PROXY_CONNECT_TIMEOUT,
            TcpStream::connect((proxy.host.as_str(), proxy.port)),
        )
        .await
        .map_err(|_| format!("Proxy TCP connect timed out ({}:{})", proxy.host, proxy.port))?
        .map_err(|e| format!("Proxy TCP connect failed ({}:{}): {e}", proxy.host, proxy.port))?;

        let mut req_text = format!(
            "CONNECT {WFM_WS_HOST}:{WFM_WS_PORT} HTTP/1.1\r\n\
             Host: {WFM_WS_HOST}:{WFM_WS_PORT}\r\n\
             User-Agent: {USER_AGENT}\r\n\
             Proxy-Connection: Keep-Alive\r\n"
        );
        if let Some(auth) = &proxy.basic_auth {
            req_text.push_str(&format!("Proxy-Authorization: Basic {auth}\r\n"));
        }
        req_text.push_str("\r\n");

        tokio::time::timeout(PROXY_CONNECT_TIMEOUT, tcp.write_all(req_text.as_bytes()))
            .await
            .map_err(|_| "Timed out sending HTTP CONNECT to proxy".to_string())?
            .map_err(|e| format!("Failed sending HTTP CONNECT to proxy: {e}"))?;

        // Read 1 byte at a time so no buffered TLS handshake bytes are lost.
        let mut resp_buf = Vec::with_capacity(256);
        tokio::time::timeout(PROXY_CONNECT_TIMEOUT, async {
            let mut byte = [0u8; 1];
            loop {
                if resp_buf.len() >= MAX_CONNECT_RESPONSE_BYTES {
                    return Err("Proxy HTTP CONNECT response exceeded 8192 bytes".to_string());
                }
                let n = tcp
                    .read(&mut byte)
                    .await
                    .map_err(|e| format!("Failed reading proxy CONNECT response: {e}"))?;
                if n == 0 {
                    return Err("Proxy closed connection during HTTP CONNECT".to_string());
                }
                resp_buf.push(byte[0]);
                if resp_buf.ends_with(b"\r\n\r\n") {
                    return Ok(());
                }
            }
        })
        .await
        .map_err(|_| "Timed out waiting for proxy HTTP CONNECT response".to_string())??;

        let resp_str = String::from_utf8_lossy(&resp_buf);
        let status_line = resp_str.lines().next().unwrap_or("").trim();
        if !(status_line.starts_with("HTTP/1.1 200") || status_line.starts_with("HTTP/1.0 200")) {
            return Err(format!("Proxy CONNECT rejected: {status_line}"));
        }

        let (stream, _) = tokio::time::timeout(
            WS_HANDSHAKE_TIMEOUT,
            tokio_tungstenite::client_async_tls_with_config(request, tcp, None, None),
        )
        .await
        .map_err(|_| "WebSocket TLS handshake via proxy timed out".to_string())?
        .map_err(|e| format!("WebSocket handshake via proxy failed: {e}"))?;

        Ok(stream)
    } else {
        logger.info("ws", format!("Connecting directly to {WFM_WS_URL}"));
        let (stream, _) = tokio::time::timeout(
            WS_HANDSHAKE_TIMEOUT,
            tokio_tungstenite::connect_async(request),
        )
        .await
        .map_err(|_| "WebSocket connection timed out".to_string())?
        .map_err(|e| format!("WebSocket connection failed: {e}"))?;

        Ok(stream)
    }
}

#[derive(Debug)]
pub enum WsCommand {
    Connect { token: String },
    Reconnect,
    SetStatus(UserStatus),
    SetProxy(ProxySettings),
    Disconnect,
    Shutdown(oneshot::Sender<()>),
}

#[derive(Clone)]
pub struct WsManager {
    tx: mpsc::UnboundedSender<WsCommand>,
}

impl WsManager {
    pub fn spawn(app: AppHandle, logger: AppLogger, initial_proxy: ProxySettings) -> Self {
        let (tx, rx) = mpsc::unbounded_channel();
        tauri::async_runtime::spawn(ws_worker(app, logger, initial_proxy, rx));
        Self { tx }
    }

    pub fn connect(&self, token: String) {
        let _ = self.tx.send(WsCommand::Connect { token });
    }

    pub fn reconnect(&self) {
        let _ = self.tx.send(WsCommand::Reconnect);
    }

    pub fn set_status(&self, status: UserStatus) {
        let _ = self.tx.send(WsCommand::SetStatus(status));
    }

    pub fn set_proxy(&self, proxy: ProxySettings) {
        let _ = self.tx.send(WsCommand::SetProxy(proxy));
    }

    pub fn disconnect(&self) {
        let _ = self.tx.send(WsCommand::Disconnect);
    }

    pub async fn shutdown(&self) {
        let (tx, rx) = oneshot::channel();
        if self.tx.send(WsCommand::Shutdown(tx)).is_err() {
            return;
        }
        let _ = tokio::time::timeout(Duration::from_secs(2), rx).await;
    }
}

async fn emit_ws_state(app: &AppHandle, logger: &AppLogger, ws_state: WsConnectionState) {
    match &ws_state {
        WsConnectionState::Disconnected => logger.debug("ws", "State -> disconnected"),
        WsConnectionState::Connecting => logger.debug("ws", "State -> connecting"),
        WsConnectionState::Authenticating => logger.debug("ws", "State -> authenticating"),
        WsConnectionState::Connected => logger.info("ws", "State -> connected"),
        WsConnectionState::Error { message } => {
            logger.error("ws", format!("State -> error: {message}"));
        }
    }
    if let Some(state) = app.try_state::<AppState>() {
        *state.ws_state.write().await = ws_state.clone();
    }
    let _ = app.emit("wfm:ws-state", ws_state);
}

fn build_ws_request() -> Result<Request, String> {
    let mut request = WFM_WS_URL
        .into_client_request()
        .map_err(|e| format!("Invalid WebSocket URL: {e}"))?;
    let headers = request.headers_mut();
    headers.insert("Sec-WebSocket-Protocol", HeaderValue::from_static("wfm"));
    headers.insert("Origin", HeaderValue::from_static(WFM_ORIGIN));
    headers.insert("User-Agent", HeaderValue::from_static(USER_AGENT));
    Ok(request)
}

fn make_auth_signin_msg(token: &str) -> WsMessage {
    WsMessage {
        route: "@wfm|cmd/auth/signIn".to_string(),
        payload: Some(json!({ "token": token })),
        id: Some(make_msg_id()),
        ref_id: None,
    }
}

fn make_auth_signout_msg() -> WsMessage {
    WsMessage {
        route: "@wfm|cmd/auth/signOut".to_string(),
        payload: None,
        id: Some(make_msg_id()),
        ref_id: None,
    }
}

fn make_status_set_msg(status: UserStatus) -> WsMessage {
    WsMessage {
        route: "@wfm|cmd/status/set".to_string(),
        payload: Some(json!({ "status": status.as_str() })),
        id: Some(make_msg_id()),
        ref_id: None,
    }
}

fn extract_error_message(msg: &WsMessage) -> String {
    if let Some(payload) = &msg.payload {
        if let Some(s) = payload.as_str() {
            return s.to_string();
        }
        if let Some(s) = payload.get("message").and_then(|v| v.as_str()) {
            return s.to_string();
        }
        if let Some(s) = payload.get("error").and_then(|v| v.as_str()) {
            return s.to_string();
        }
        return payload.to_string();
    }
    "WebSocket authentication error".to_string()
}

async fn send_ws_json<S>(ws_write: &mut S, msg: &WsMessage) -> Result<(), ()>
where
    S: SinkExt<Message> + Unpin,
{
    let text = serde_json::to_string(msg).map_err(|_| ())?;
    ws_write.send(Message::Text(text.into())).await.map_err(|_| ())
}

fn describe_proxy_mode(proxy: &ProxySettings) -> String {
    match proxy.mode {
        ProxyMode::System => "system".to_string(),
        ProxyMode::Direct => "direct".to_string(),
        ProxyMode::Custom => match validate_and_normalize_proxy_url(&proxy.url) {
            Ok((_norm, redacted)) => format!("custom ({redacted})"),
            Err(_) => "custom (invalid)".to_string(),
        },
    }
}

async fn ws_worker(
    app: AppHandle,
    logger: AppLogger,
    initial_proxy: ProxySettings,
    mut cmd_rx: mpsc::UnboundedReceiver<WsCommand>,
) {
    let mut current_token: Option<String> = None;
    let mut desired_status = UserStatus::Invisible;
    let mut current_proxy = initial_proxy;
    let mut backoff_secs: u64 = 1;

    loop {
        let Some(token) = current_token.clone() else {
            match cmd_rx.recv().await {
                Some(WsCommand::Connect { token }) => {
                    current_token = Some(token);
                    backoff_secs = 1;
                }
                Some(WsCommand::Reconnect) => {
                    logger.warn("ws", "Manual reconnect ignored (not signed in)");
                }
                Some(WsCommand::SetStatus(status)) => {
                    desired_status = status;
                }
                Some(WsCommand::SetProxy(proxy)) => {
                    logger.info(
                        "ws",
                        format!("Proxy updated to {}", describe_proxy_mode(&proxy)),
                    );
                    current_proxy = proxy;
                }
                Some(WsCommand::Disconnect) => {
                    if let Some(state) = app.try_state::<AppState>() {
                        state.discord.on_ws_intentional_disconnect().await;
                    }
                    emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
                }
                Some(WsCommand::Shutdown(tx)) => {
                    if let Some(state) = app.try_state::<AppState>() {
                        state.discord.on_ws_intentional_disconnect().await;
                    }
                    emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
                    let _ = tx.send(());
                    break;
                }
                None => break,
            }
            continue;
        };

        emit_ws_state(&app, &logger, WsConnectionState::Connecting).await;

        let request = match build_ws_request() {
            Ok(req) => req,
            Err(message) => {
                current_token = None;
                emit_ws_state(&app, &logger, WsConnectionState::Error { message }).await;
                continue;
            }
        };

        let mut reconnect_immediately = false;
        let connect_result = {
            let connect_fut = connect_ws_stream(request, current_proxy.clone(), &logger);
            tokio::pin!(connect_fut);

            loop {
                tokio::select! {
                    res = &mut connect_fut => break Some(res),
                    cmd = cmd_rx.recv() => {
                        match cmd {
                            Some(WsCommand::Connect { token: new_token }) => {
                                current_token = Some(new_token);
                                backoff_secs = 1;
                                reconnect_immediately = true;
                                break None;
                            }
                            Some(WsCommand::Reconnect) => {
                                logger.info("ws", "Manual reconnect requested during handshake");
                                backoff_secs = 1;
                                reconnect_immediately = true;
                                break None;
                            }
                            Some(WsCommand::SetStatus(status)) => {
                                desired_status = status;
                                logger.debug(
                                    "ws",
                                    format!("Queued status '{}' while connecting", status.as_str()),
                                );
                            }
                            Some(WsCommand::SetProxy(proxy)) => {
                                logger.info(
                                    "ws",
                                    format!(
                                        "Proxy updated to {} during handshake; reconnecting",
                                        describe_proxy_mode(&proxy)
                                    ),
                                );
                                current_proxy = proxy;
                                backoff_secs = 1;
                                reconnect_immediately = true;
                                break None;
                            }
                            Some(WsCommand::Disconnect) => {
                                current_token = None;
                                if let Some(state) = app.try_state::<AppState>() {
                                    state.discord.on_ws_intentional_disconnect().await;
                                }
                                emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
                                break None;
                            }
                            Some(WsCommand::Shutdown(tx)) => {
                                if let Some(state) = app.try_state::<AppState>() {
                                    state.discord.on_ws_intentional_disconnect().await;
                                }
                                emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
                                let _ = tx.send(());
                                return;
                            }
                            None => return,
                        }
                    }
                }
            }
        };

        let Some(connect_result) = connect_result else {
            if reconnect_immediately {
                continue;
            }
            continue;
        };

        let ws_stream = match connect_result {
            Ok(stream) => stream,
            Err(message) => {
                if let Some(state) = app.try_state::<AppState>() {
                    state
                        .discord
                        .on_ws_unexpected_drop(app.clone(), message.clone())
                        .await;
                }
                emit_ws_state(&app, &logger, WsConnectionState::Error { message }).await;
                if wait_backoff(
                    &mut cmd_rx,
                    &mut current_token,
                    &mut desired_status,
                    &mut current_proxy,
                    &mut backoff_secs,
                    &app,
                    &logger,
                )
                .await
                {
                    break;
                }
                continue;
            }
        };

        backoff_secs = 1;
        let (mut ws_write, mut ws_read) = ws_stream.split();
        let mut authenticated = false;
        let mut auth_failed = false;
        let mut drop_reason = "WebSocket connection closed unexpectedly".to_string();

        emit_ws_state(&app, &logger, WsConnectionState::Authenticating).await;
        logger.debug("ws", "Sending @wfm|cmd/auth/signIn (token redacted)");

        let signin_msg = make_auth_signin_msg(&token);
        if send_ws_json(&mut ws_write, &signin_msg).await.is_err() {
            logger.warn("ws", "Failed sending @wfm|cmd/auth/signIn");
            if let Some(state) = app.try_state::<AppState>() {
                state
                    .discord
                    .on_ws_unexpected_drop(
                        app.clone(),
                        "Failed sending authentication frame".to_string(),
                    )
                    .await;
            }
            emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
            if wait_backoff(
                &mut cmd_rx,
                &mut current_token,
                &mut desired_status,
                &mut current_proxy,
                &mut backoff_secs,
                &app,
                &logger,
            )
            .await
            {
                break;
            }
            continue;
        }

        loop {
            tokio::select! {
                incoming = ws_read.next() => {
                    match incoming {
                        Some(Ok(Message::Text(text))) => {
                            let Some(msg) = parse_route(&text) else {
                                logger.debug("ws", "Received non-JSON text frame");
                                continue;
                            };

                            match msg.route.as_str() {
                                "@wfm|cmd/auth/signIn:ok" => {
                                    authenticated = true;
                                    logger.info("ws", "Received @wfm|cmd/auth/signIn:ok");
                                    if let Some(state) = app.try_state::<AppState>() {
                                        let ingame_name = state
                                            .user
                                            .read()
                                            .await
                                            .as_ref()
                                            .map(|u| u.ingame_name.clone());
                                        state
                                            .discord
                                            .on_ws_connected(desired_status, ingame_name)
                                            .await;
                                    }
                                    emit_ws_state(&app, &logger, WsConnectionState::Connected).await;
                                    logger.debug(
                                        "ws",
                                        format!("Sending @wfm|cmd/status/set ({})", desired_status.as_str()),
                                    );
                                    let status_msg = make_status_set_msg(desired_status);
                                    if send_ws_json(&mut ws_write, &status_msg).await.is_err() {
                                        logger.warn("ws", "Failed sending @wfm|cmd/status/set");
                                        break;
                                    }
                                }
                                "@wfm|cmd/status/set:ok" => {
                                    logger.info(
                                        "ws",
                                        format!("Received @wfm|cmd/status/set:ok ({})", desired_status.as_str()),
                                    );
                                    let mut is_auth = true;
                                    if let Some(state) = app.try_state::<AppState>() {
                                        *state.status.write().await = desired_status;
                                        is_auth = state.token.read().await.is_some();
                                    }
                                    crate::tray::sync_tray_status(&app, desired_status, is_auth);
                                    let _ = app.emit("wfm:status-changed", desired_status);
                                }
                                "@wfm|cmd/auth/signIn:error" | "@wfm|protect/error" => {
                                    let message = extract_error_message(&msg);
                                    logger.error("ws", format!("{}: {message}", msg.route));
                                    current_token = None;
                                    auth_failed = true;
                                    if let Some(state) = app.try_state::<AppState>() {
                                        let ingame_name = state
                                            .user
                                            .read()
                                            .await
                                            .as_ref()
                                            .map(|u| u.ingame_name.clone());
                                        state
                                            .discord
                                            .notify_auth_expired(Some(message.clone()), ingame_name)
                                            .await;
                                    }
                                    emit_ws_state(&app, &logger, WsConnectionState::Error { message }).await;
                                    let _ = app.emit("wfm:auth-expired", ());
                                    let _ = ws_write.send(Message::Close(None)).await;
                                    break;
                                }
                                "@wfm|event/reports/online" => {
                                    logger.debug("ws", "Received @wfm|event/reports/online");
                                }
                                other if other.ends_with(":error") || other.starts_with("@ws:error") => {
                                    let message = extract_error_message(&msg);
                                    logger.error("ws", format!("{other}: {message}"));
                                }
                                other => {
                                    logger.debug("ws", format!("Received route {other}"));
                                }
                            }
                        }
                        Some(Ok(Message::Ping(data))) => {
                            if ws_write.send(Message::Pong(data)).await.is_err() {
                                logger.warn("ws", "Failed sending Pong frame");
                                break;
                            }
                        }
                        Some(Ok(Message::Close(frame))) => {
                            match frame {
                                Some(cf) => {
                                    drop_reason = format!(
                                        "Server closed WebSocket ({:?}: {})",
                                        cf.code, cf.reason
                                    );
                                    logger.warn("ws", drop_reason.clone());
                                }
                                None => {
                                    drop_reason = "Server closed WebSocket".to_string();
                                    logger.warn("ws", drop_reason.clone());
                                }
                            }
                            break;
                        }
                        Some(Err(err)) => {
                            drop_reason = format!("WebSocket read error: {err}");
                            logger.warn("ws", drop_reason.clone());
                            break;
                        }
                        None => {
                            drop_reason = "WebSocket stream ended".to_string();
                            logger.warn("ws", drop_reason.clone());
                            break;
                        }
                        _ => {}
                    }
                }
                cmd = cmd_rx.recv() => {
                    match cmd {
                        Some(WsCommand::Connect { token: new_token }) => {
                            current_token = Some(new_token);
                            backoff_secs = 1;
                            reconnect_immediately = true;
                            let _ = ws_write.send(Message::Close(None)).await;
                            break;
                        }
                        Some(WsCommand::Reconnect) => {
                            logger.info("ws", "Manual reconnect requested");
                            backoff_secs = 1;
                            reconnect_immediately = true;
                            let _ = ws_write.send(Message::Close(None)).await;
                            break;
                        }
                        Some(WsCommand::SetStatus(status)) => {
                            desired_status = status;
                            if authenticated {
                                logger.debug(
                                    "ws",
                                    format!("Sending @wfm|cmd/status/set ({})", status.as_str()),
                                );
                                let status_msg = make_status_set_msg(status);
                                if send_ws_json(&mut ws_write, &status_msg).await.is_err() {
                                    logger.warn("ws", "Failed sending @wfm|cmd/status/set");
                                    break;
                                }
                            } else {
                                logger.debug(
                                    "ws",
                                    format!("Queued status '{}' until authenticated", status.as_str()),
                                );
                            }
                        }
                        Some(WsCommand::SetProxy(proxy)) => {
                            logger.info(
                                "ws",
                                format!(
                                    "Proxy updated to {}; reconnecting",
                                    describe_proxy_mode(&proxy)
                                ),
                            );
                            current_proxy = proxy;
                            backoff_secs = 1;
                            reconnect_immediately = true;
                            let _ = ws_write.send(Message::Close(None)).await;
                            break;
                        }
                        Some(WsCommand::Disconnect) => {
                            logger.info("ws", "Disconnecting WebSocket");
                            current_token = None;
                            if let Some(state) = app.try_state::<AppState>() {
                                state.discord.on_ws_intentional_disconnect().await;
                            }
                            if authenticated {
                                let _ = send_ws_json(&mut ws_write, &make_auth_signout_msg()).await;
                            }
                            let _ = ws_write.send(Message::Close(None)).await;
                            emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
                            break;
                        }
                        Some(WsCommand::Shutdown(tx)) => {
                            logger.info("ws", "Shutting down WebSocket");
                            if let Some(state) = app.try_state::<AppState>() {
                                state.discord.on_ws_intentional_disconnect().await;
                            }
                            if authenticated {
                                let invisible_msg = make_status_set_msg(UserStatus::Invisible);
                                let _ = send_ws_json(&mut ws_write, &invisible_msg).await;
                                let _ = tokio::time::timeout(Duration::from_millis(400), async {
                                    while let Some(Ok(frame)) = ws_read.next().await {
                                        if let Message::Text(text) = frame {
                                            if let Some(parsed) = parse_route(&text) {
                                                if parsed.route == "@wfm|cmd/status/set:ok" {
                                                    break;
                                                }
                                            }
                                        }
                                    }
                                })
                                .await;
                                let _ = send_ws_json(&mut ws_write, &make_auth_signout_msg()).await;
                            }
                            let _ = ws_write.send(Message::Close(None)).await;
                            emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
                            let _ = tx.send(());
                            return;
                        }
                        None => return,
                    }
                }
            }
        }

        if auth_failed || current_token.is_none() || reconnect_immediately {
            continue;
        }

        if let Some(state) = app.try_state::<AppState>() {
            state
                .discord
                .on_ws_unexpected_drop(app.clone(), drop_reason)
                .await;
        }
        emit_ws_state(&app, &logger, WsConnectionState::Disconnected).await;
        if wait_backoff(
            &mut cmd_rx,
            &mut current_token,
            &mut desired_status,
            &mut current_proxy,
            &mut backoff_secs,
            &app,
            &logger,
        )
        .await
        {
            break;
        }
    }
}

/// Sleeps for `backoff_secs` (doubling up to 30s) while remaining responsive to commands.
/// Returns `true` if the worker should terminate.
async fn wait_backoff(
    cmd_rx: &mut mpsc::UnboundedReceiver<WsCommand>,
    current_token: &mut Option<String>,
    desired_status: &mut UserStatus,
    current_proxy: &mut ProxySettings,
    backoff_secs: &mut u64,
    app: &AppHandle,
    logger: &AppLogger,
) -> bool {
    let sleep_secs = *backoff_secs;
    let sleep_dur = Duration::from_secs(sleep_secs);
    *backoff_secs = (*backoff_secs * 2).min(30);
    logger.info("ws", format!("Reconnecting in {sleep_secs}s"));

    tokio::select! {
        _ = tokio::time::sleep(sleep_dur) => false,
        cmd = cmd_rx.recv() => {
            match cmd {
                Some(WsCommand::Connect { token }) => {
                    *current_token = Some(token);
                    *backoff_secs = 1;
                    false
                }
                Some(WsCommand::Reconnect) => {
                    logger.info("ws", "Manual reconnect requested during backoff");
                    *backoff_secs = 1;
                    false
                }
                Some(WsCommand::SetStatus(status)) => {
                    *desired_status = status;
                    false
                }
                Some(WsCommand::SetProxy(proxy)) => {
                    logger.info(
                        "ws",
                        format!(
                            "Proxy updated to {} during backoff; reconnecting",
                            describe_proxy_mode(&proxy)
                        ),
                    );
                    *current_proxy = proxy;
                    *backoff_secs = 1;
                    false
                }
                Some(WsCommand::Disconnect) => {
                    *current_token = None;
                    emit_ws_state(app, logger, WsConnectionState::Disconnected).await;
                    false
                }
                Some(WsCommand::Shutdown(tx)) => {
                    emit_ws_state(app, logger, WsConnectionState::Disconnected).await;
                    let _ = tx.send(());
                    true
                }
                None => true,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ws_message_serializes_camel_case_and_skips_none() {
        let msg = WsMessage {
            route: "@wfm|cmd/status/set".to_string(),
            payload: Some(json!({ "status": "online" })),
            id: None,
            ref_id: Some("abc123def45".to_string()),
        };

        let serialized = serde_json::to_value(&msg).expect("serialize WsMessage");
        assert_eq!(serialized["route"], "@wfm|cmd/status/set");
        assert_eq!(serialized["payload"]["status"], "online");
        assert_eq!(serialized["refId"], "abc123def45");
        assert!(serialized.get("id").is_none());
        assert!(serialized.get("ref_id").is_none());
    }

    #[test]
    fn ws_message_skips_all_none_optional_fields() {
        let msg = WsMessage {
            route: "@wfm|cmd/auth/signOut".to_string(),
            payload: None,
            id: None,
            ref_id: None,
        };

        let serialized = serde_json::to_value(&msg).expect("serialize WsMessage");
        let obj = serialized.as_object().expect("json object");
        assert_eq!(obj.len(), 1);
        assert_eq!(
            obj.get("route").and_then(|v| v.as_str()),
            Some("@wfm|cmd/auth/signOut")
        );
    }

    #[test]
    fn parse_route_handles_ok_message() {
        let raw = r#"{"route":"@wfm|cmd/auth/signIn:ok","id":"11111111111","refId":"22222222222","payload":{"user":"tenno"}}"#;
        let parsed = parse_route(raw).expect("parse ok route");
        assert_eq!(parsed.route, "@wfm|cmd/auth/signIn:ok");
        assert_eq!(parsed.id.as_deref(), Some("11111111111"));
        assert_eq!(parsed.ref_id.as_deref(), Some("22222222222"));
        assert_eq!(parsed.payload.unwrap()["user"], "tenno");
    }

    #[test]
    fn parse_route_handles_error_message() {
        let raw = r#"{"route":"@wfm|cmd/auth/signIn:error","refId":"abc12345678","payload":{"message":"invalid token"}}"#;
        let parsed = parse_route(raw).expect("parse error route");
        assert_eq!(parsed.route, "@wfm|cmd/auth/signIn:error");
        assert_eq!(parsed.ref_id.as_deref(), Some("abc12345678"));
        assert_eq!(extract_error_message(&parsed), "invalid token");
    }

    #[test]
    fn parse_route_handles_protect_error() {
        let raw = r#"{"route":"@wfm|protect/error","payload":"session expired"}"#;
        let parsed = parse_route(raw).expect("parse protect error route");
        assert_eq!(parsed.route, "@wfm|protect/error");
        assert_eq!(extract_error_message(&parsed), "session expired");
    }

    #[test]
    fn base64_encodes_rfc4648_vectors() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"user:pass"), "dXNlcjpwYXNz");
    }

    #[test]
    fn parse_proxy_url_supports_http_bare_and_auth_and_rejects_socks() {
        let bare = parse_proxy_url("127.0.0.1:7890").unwrap().unwrap();
        assert_eq!(bare.host, "127.0.0.1");
        assert_eq!(bare.port, 7890);
        assert!(bare.basic_auth.is_none());

        let with_auth = parse_proxy_url("http://user:pass@proxy.local:3128/")
            .unwrap()
            .unwrap();
        assert_eq!(with_auth.host, "proxy.local");
        assert_eq!(with_auth.port, 3128);
        assert_eq!(with_auth.basic_auth.as_deref(), Some("dXNlcjpwYXNz"));
        assert!(!format!("{with_auth:?}").contains("dXNlcjpwYXNz"));

        assert!(parse_proxy_url("socks5://127.0.0.1:1080").is_err());
    }

    #[test]
    fn validate_and_normalize_proxy_url_handles_variants_and_redacts_creds() {
        let (norm_bare, redacted_bare) = validate_and_normalize_proxy_url("127.0.0.1:7890").unwrap();
        assert_eq!(norm_bare, "http://127.0.0.1:7890");
        assert_eq!(redacted_bare, "127.0.0.1:7890");

        let (norm_http, redacted_http) =
            validate_and_normalize_proxy_url("http://user:secret@proxy.local:3128").unwrap();
        assert_eq!(norm_http, "http://user:secret@proxy.local:3128");
        assert_eq!(redacted_http, "proxy.local:3128");
        assert!(!redacted_http.contains("secret"));

        let (norm_https, redacted_https) =
            validate_and_normalize_proxy_url("https://proxy.local:8443").unwrap();
        assert_eq!(norm_https, "https://proxy.local:8443");
        assert_eq!(redacted_https, "proxy.local:8443");

        assert!(validate_and_normalize_proxy_url("   ").is_err());
        assert!(validate_and_normalize_proxy_url("socks5://127.0.0.1:1080").is_err());
    }

    #[tokio::test]
    async fn resolve_ws_proxy_honors_direct_and_custom_modes() {
        let direct = ProxySettings {
            mode: ProxyMode::Direct,
            url: "http://127.0.0.1:7890".to_string(),
        };
        let (cfg, warn) = resolve_ws_proxy(WFM_WS_HOST, &direct).await.unwrap();
        assert!(cfg.is_none());
        assert!(warn.is_none());

        let custom = ProxySettings {
            mode: ProxyMode::Custom,
            url: "http://127.0.0.1:8080".to_string(),
        };
        let (cfg, _) = resolve_ws_proxy(WFM_WS_HOST, &custom).await.unwrap();
        let cfg = cfg.expect("custom proxy config");
        assert_eq!(cfg.host, "127.0.0.1");
        assert_eq!(cfg.port, 8080);

        let empty_custom = ProxySettings {
            mode: ProxyMode::Custom,
            url: "".to_string(),
        };
        assert!(resolve_ws_proxy(WFM_WS_HOST, &empty_custom).await.is_err());
    }

    #[test]
    fn parse_windows_proxy_server_handles_single_and_map_formats() {
        assert_eq!(
            parse_windows_proxy_server("127.0.0.1:7890").as_deref(),
            Some("127.0.0.1:7890")
        );
        assert_eq!(
            parse_windows_proxy_server("http=127.0.0.1:8080;https=127.0.0.1:8443;socks=127.0.0.1:1080")
                .as_deref(),
            Some("127.0.0.1:8443")
        );
        assert_eq!(
            parse_windows_proxy_server("http=127.0.0.1:8080;socks=127.0.0.1:1080").as_deref(),
            Some("127.0.0.1:8080")
        );
        assert_eq!(parse_windows_proxy_server("socks=127.0.0.1:1080"), None);
    }

    #[test]
    fn should_bypass_proxy_matches_expected_patterns() {
        assert!(should_bypass_proxy("ws.warframe.market", "*"));
        assert!(should_bypass_proxy("ws.warframe.market", ".warframe.market"));
        assert!(should_bypass_proxy("ws.warframe.market", "WS.WARFRAME.MARKET:443"));
        assert!(should_bypass_proxy("ws.warframe.market", "*.warframe.market"));
        assert!(should_bypass_proxy("localhost", "<local>"));
        assert!(!should_bypass_proxy("ws.warframe.market", "localhost,127.0.0.1,<local>"));
    }

    #[test]
    fn build_ws_request_includes_required_headers() {
        let req = build_ws_request().expect("build ws request");
        assert_eq!(
            req.headers().get("Sec-WebSocket-Protocol").and_then(|v| v.to_str().ok()),
            Some("wfm")
        );
        assert_eq!(
            req.headers().get("Origin").and_then(|v| v.to_str().ok()),
            Some(WFM_ORIGIN)
        );
        assert_eq!(
            req.headers().get("User-Agent").and_then(|v| v.to_str().ok()),
            Some(USER_AGENT)
        );
    }
}
