use std::time::Duration;

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::tungstenite::client::IntoClientRequest;
use tokio_tungstenite::tungstenite::http::HeaderValue;
use tokio_tungstenite::tungstenite::Message;
use uuid::Uuid;

use crate::state::AppState;
use crate::wfm::models::{UserStatus, WsConnectionState};

pub const WFM_WS_URL: &str = "wss://ws.warframe.market/socket";
pub const USER_AGENT: &str = "WarframeMarketHelper/0.1.0 (+local-desktop-app)";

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

#[derive(Debug)]
pub enum WsCommand {
    Connect { token: String },
    SetStatus(UserStatus),
    Disconnect,
    Shutdown(oneshot::Sender<()>),
}

#[derive(Clone)]
pub struct WsManager {
    tx: mpsc::UnboundedSender<WsCommand>,
}

impl WsManager {
    pub fn spawn(app: AppHandle) -> Self {
        let (tx, rx) = mpsc::unbounded_channel();
        tauri::async_runtime::spawn(ws_worker(app, rx));
        Self { tx }
    }

    pub fn connect(&self, token: String) {
        let _ = self.tx.send(WsCommand::Connect { token });
    }

    pub fn set_status(&self, status: UserStatus) {
        let _ = self.tx.send(WsCommand::SetStatus(status));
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

async fn emit_ws_state(app: &AppHandle, ws_state: WsConnectionState) {
    if let Some(state) = app.try_state::<AppState>() {
        *state.ws_state.write().await = ws_state.clone();
    }
    let _ = app.emit("wfm:ws-state", ws_state);
}

fn build_ws_request() -> Result<tokio_tungstenite::tungstenite::handshake::client::Request, String>
{
    let mut request = WFM_WS_URL
        .into_client_request()
        .map_err(|e| format!("Invalid WebSocket URL: {e}"))?;
    let headers = request.headers_mut();
    headers.insert(
        "Sec-WebSocket-Protocol",
        HeaderValue::from_static("wfm"),
    );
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

async fn ws_worker(app: AppHandle, mut cmd_rx: mpsc::UnboundedReceiver<WsCommand>) {
    let mut current_token: Option<String> = None;
    let mut desired_status = UserStatus::Invisible;
    let mut backoff_secs: u64 = 1;

    loop {
        let Some(token) = current_token.clone() else {
            match cmd_rx.recv().await {
                Some(WsCommand::Connect { token }) => {
                    current_token = Some(token);
                    backoff_secs = 1;
                }
                Some(WsCommand::SetStatus(status)) => {
                    desired_status = status;
                }
                Some(WsCommand::Disconnect) => {
                    emit_ws_state(&app, WsConnectionState::Disconnected).await;
                }
                Some(WsCommand::Shutdown(tx)) => {
                    emit_ws_state(&app, WsConnectionState::Disconnected).await;
                    let _ = tx.send(());
                    break;
                }
                None => break,
            }
            continue;
        };

        emit_ws_state(&app, WsConnectionState::Connecting).await;

        let request = match build_ws_request() {
            Ok(req) => req,
            Err(message) => {
                current_token = None;
                emit_ws_state(&app, WsConnectionState::Error { message }).await;
                continue;
            }
        };

        let mut reconnect_immediately = false;

        let connect_result = tokio::select! {
            res = tokio_tungstenite::connect_async(request) => Some(res),
            cmd = cmd_rx.recv() => {
                match cmd {
                    Some(WsCommand::Connect { token: new_token }) => {
                        current_token = Some(new_token);
                        backoff_secs = 1;
                        reconnect_immediately = true;
                    }
                    Some(WsCommand::SetStatus(status)) => {
                        desired_status = status;
                        reconnect_immediately = true;
                    }
                    Some(WsCommand::Disconnect) => {
                        current_token = None;
                        emit_ws_state(&app, WsConnectionState::Disconnected).await;
                    }
                    Some(WsCommand::Shutdown(tx)) => {
                        emit_ws_state(&app, WsConnectionState::Disconnected).await;
                        let _ = tx.send(());
                        break;
                    }
                    None => break,
                }
                None
            }
        };

        let Some(connect_result) = connect_result else {
            if reconnect_immediately {
                continue;
            }
            continue;
        };

        let ws_stream = match connect_result {
            Ok((stream, _)) => stream,
            Err(err) => {
                emit_ws_state(
                    &app,
                    WsConnectionState::Error {
                        message: format!("WebSocket connection failed: {err}"),
                    },
                )
                .await;
                if wait_backoff(&mut cmd_rx, &mut current_token, &mut desired_status, &mut backoff_secs, &app).await {
                    break;
                }
                continue;
            }
        };

        backoff_secs = 1;
        let (mut ws_write, mut ws_read) = ws_stream.split();
        let mut authenticated = false;
        let mut auth_failed = false;

        emit_ws_state(&app, WsConnectionState::Authenticating).await;

        let signin_msg = make_auth_signin_msg(&token);
        if send_ws_json(&mut ws_write, &signin_msg).await.is_err() {
            emit_ws_state(&app, WsConnectionState::Disconnected).await;
            if wait_backoff(&mut cmd_rx, &mut current_token, &mut desired_status, &mut backoff_secs, &app).await {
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
                                continue;
                            };

                            match msg.route.as_str() {
                                "@wfm|cmd/auth/signIn:ok" => {
                                    authenticated = true;
                                    emit_ws_state(&app, WsConnectionState::Connected).await;
                                    let status_msg = make_status_set_msg(desired_status);
                                    if send_ws_json(&mut ws_write, &status_msg).await.is_err() {
                                        break;
                                    }
                                }
                                "@wfm|cmd/status/set:ok" => {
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
                                    current_token = None;
                                    auth_failed = true;
                                    emit_ws_state(&app, WsConnectionState::Error { message }).await;
                                    let _ = app.emit("wfm:auth-expired", ());
                                    let _ = ws_write.send(Message::Close(None)).await;
                                    break;
                                }
                                _ => {}
                            }
                        }
                        Some(Ok(Message::Ping(data))) => {
                            if ws_write.send(Message::Pong(data)).await.is_err() {
                                break;
                            }
                        }
                        Some(Ok(Message::Close(_))) | Some(Err(_)) | None => {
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
                        Some(WsCommand::SetStatus(status)) => {
                            desired_status = status;
                            if authenticated {
                                let status_msg = make_status_set_msg(status);
                                if send_ws_json(&mut ws_write, &status_msg).await.is_err() {
                                    break;
                                }
                            }
                        }
                        Some(WsCommand::Disconnect) => {
                            current_token = None;
                            if authenticated {
                                let _ = send_ws_json(&mut ws_write, &make_auth_signout_msg()).await;
                            }
                            let _ = ws_write.send(Message::Close(None)).await;
                            emit_ws_state(&app, WsConnectionState::Disconnected).await;
                            break;
                        }
                        Some(WsCommand::Shutdown(tx)) => {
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
                            emit_ws_state(&app, WsConnectionState::Disconnected).await;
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

        emit_ws_state(&app, WsConnectionState::Disconnected).await;
        if wait_backoff(&mut cmd_rx, &mut current_token, &mut desired_status, &mut backoff_secs, &app).await {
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
    backoff_secs: &mut u64,
    app: &AppHandle,
) -> bool {
    let sleep_dur = Duration::from_secs(*backoff_secs);
    *backoff_secs = (*backoff_secs * 2).min(30);

    tokio::select! {
        _ = tokio::time::sleep(sleep_dur) => false,
        cmd = cmd_rx.recv() => {
            match cmd {
                Some(WsCommand::Connect { token }) => {
                    *current_token = Some(token);
                    *backoff_secs = 1;
                    false
                }
                Some(WsCommand::SetStatus(status)) => {
                    *desired_status = status;
                    false
                }
                Some(WsCommand::Disconnect) => {
                    *current_token = None;
                    emit_ws_state(app, WsConnectionState::Disconnected).await;
                    false
                }
                Some(WsCommand::Shutdown(tx)) => {
                    emit_ws_state(app, WsConnectionState::Disconnected).await;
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
        assert_eq!(obj.get("route").and_then(|v| v.as_str()), Some("@wfm|cmd/auth/signOut"));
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
}
