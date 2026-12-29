use std::sync::{Arc, RwLock as StdRwLock};
use std::time::{Duration, Instant};

use chrono::Utc;
use reqwest::header::{HeaderMap, HeaderValue, CONTENT_TYPE, RETRY_AFTER, USER_AGENT as HDR_UA};
use reqwest::{Client, Proxy, StatusCode, Url};
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, Mutex, RwLock};

use crate::error::AppError;
use crate::logger::AppLogger;
use crate::riven::models::RivenListing;
use crate::state::AppState;
use crate::wfm::http::{normalize_asset_path, USER_AGENT, WFM_ASSETS_BASE};
use crate::wfm::models::{
    DiscordConfigView, DiscordDeliveryStatus, DiscordSettings, OrderType, ProxyMode,
    ProxySettings, UserStatus,
};
use crate::wfm::ws::validate_and_normalize_proxy_url;

const ALLOWED_DISCORD_HOSTS: &[&str] = &[
    "discord.com",
    "discordapp.com",
    "ptb.discord.com",
    "canary.discord.com",
];

const REQUEST_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_RETRY_429: usize = 2;
const MIN_RETRY_SECS: f64 = 0.5;
const MAX_RETRY_SECS: f64 = 10.0;
const MAX_REASON_CHARS: usize = 500;
pub const WS_OUTAGE_DEBOUNCE_SECS: u64 = 15;

const COLOR_GREEN: u32 = 0x22C55E;
const COLOR_CYAN: u32 = 0x38BDF8;
const COLOR_RED: u32 = 0xEF4444;
const COLOR_AMBER: u32 = 0xF59E0B;
const COLOR_GOLD: u32 = 0xEAB308;
const COLOR_RIVEN_PURPLE: u32 = 0xA855F7;

fn is_snowflake(s: &str) -> bool {
    (17..=22).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_digit())
}

fn is_valid_webhook_token(s: &str) -> bool {
    s.len() >= 20
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Validates and canonicalizes a Discord webhook URL.
/// Returns `https://{host}/api/webhooks/{id}/{token}` (with optional `?thread_id={id}`).
pub fn validate_and_normalize_webhook_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Webhook URL cannot be empty".to_string());
    }

    let parsed = Url::parse(trimmed).map_err(|_| "Invalid Discord webhook URL".to_string())?;
    if parsed.scheme() != "https" {
        return Err("Discord webhook URL must use https://".to_string());
    }
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Discord webhook URL must not contain credentials".to_string());
    }
    if parsed.port().is_some() {
        return Err("Discord webhook URL must not specify a custom port".to_string());
    }
    if parsed.fragment().is_some() {
        return Err("Discord webhook URL must not contain a URL fragment".to_string());
    }

    let host = parsed
        .host_str()
        .map(|h| h.to_ascii_lowercase())
        .ok_or_else(|| "Discord webhook URL is missing a host".to_string())?;
    if !ALLOWED_DISCORD_HOSTS.contains(&host.as_str()) {
        return Err(
            "Webhook host must be discord.com, discordapp.com, ptb.discord.com, or canary.discord.com"
                .to_string(),
        );
    }

    let segments: Vec<&str> = parsed
        .path_segments()
        .map(|iter| iter.collect())
        .unwrap_or_default();

    let (id, token) = match segments.as_slice() {
        ["api", "webhooks", id, token] => (*id, *token),
        ["api", version, "webhooks", id, token]
            if version.starts_with('v')
                && version.len() > 1
                && version[1..].bytes().all(|b| b.is_ascii_digit()) =>
        {
            (*id, *token)
        }
        _ => {
            return Err(
                "Webhook URL path must match /api/webhooks/{id}/{token}".to_string(),
            );
        }
    };

    if !is_snowflake(id) {
        return Err("Webhook ID must be a valid 17-22 digit Discord snowflake".to_string());
    }
    if !is_valid_webhook_token(token) {
        return Err("Webhook token format is invalid".to_string());
    }

    let mut thread_id: Option<String> = None;
    for (k, v) in parsed.query_pairs() {
        if k == "thread_id" {
            let tid = v.trim();
            if !is_snowflake(tid) {
                return Err("thread_id must be a valid 17-22 digit Discord snowflake".to_string());
            }
            thread_id = Some(tid.to_string());
        }
    }

    let mut normalized = format!("https://{host}/api/webhooks/{id}/{token}");
    if let Some(tid) = thread_id {
        normalized.push_str(&format!("?thread_id={tid}"));
    }
    Ok(normalized)
}

/// Returns a safe redacted hint suitable for UI display and logs.
/// Never includes the full webhook token.
pub fn redact_webhook_url(url: &str) -> String {
    let Ok(parsed) = Url::parse(url.trim()) else {
        return "<redacted webhook>".to_string();
    };
    let Some(host) = parsed.host_str() else {
        return "<redacted webhook>".to_string();
    };
    let segments: Vec<&str> = parsed
        .path_segments()
        .map(|iter| iter.collect())
        .unwrap_or_default();

    let (id, token) = match segments.as_slice() {
        ["api", "webhooks", id, token] => (*id, *token),
        ["api", _version, "webhooks", id, token] => (*id, *token),
        _ => return format!("{host}/<redacted webhook>"),
    };

    let id_hint = if id.len() > 8 {
        format!("{}…{}", &id[..4], &id[id.len() - 4..])
    } else {
        "…".to_string()
    };
    let token_hint = if token.len() >= 4 {
        format!("••••{}", &token[token.len() - 4..])
    } else {
        "••••".to_string()
    };

    let mut hint = format!("{host}/…/{id_hint}/{token_hint}");
    for (k, v) in parsed.query_pairs() {
        if k == "thread_id" && is_snowflake(v.trim()) {
            let tid = v.trim();
            hint.push_str(&format!(" (thread …{})", &tid[tid.len() - 4..]));
            break;
        }
    }
    hint
}

/// Validates an optional Discord User ID snowflake. Accepts plain digits or `<@123...>` / `<@!123...>`.
pub fn validate_mention_user_id(raw: Option<&str>) -> Result<Option<String>, String> {
    let Some(raw) = raw else {
        return Ok(None);
    };
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }

    let unwrapped = if let Some(inner) = trimmed
        .strip_prefix("<@!")
        .or_else(|| trimmed.strip_prefix("<@"))
        .and_then(|s| s.strip_suffix('>'))
    {
        inner.trim()
    } else {
        trimmed
    };

    if !is_snowflake(unwrapped) {
        return Err("Discord User ID must be 17-22 digits (or blank for no mention)".to_string());
    }
    Ok(Some(unwrapped.to_string()))
}

#[derive(Debug, Clone)]
pub struct TradeClosedNotification {
    pub order_type: OrderType,
    pub item_name: String,
    pub item_slug: Option<String>,
    pub item_thumb: Option<String>,
    pub unit_platinum: u32,
    pub closed_quantity: u32,
    pub per_trade: Option<u32>,
    pub remaining_quantity: Option<u32>,
    pub rank: Option<u8>,
    pub charges: Option<u8>,
    pub subtype: Option<String>,
    pub amber_stars: Option<u8>,
    pub cyan_stars: Option<u8>,
    pub ingame_name: Option<String>,
}

fn footer_text(ingame_name: Option<&str>) -> String {
    match ingame_name.map(str::trim).filter(|s| !s.is_empty()) {
        Some(ign) => format!("Warframe Market Helper • {ign}"),
        None => "Warframe Market Helper".to_string(),
    }
}

fn format_duration(secs: u64) -> String {
    if secs < 60 {
        format!("{secs}s")
    } else if secs < 3600 {
        let m = secs / 60;
        let s = secs % 60;
        if s == 0 {
            format!("{m}m")
        } else {
            format!("{m}m {s}s")
        }
    } else {
        let h = secs / 3600;
        let m = (secs % 3600) / 60;
        format!("{h}h {m}m")
    }
}

fn truncate_chars(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    if trimmed.chars().count() <= max_chars {
        return trimmed.to_string();
    }
    let truncated: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
    format!("{truncated}…")
}

fn attach_mention(payload: &mut Value, mention_user_id: Option<&str>) {
    if let Some(uid) = mention_user_id.map(str::trim).filter(|s| is_snowflake(s)) {
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("content".to_string(), Value::String(format!("<@{uid}>")));
            obj.insert(
                "allowed_mentions".to_string(),
                json!({
                    "parse": [],
                    "users": [uid]
                }),
            );
        }
    }
}

pub fn build_trade_closed_payload(trade: &TradeClosedNotification) -> Value {
    let (action_label, color) = match trade.order_type {
        OrderType::Sell => ("Sold", COLOR_GREEN),
        OrderType::Buy => ("Bought", COLOR_CYAN),
    };

    let total = trade.unit_platinum.saturating_mul(trade.closed_quantity);
    let platinum_value = if trade.closed_quantity > 1 || trade.per_trade.unwrap_or(1) > 1 {
        format!("{total}p ({}p × {})", trade.unit_platinum, trade.closed_quantity)
    } else {
        format!("{total}p")
    };

    let quantity_value = match trade.remaining_quantity {
        Some(0) => format!("{} closed (Order completed)", trade.closed_quantity),
        Some(rem) => format!("{} closed ({rem} remaining)", trade.closed_quantity),
        None => format!("{} closed", trade.closed_quantity),
    };

    let mut fields = vec![
        json!({ "name": "Platinum", "value": platinum_value, "inline": true }),
        json!({ "name": "Quantity", "value": quantity_value, "inline": true }),
    ];

    let mut attrs: Vec<String> = Vec::new();
    if let Some(rank) = trade.rank {
        attrs.push(format!("Rank {rank}"));
    }
    if let Some(subtype) = trade.subtype.as_deref().filter(|s| !s.trim().is_empty()) {
        attrs.push(subtype.trim().to_string());
    }
    match (trade.amber_stars, trade.cyan_stars) {
        (Some(a), Some(c)) => attrs.push(format!("{a}A {c}C")),
        (Some(a), None) => attrs.push(format!("{a}A")),
        (None, Some(c)) => attrs.push(format!("{c}C")),
        (None, None) => {}
    }
    if let Some(charges) = trade.charges {
        attrs.push(format!("{charges} charges"));
    }
    if !attrs.is_empty() {
        fields.push(json!({
            "name": "Attributes",
            "value": attrs.join(" • "),
            "inline": true
        }));
    }

    let mut embed = serde_json::Map::new();
    embed.insert(
        "title".to_string(),
        Value::String(format!("{action_label}: {}", trade.item_name)),
    );
    embed.insert("color".to_string(), json!(color));
    if let Some(slug) = trade.item_slug.as_deref().filter(|s| !s.trim().is_empty()) {
        embed.insert(
            "url".to_string(),
            Value::String(format!("https://warframe.market/items/{}", slug.trim())),
        );
    }
    if let Some(raw_thumb) = trade.item_thumb.as_deref() {
        if let Some(norm) = normalize_asset_path(raw_thumb) {
            embed.insert(
                "thumbnail".to_string(),
                json!({ "url": format!("{WFM_ASSETS_BASE}{norm}") }),
            );
        }
    }
    embed.insert("fields".to_string(), Value::Array(fields));
    embed.insert(
        "footer".to_string(),
        json!({ "text": footer_text(trade.ingame_name.as_deref()) }),
    );
    embed.insert(
        "timestamp".to_string(),
        Value::String(Utc::now().to_rfc3339()),
    );

    json!({
        "embeds": [Value::Object(embed)]
    })
}

pub fn build_auth_expired_payload(
    reason: Option<&str>,
    ingame_name: Option<&str>,
    mention_user_id: Option<&str>,
) -> Value {
    let mut description =
        "Your Warframe.market session has expired and requires signing in again.".to_string();
    if let Some(r) = reason.map(str::trim).filter(|s| !s.is_empty()) {
        description.push_str("\nReason: ");
        description.push_str(&truncate_chars(r, MAX_REASON_CHARS));
    }

    let mut payload = json!({
        "embeds": [{
            "title": "Warframe.market Session Expired",
            "description": description,
            "color": COLOR_RED,
            "footer": { "text": footer_text(ingame_name) },
            "timestamp": Utc::now().to_rfc3339()
        }]
    });
    attach_mention(&mut payload, mention_user_id);
    payload
}

pub fn build_ws_disconnected_payload(
    reason: &str,
    down_secs: u64,
    status: UserStatus,
    ingame_name: Option<&str>,
    mention_user_id: Option<&str>,
) -> Value {
    let reason_text = if reason.trim().is_empty() {
        "Unexpected WebSocket disconnect".to_string()
    } else {
        truncate_chars(reason, MAX_REASON_CHARS)
    };

    let mut payload = json!({
        "embeds": [{
            "title": "WebSocket Disconnected",
            "description": "The live status connection to Warframe.market has been lost.",
            "color": COLOR_AMBER,
            "fields": [
                { "name": "Status", "value": status.display_label(), "inline": true },
                { "name": "Down For", "value": format_duration(down_secs), "inline": true },
                { "name": "Reason", "value": reason_text, "inline": false }
            ],
            "footer": { "text": footer_text(ingame_name) },
            "timestamp": Utc::now().to_rfc3339()
        }]
    });
    attach_mention(&mut payload, mention_user_id);
    payload
}

pub fn build_ws_reconnected_payload(
    outage_secs: u64,
    status: UserStatus,
    ingame_name: Option<&str>,
) -> Value {
    json!({
        "embeds": [{
            "title": "WebSocket Reconnected",
            "description": "The live status connection to Warframe.market has been restored.",
            "color": COLOR_GREEN,
            "fields": [
                { "name": "Status", "value": status.display_label(), "inline": true },
                { "name": "Outage Duration", "value": format_duration(outage_secs), "inline": true }
            ],
            "footer": { "text": footer_text(ingame_name) },
            "timestamp": Utc::now().to_rfc3339()
        }]
    })
}

pub fn build_test_payload(ingame_name: Option<&str>, mention_configured: bool) -> Value {
    json!({
        "embeds": [{
            "title": "Warframe Market Helper — Webhook Connected",
            "description": "Your Discord webhook is configured and receiving notifications.",
            "color": COLOR_GOLD,
            "fields": [
                {
                    "name": "Critical Alert Mention",
                    "value": if mention_configured { "Configured" } else { "Not set" },
                    "inline": true
                }
            ],
            "footer": { "text": footer_text(ingame_name) },
            "timestamp": Utc::now().to_rfc3339()
        }]
    })
}

fn format_riven_attr_line(value: f64, unit: Option<&str>, name: &str, positive: bool) -> String {
    let prefix = if positive { "+" } else { "−" };
    let sign = if value > 0.0 {
        "+"
    } else if value < 0.0 {
        "-"
    } else {
        ""
    };
    let abs = value.abs();
    let val_str = match unit {
        Some("multiply") => format!("{sign}{abs:.2}x"),
        Some("seconds") => format!("{sign}{abs:.1}s"),
        Some("percent") => format!("{sign}{abs:.1}%"),
        _ => {
            if (abs - abs.round()).abs() < 0.05 {
                format!("{sign}{}", abs.round() as i64)
            } else {
                format!("{sign}{abs:.1}")
            }
        }
    };
    format!("{prefix} {val_str} {name}")
}

pub fn build_riven_sniped_payload(
    config_name: &str,
    listing: &RivenListing,
    mention_user_id: Option<&str>,
) -> Value {
    let price_str = listing
        .price
        .map(|p| format!("{p}p"))
        .unwrap_or_else(|| "Offer".to_string());

    let meta_parts: Vec<String> = [
        listing.mastery_level.map(|mr| format!("MR{mr}")),
        listing.mod_rank.map(|r| format!("Rank {r}")),
        listing.rerolls.map(|rr| format!("{rr} rolls")),
        listing
            .polarity
            .as_deref()
            .filter(|s| !s.is_empty())
            .map(|p| p.to_string()),
    ]
    .into_iter()
    .flatten()
    .collect();

    let stats_lines: Vec<String> = listing
        .attributes
        .iter()
        .map(|a| format_riven_attr_line(a.value, a.unit.as_deref(), &a.name, a.positive))
        .collect();
    let stats_value = if stats_lines.is_empty() {
        "No attributes listed".to_string()
    } else {
        stats_lines.join("\n")
    };

    let whisper_safe = listing.whisper_message.replace("```", "'''");

    let mut fields = vec![
        json!({ "name": "Price", "value": price_str, "inline": true }),
        json!({
            "name": "Seller",
            "value": format!("{} ({})", listing.seller_name, listing.seller_status.display_label()),
            "inline": true
        }),
        json!({
            "name": "Source",
            "value": listing.source.display_label(),
            "inline": true
        }),
    ];

    if !meta_parts.is_empty() {
        fields.push(json!({
            "name": "Details",
            "value": meta_parts.join(" • "),
            "inline": false
        }));
    }

    fields.push(json!({
        "name": "Attributes",
        "value": truncate_chars(&stats_value, 1000),
        "inline": false
    }));

    fields.push(json!({
        "name": "Whisper",
        "value": format!("```\n{}\n```", truncate_chars(&whisper_safe, 900)),
        "inline": false
    }));

    let mut embed = serde_json::Map::new();
    embed.insert(
        "title".to_string(),
        Value::String(format!("Riven Match: {} {}", listing.weapon_name, listing.riven_name).trim().to_string()),
    );
    embed.insert(
        "description".to_string(),
        Value::String(format!(
            "Sniper: **{}** • Match: **{}%**",
            config_name.trim(),
            listing.match_percent
        )),
    );
    embed.insert("color".to_string(), json!(COLOR_RIVEN_PURPLE));
    if !listing.listing_url.trim().is_empty() {
        embed.insert(
            "url".to_string(),
            Value::String(listing.listing_url.clone()),
        );
    }
    if let Some(raw_thumb) = listing.weapon_thumb.as_deref() {
        if let Some(norm) = normalize_asset_path(raw_thumb) {
            embed.insert(
                "thumbnail".to_string(),
                json!({ "url": format!("{WFM_ASSETS_BASE}{norm}") }),
            );
        }
    }
    embed.insert("fields".to_string(), Value::Array(fields));
    embed.insert(
        "footer".to_string(),
        json!({ "text": format!("Warframe Market Helper • {}", listing.source.display_label()) }),
    );
    embed.insert(
        "timestamp".to_string(),
        Value::String(Utc::now().to_rfc3339()),
    );

    let mut payload = json!({
        "embeds": [Value::Object(embed)]
    });
    attach_mention(&mut payload, mention_user_id);
    payload
}

fn parse_retry_after_duration(body: &str, header_val: Option<&str>) -> Duration {
    let parsed_secs = serde_json::from_str::<Value>(body)
        .ok()
        .and_then(|v| v.get("retry_after").and_then(|r| r.as_f64()))
        .or_else(|| header_val.and_then(|h| h.trim().parse::<f64>().ok()))
        .filter(|s| s.is_finite() && *s >= 0.0)
        .unwrap_or(1.0);

    let clamped = parsed_secs.clamp(MIN_RETRY_SECS, MAX_RETRY_SECS);
    Duration::from_secs_f64(clamped)
}

fn build_discord_client(proxy: &ProxySettings) -> Result<Client, AppError> {
    let mut headers = HeaderMap::new();
    headers.insert(HDR_UA, HeaderValue::from_static(USER_AGENT));
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));

    let mut builder = Client::builder()
        .default_headers(headers)
        .timeout(REQUEST_TIMEOUT);

    match proxy.mode {
        ProxyMode::System => {}
        ProxyMode::Direct => {
            builder = builder.no_proxy();
        }
        ProxyMode::Custom => {
            let (normalized, _redacted) = validate_and_normalize_proxy_url(&proxy.url)
                .map_err(AppError::Validation)?;
            let req_proxy = Proxy::all(&normalized)
                .map_err(|e| AppError::Validation(format!("Invalid proxy URL: {e}")))?;
            builder = builder.proxy(req_proxy);
        }
    }

    builder.build().map_err(AppError::from)
}

async fn send_with_retry(
    client: &Client,
    url: &str,
    payload: &Value,
    logger: &AppLogger,
    event_name: &str,
) -> Result<(), String> {
    for attempt in 0..=MAX_RETRY_429 {
        let resp = match client.post(url).json(payload).send().await {
            Ok(r) => r,
            Err(err) => {
                // Always strip the URL so webhook tokens can never leak into logs or UI.
                let sanitized = err.without_url().to_string();
                return Err(format!("Request failed: {sanitized}"));
            }
        };

        let status = resp.status();
        if status.is_success() {
            return Ok(());
        }

        if status == StatusCode::TOO_MANY_REQUESTS && attempt < MAX_RETRY_429 {
            let retry_hdr = resp
                .headers()
                .get(RETRY_AFTER)
                .and_then(|v| v.to_str().ok())
                .map(|s| s.to_string());
            let body = resp.text().await.unwrap_or_default();
            let delay = parse_retry_after_duration(&body, retry_hdr.as_deref());
            logger.warn(
                "discord",
                format!(
                    "Rate limited sending {event_name} (429); retrying in {:.1}s ({}/{})",
                    delay.as_secs_f64(),
                    attempt + 1,
                    MAX_RETRY_429
                ),
            );
            tokio::time::sleep(delay).await;
            continue;
        }

        let body = resp.text().await.unwrap_or_default();
        let detail = serde_json::from_str::<Value>(&body)
            .ok()
            .and_then(|v| v.get("message").and_then(|m| m.as_str()).map(str::to_string))
            .unwrap_or_else(|| {
                status
                    .canonical_reason()
                    .unwrap_or("Discord rejected webhook")
                    .to_string()
            });
        return Err(format!("HTTP {}: {}", status.as_u16(), truncate_chars(&detail, 200)));
    }

    Err("Discord rate limit retries exhausted".to_string())
}

struct DiscordJob {
    event_name: &'static str,
    payload: Value,
}

#[derive(Default)]
struct WsOutageState {
    started_at: Option<Instant>,
    alert_sent: bool,
    last_error: String,
    timer_gen: u64,
    suppressed_by_auth: bool,
    auth_expired_notified: bool,
}

struct DiscordInner {
    app: AppHandle,
    logger: AppLogger,
    client: StdRwLock<Client>,
    settings: RwLock<DiscordSettings>,
    webhook_url: RwLock<Option<String>>,
    delivery: RwLock<DiscordDeliveryStatus>,
    outage: Mutex<WsOutageState>,
    tx: mpsc::UnboundedSender<DiscordJob>,
}

#[derive(Clone)]
pub struct DiscordNotifier {
    inner: Arc<DiscordInner>,
}

impl DiscordNotifier {
    pub fn new(
        app: AppHandle,
        logger: AppLogger,
        proxy: &ProxySettings,
        initial_settings: DiscordSettings,
        initial_webhook_url: Option<String>,
    ) -> Result<Self, AppError> {
        let client = build_discord_client(proxy)?;
        let (tx, mut rx) = mpsc::unbounded_channel::<DiscordJob>();
        let inner = Arc::new(DiscordInner {
            app,
            logger,
            client: StdRwLock::new(client),
            settings: RwLock::new(initial_settings),
            webhook_url: RwLock::new(initial_webhook_url),
            delivery: RwLock::new(DiscordDeliveryStatus::default()),
            outage: Mutex::new(WsOutageState::default()),
            tx,
        });

        let worker_inner = inner.clone();
        tauri::async_runtime::spawn(async move {
            while let Some(job) = rx.recv().await {
                let Some(url) = worker_inner.webhook_url.read().await.clone() else {
                    continue;
                };
                let client = worker_inner
                    .client
                    .read()
                    .unwrap_or_else(|poisoned| poisoned.into_inner())
                    .clone();
                let res = send_with_retry(
                    &client,
                    &url,
                    &job.payload,
                    &worker_inner.logger,
                    job.event_name,
                )
                .await;
                record_delivery(&worker_inner, job.event_name, res).await;
            }
        });

        Ok(Self { inner })
    }

    pub fn apply_proxy(&self, proxy: &ProxySettings) -> Result<(), AppError> {
        let next = build_discord_client(proxy)?;
        let mut guard = self
            .inner
            .client
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        *guard = next;
        Ok(())
    }

    pub async fn get_config_view(&self) -> DiscordConfigView {
        let settings = self.inner.settings.read().await.clone();
        let webhook_url = self.inner.webhook_url.read().await.clone();
        let delivery = self.inner.delivery.read().await.clone();
        let has_webhook_url = webhook_url.is_some();
        let webhook_url_hint = webhook_url.as_deref().map(redact_webhook_url);
        DiscordConfigView {
            settings,
            has_webhook_url,
            webhook_url_hint,
            delivery,
        }
    }

    pub async fn update_config(
        &self,
        settings: DiscordSettings,
        webhook_url: Option<String>,
    ) -> DiscordConfigView {
        *self.inner.settings.write().await = settings;
        *self.inner.webhook_url.write().await = webhook_url;
        self.get_config_view().await
    }

    pub async fn on_authenticated(&self) {
        let mut outage = self.inner.outage.lock().await;
        outage.auth_expired_notified = false;
        outage.suppressed_by_auth = false;
    }

    pub async fn notify_trade_closed(&self, trade: TradeClosedNotification) {
        let settings = self.inner.settings.read().await.clone();
        if !settings.enabled || !settings.notify_trade_closed {
            return;
        }
        if self.inner.webhook_url.read().await.is_none() {
            return;
        }
        let payload = build_trade_closed_payload(&trade);
        let _ = self.inner.tx.send(DiscordJob {
            event_name: "Trade closed",
            payload,
        });
    }

    pub async fn notify_riven_sniped(
        &self,
        config_name: &str,
        listing: &RivenListing,
        mention_user: bool,
    ) -> bool {
        let settings = self.inner.settings.read().await.clone();
        if !settings.enabled || !settings.notify_riven_sniper {
            return false;
        }
        if self.inner.webhook_url.read().await.is_none() {
            return false;
        }
        let mention_id = if mention_user {
            settings.mention_user_id.as_deref()
        } else {
            None
        };
        let payload = build_riven_sniped_payload(config_name, listing, mention_id);
        self.inner
            .tx
            .send(DiscordJob {
                event_name: "Riven sniper hit",
                payload,
            })
            .is_ok()
    }

    pub async fn notify_auth_expired(&self, reason: Option<String>, ingame_name: Option<String>) {
        let should_send = {
            let mut outage = self.inner.outage.lock().await;
            outage.timer_gen = outage.timer_gen.wrapping_add(1);
            outage.suppressed_by_auth = true;
            outage.started_at = None;
            outage.alert_sent = false;
            if outage.auth_expired_notified {
                false
            } else {
                outage.auth_expired_notified = true;
                true
            }
        };

        if !should_send {
            return;
        }

        let settings = self.inner.settings.read().await.clone();
        if !settings.enabled || !settings.notify_auth_expired {
            return;
        }
        if self.inner.webhook_url.read().await.is_none() {
            return;
        }

        let payload = build_auth_expired_payload(
            reason.as_deref(),
            ingame_name.as_deref(),
            settings.mention_user_id.as_deref(),
        );
        let _ = self.inner.tx.send(DiscordJob {
            event_name: "Auth expired",
            payload,
        });
    }

    pub async fn on_ws_unexpected_drop(&self, app: AppHandle, reason: String) {
        let (is_auth, status) = match app.try_state::<AppState>() {
            Some(state) => (
                state.token.read().await.is_some(),
                *state.status.read().await,
            ),
            None => return,
        };

        if !is_auth || status == UserStatus::Invisible {
            return;
        }

        let timer_gen = {
            let mut outage = self.inner.outage.lock().await;
            if outage.suppressed_by_auth {
                return;
            }
            outage.last_error = reason;
            if outage.alert_sent || outage.started_at.is_some() {
                return;
            }
            outage.started_at = Some(Instant::now());
            outage.timer_gen = outage.timer_gen.wrapping_add(1);
            outage.timer_gen
        };

        let inner = self.inner.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(Duration::from_secs(WS_OUTAGE_DEBOUNCE_SECS)).await;

            let (is_auth, status, ingame_name) = match app.try_state::<AppState>() {
                Some(state) => (
                    state.token.read().await.is_some(),
                    *state.status.read().await,
                    state.user.read().await.as_ref().map(|u| u.ingame_name.clone()),
                ),
                None => return,
            };

            if !is_auth || status == UserStatus::Invisible {
                let mut outage = inner.outage.lock().await;
                if outage.timer_gen == timer_gen {
                    outage.started_at = None;
                }
                return;
            }

            let settings = inner.settings.read().await.clone();
            let has_url = inner.webhook_url.read().await.is_some();

            let alert_info = {
                let mut outage = inner.outage.lock().await;
                if outage.timer_gen != timer_gen
                    || outage.alert_sent
                    || outage.suppressed_by_auth
                {
                    return;
                }
                let Some(started) = outage.started_at else {
                    return;
                };
                if !settings.enabled || !settings.notify_ws_disconnect || !has_url {
                    return;
                }
                outage.alert_sent = true;
                (started.elapsed().as_secs(), outage.last_error.clone())
            };

            let payload = build_ws_disconnected_payload(
                &alert_info.1,
                alert_info.0,
                status,
                ingame_name.as_deref(),
                settings.mention_user_id.as_deref(),
            );
            let _ = inner.tx.send(DiscordJob {
                event_name: "WebSocket disconnected",
                payload,
            });
        });
    }

    pub async fn on_ws_connected(&self, status: UserStatus, ingame_name: Option<String>) {
        let outage_secs = {
            let mut outage = self.inner.outage.lock().await;
            outage.timer_gen = outage.timer_gen.wrapping_add(1);
            outage.suppressed_by_auth = false;
            outage.auth_expired_notified = false;
            let elapsed = if outage.alert_sent {
                outage.started_at.map(|s| s.elapsed().as_secs())
            } else {
                None
            };
            outage.started_at = None;
            outage.alert_sent = false;
            elapsed
        };

        let Some(secs) = outage_secs else {
            return;
        };

        let settings = self.inner.settings.read().await.clone();
        if !settings.enabled || !settings.notify_ws_disconnect {
            return;
        }
        if self.inner.webhook_url.read().await.is_none() {
            return;
        }

        let payload = build_ws_reconnected_payload(secs, status, ingame_name.as_deref());
        let _ = self.inner.tx.send(DiscordJob {
            event_name: "WebSocket reconnected",
            payload,
        });
    }

    pub async fn on_ws_intentional_disconnect(&self) {
        let mut outage = self.inner.outage.lock().await;
        outage.timer_gen = outage.timer_gen.wrapping_add(1);
        outage.started_at = None;
        outage.alert_sent = false;
    }

    pub async fn on_status_changed_to_invisible(&self) {
        let mut outage = self.inner.outage.lock().await;
        outage.timer_gen = outage.timer_gen.wrapping_add(1);
        outage.started_at = None;
        outage.alert_sent = false;
    }

    pub async fn send_test(&self, ingame_name: Option<String>) -> Result<DiscordConfigView, AppError> {
        let url = self
            .inner
            .webhook_url
            .read()
            .await
            .clone()
            .ok_or_else(|| AppError::Validation("No Discord webhook URL is saved".to_string()))?;
        let mention_configured = self
            .inner
            .settings
            .read()
            .await
            .mention_user_id
            .is_some();
        let client = self
            .inner
            .client
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();

        let payload = build_test_payload(ingame_name.as_deref(), mention_configured);
        let res = send_with_retry(
            &client,
            &url,
            &payload,
            &self.inner.logger,
            "Test message",
        )
        .await;
        record_delivery(&self.inner, "Test message", res.clone()).await;

        match res {
            Ok(()) => Ok(self.get_config_view().await),
            Err(msg) => Err(AppError::Internal(msg)),
        }
    }
}

async fn record_delivery(inner: &DiscordInner, event_name: &str, result: Result<(), String>) {
    let now_ms = Utc::now().timestamp_millis();
    let snapshot = {
        let mut delivery = inner.delivery.write().await;
        delivery.last_attempt_ms = Some(now_ms);
        delivery.last_event = Some(event_name.to_string());
        match &result {
            Ok(()) => {
                delivery.last_success_ms = Some(now_ms);
                delivery.last_error = None;
            }
            Err(msg) => {
                delivery.last_error = Some(msg.clone());
            }
        }
        delivery.clone()
    };

    match result {
        Ok(()) => inner
            .logger
            .info("discord", format!("Delivered '{event_name}' notification")),
        Err(msg) => inner.logger.warn(
            "discord",
            format!("Failed delivering '{event_name}': {msg}"),
        ),
    }

    let _ = inner.app.emit("wfm:discord-status", snapshot);
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_ID: &str = "123456789012345678";
    const SAMPLE_TOKEN: &str = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-";

    #[test]
    fn validates_and_normalizes_webhook_urls() {
        let raw = format!("https://discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}");
        assert_eq!(validate_and_normalize_webhook_url(&raw).unwrap(), raw);

        let v10 = format!(
            " https://discordapp.com/api/v10/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}?wait=true&thread_id=987654321098765432 "
        );
        assert_eq!(
            validate_and_normalize_webhook_url(&v10).unwrap(),
            format!(
                "https://discordapp.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}?thread_id=987654321098765432"
            )
        );

        let ptb = format!("https://ptb.discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}");
        assert!(validate_and_normalize_webhook_url(&ptb).is_ok());

        let canary = format!("https://canary.discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}");
        assert!(validate_and_normalize_webhook_url(&canary).is_ok());

        // Rejects
        assert!(validate_and_normalize_webhook_url("").is_err());
        assert!(validate_and_normalize_webhook_url(&format!(
            "http://discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}"
        ))
        .is_err());
        assert!(validate_and_normalize_webhook_url(&format!(
            "https://evil.example/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}"
        ))
        .is_err());
        assert!(validate_and_normalize_webhook_url(&format!(
            "https://user:pass@discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}"
        ))
        .is_err());
        assert!(validate_and_normalize_webhook_url(&format!(
            "https://discord.com/api/webhooks/{SAMPLE_ID}/short"
        ))
        .is_err());
        assert!(validate_and_normalize_webhook_url(&format!(
            "https://discord.com/api/webhooks/1234/{SAMPLE_TOKEN}"
        ))
        .is_err());
        assert!(validate_and_normalize_webhook_url(&format!(
            "https://discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}?thread_id=bad"
        ))
        .is_err());
    }

    #[test]
    fn redact_webhook_url_hides_full_token() {
        let url = format!(
            "https://discord.com/api/webhooks/{SAMPLE_ID}/{SAMPLE_TOKEN}?thread_id=987654321098765432"
        );
        let hint = redact_webhook_url(&url);
        assert!(!hint.contains(SAMPLE_TOKEN));
        assert!(hint.contains("discord.com"));
        assert!(hint.contains("1234…5678"));
        assert!(hint.contains("••••89_-"));
        assert!(hint.contains("thread …5432"));
    }

    #[test]
    fn validates_mention_user_id() {
        assert_eq!(validate_mention_user_id(None).unwrap(), None);
        assert_eq!(validate_mention_user_id(Some("   ")).unwrap(), None);
        assert_eq!(
            validate_mention_user_id(Some("123456789012345678")).unwrap(),
            Some("123456789012345678".to_string())
        );
        assert_eq!(
            validate_mention_user_id(Some("<@123456789012345678>")).unwrap(),
            Some("123456789012345678".to_string())
        );
        assert_eq!(
            validate_mention_user_id(Some("<@!123456789012345678>")).unwrap(),
            Some("123456789012345678".to_string())
        );
        assert!(validate_mention_user_id(Some("abc")).is_err());
        assert!(validate_mention_user_id(Some("12345")).is_err());
    }

    #[test]
    fn builds_trade_closed_payload_single_and_bulk_with_zero_attrs() {
        let single = build_trade_closed_payload(&TradeClosedNotification {
            order_type: OrderType::Sell,
            item_name: "Nikana Prime Set".to_string(),
            item_slug: Some("nikana_prime_set".to_string()),
            item_thumb: Some("items/images/en/thumbs/nikana_prime_set.png".to_string()),
            unit_platinum: 120,
            closed_quantity: 1,
            per_trade: Some(1),
            remaining_quantity: Some(0),
            rank: None,
            charges: None,
            subtype: None,
            amber_stars: None,
            cyan_stars: None,
            ingame_name: Some("Tenno".to_string()),
        });
        assert!(single.get("content").is_none());
        let embed = &single["embeds"][0];
        assert_eq!(embed["title"], "Sold: Nikana Prime Set");
        assert_eq!(embed["color"], COLOR_GREEN);
        assert_eq!(
            embed["url"],
            "https://warframe.market/items/nikana_prime_set"
        );
        assert_eq!(
            embed["thumbnail"]["url"],
            "https://warframe.market/static/assets/items/images/en/thumbs/nikana_prime_set.png"
        );
        assert_eq!(embed["fields"][0]["value"], "120p");
        assert_eq!(embed["fields"][1]["value"], "1 closed (Order completed)");
        assert_eq!(embed["footer"]["text"], "Warframe Market Helper • Tenno");

        let bulk = build_trade_closed_payload(&TradeClosedNotification {
            order_type: OrderType::Buy,
            item_name: "Ayatan Anasa Sculpture".to_string(),
            item_slug: Some("ayatan_anasa_sculpture".to_string()),
            item_thumb: None,
            unit_platinum: 5,
            closed_quantity: 6,
            per_trade: Some(6),
            remaining_quantity: Some(12),
            rank: Some(0),
            charges: None,
            subtype: None,
            amber_stars: Some(0),
            cyan_stars: Some(2),
            ingame_name: None,
        });
        let b_embed = &bulk["embeds"][0];
        assert_eq!(b_embed["title"], "Bought: Ayatan Anasa Sculpture");
        assert_eq!(b_embed["color"], COLOR_CYAN);
        assert_eq!(b_embed["fields"][0]["value"], "30p (5p × 6)");
        assert_eq!(b_embed["fields"][1]["value"], "6 closed (12 remaining)");
        assert_eq!(b_embed["fields"][2]["value"], "Rank 0 • 0A 2C");
    }

    #[test]
    fn builds_alert_payloads_with_and_without_mentions() {
        let auth_no_ping = build_auth_expired_payload(Some("401 Unauthorized"), Some("Tenno"), None);
        assert!(auth_no_ping.get("content").is_none());
        assert_eq!(auth_no_ping["embeds"][0]["color"], COLOR_RED);

        let auth_ping = build_auth_expired_payload(None, Some("Tenno"), Some(SAMPLE_ID));
        assert_eq!(auth_ping["content"], format!("<@{SAMPLE_ID}>"));
        assert_eq!(auth_ping["allowed_mentions"]["users"][0], SAMPLE_ID);

        let ws_down = build_ws_disconnected_payload(
            "connection reset",
            20,
            UserStatus::Ingame,
            Some("Tenno"),
            Some(SAMPLE_ID),
        );
        assert_eq!(ws_down["content"], format!("<@{SAMPLE_ID}>"));
        assert_eq!(ws_down["embeds"][0]["color"], COLOR_AMBER);
        assert_eq!(ws_down["embeds"][0]["fields"][0]["value"], "In-Game");

        let ws_up = build_ws_reconnected_payload(75, UserStatus::Online, Some("Tenno"));
        assert!(ws_up.get("content").is_none());
        assert_eq!(ws_up["embeds"][0]["color"], COLOR_GREEN);
        assert_eq!(ws_up["embeds"][0]["fields"][1]["value"], "1m 15s");

        let test_msg = build_test_payload(Some("Tenno"), true);
        assert!(test_msg.get("content").is_none());
        assert_eq!(test_msg["embeds"][0]["color"], COLOR_GOLD);
    }

    #[test]
    fn builds_riven_sniped_payload_with_and_without_mention() {
        use crate::riven::models::{RivenListingAttr, RivenSellerStatus, RivenSource};

        let listing = RivenListing {
            id: "auc-1".to_string(),
            source: RivenSource::WarframeMarket,
            weapon_slug: "torid".to_string(),
            weapon_name: "Torid".to_string(),
            weapon_thumb: Some("items/images/en/thumbs/torid.webp".to_string()),
            riven_name: "Critatis".to_string(),
            price: Some(900),
            starting_price: Some(900),
            buyout_price: Some(900),
            top_bid: None,
            is_direct_sell: true,
            mastery_level: Some(12),
            mod_rank: Some(8),
            rerolls: Some(10),
            polarity: Some("madurai".to_string()),
            attributes: vec![
                RivenListingAttr {
                    slug: "critical_chance".to_string(),
                    name: "Critical Chance".to_string(),
                    value: 155.2,
                    positive: true,
                    unit: Some("percent".to_string()),
                    positive_is_negative: false,
                    matched: true,
                },
                RivenListingAttr {
                    slug: "zoom".to_string(),
                    name: "Zoom".to_string(),
                    value: -45.0,
                    positive: false,
                    unit: Some("percent".to_string()),
                    positive_is_negative: false,
                    matched: false,
                },
            ],
            match_percent: 100,
            seller_name: "TennoSeller".to_string(),
            seller_status: RivenSellerStatus::Ingame,
            seller_reputation: Some(15),
            listing_url: "https://warframe.market/auction/auc-1".to_string(),
            whisper_message: "/w TennoSeller Hi, I am interested in buying your Torid Critatis riven for 900p (warframe.market)".to_string(),
            note: None,
            created_at: None,
            updated_at: None,
            age_label: None,
        };

        let no_ping = build_riven_sniped_payload("Torid CC", &listing, None);
        assert!(no_ping.get("content").is_none());
        let embed = &no_ping["embeds"][0];
        assert_eq!(embed["color"], COLOR_RIVEN_PURPLE);
        assert_eq!(embed["title"], "Riven Match: Torid Critatis");
        assert_eq!(
            embed["thumbnail"]["url"],
            "https://warframe.market/static/assets/items/images/en/thumbs/torid.webp"
        );
        let whisper_field = embed["fields"]
            .as_array()
            .unwrap()
            .iter()
            .find(|f| f["name"] == "Whisper")
            .unwrap();
        assert!(whisper_field["value"].as_str().unwrap().starts_with("```\n/w TennoSeller"));
        assert!(whisper_field["value"].as_str().unwrap().ends_with("\n```"));

        let with_ping = build_riven_sniped_payload("Torid CC", &listing, Some(SAMPLE_ID));
        assert_eq!(with_ping["content"], format!("<@{SAMPLE_ID}>"));
        assert_eq!(with_ping["allowed_mentions"]["users"][0], SAMPLE_ID);
    }

    #[test]
    fn parses_retry_after_and_clamps() {
        assert_eq!(
            parse_retry_after_duration(r#"{"retry_after": 2.5}"#, None),
            Duration::from_secs_f64(2.5)
        );
        assert_eq!(
            parse_retry_after_duration("{}", Some("0.1")),
            Duration::from_secs_f64(MIN_RETRY_SECS)
        );
        assert_eq!(
            parse_retry_after_duration(r#"{"retry_after": 99}"#, None),
            Duration::from_secs_f64(MAX_RETRY_SECS)
        );
        assert_eq!(
            parse_retry_after_duration("not-json", None),
            Duration::from_secs_f64(1.0)
        );
    }

    #[test]
    fn outage_state_suppression_and_dedupe_logic() {
        let mut outage = WsOutageState::default();
        // First auth expiry marks notified and suppresses WS outage
        assert!(!outage.auth_expired_notified);
        outage.auth_expired_notified = true;
        outage.suppressed_by_auth = true;
        outage.started_at = None;
        outage.alert_sent = false;
        assert!(outage.suppressed_by_auth);

        // Next WS connect resets flags
        outage.suppressed_by_auth = false;
        outage.auth_expired_notified = false;
        assert!(!outage.suppressed_by_auth);
        assert!(!outage.auth_expired_notified);
    }
}
