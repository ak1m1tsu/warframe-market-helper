use std::sync::Arc;
use std::time::Duration;

use reqwest::header::{
    HeaderMap, HeaderValue, ACCEPT, AUTHORIZATION, CONTENT_TYPE, SET_COOKIE, USER_AGENT as HDR_UA,
};
use reqwest::{Client, Method, Proxy, Response, StatusCode, Url};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use tokio::sync::Semaphore;

use crate::error::AppError;
use crate::riven::models::{
    RivenAttributeMeta, RivenListing, RivenListingAttr, RivenSellerStatus, RivenSource,
    RivenWeapon,
};
use crate::riven::stat_map::weapon_name_to_slug;
use crate::wfm::models::{
    ApiEnvelope, CloseOrderRequest, CreateOrderRequest, ItemShort, MarketCheckResult, Order,
    OrderType, OrderWithUser, ProxyMode, ProxySettings, Transaction, UpdateOrderRequest,
    UserPrivate, UserStatus,
};
use crate::wfm::rate_limit::RateLimiter;
use crate::wfm::ws::validate_and_normalize_proxy_url;

pub const WFM_API_BASE: &str = "https://api.warframe.market";
pub const WFM_ASSETS_BASE: &str = "https://warframe.market/static/assets/";
pub const USER_AGENT: &str = "WarframeMarketHelper/0.1.0 (+local-desktop-app)";

const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const ASSET_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_ASSET_BYTES: usize = 5 * 1024 * 1024;
const MAX_CONCURRENT_ASSETS: usize = 6;
const MAX_EXTERNAL_JSON_BYTES: usize = 25 * 1024 * 1024;
const ALLOWED_EXTERNAL_JSON_HOSTS: &[&str] = &["raw.githubusercontent.com", "cdn.jsdelivr.net"];

pub fn validate_external_json_url(raw_url: &str) -> Result<Url, AppError> {
    let parsed = Url::parse(raw_url.trim())
        .map_err(|e| AppError::Validation(format!("Invalid external JSON URL: {e}")))?;
    if parsed.scheme() != "https" {
        return Err(AppError::Validation(
            "External JSON URL must use https".to_string(),
        ));
    }
    let Some(host) = parsed.host_str() else {
        return Err(AppError::Validation(
            "External JSON URL missing host".to_string(),
        ));
    };
    if !ALLOWED_EXTERNAL_JSON_HOSTS
        .iter()
        .any(|allowed| host.eq_ignore_ascii_case(allowed))
    {
        return Err(AppError::Validation(format!(
            "External JSON host is not allowed: {host}"
        )));
    }
    Ok(parsed)
}

/// Normalize a WFM static asset path or full WFM static URL.
/// Rejects external URLs, path traversal (`..`), backslashes, and control characters.
pub fn normalize_asset_path(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    let stripped = if let Some(rest) = trimmed.strip_prefix(WFM_ASSETS_BASE) {
        rest
    } else if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        return None;
    } else {
        trimmed
    };

    let rel = stripped.trim_start_matches('/');
    if rel.is_empty()
        || rel.contains("..")
        || rel.contains('\\')
        || rel.chars().any(|c| c.is_control())
    {
        return None;
    }

    Some(rel.to_string())
}

/// Trim whitespace and strip a leading `Bearer ` or `JWT ` prefix (case-insensitive).
pub fn normalize_token(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.len() >= 7 && trimmed[..7].eq_ignore_ascii_case("bearer ") {
        trimmed[7..].trim().to_string()
    } else if trimmed.len() >= 4 && trimmed[..4].eq_ignore_ascii_case("jwt ") {
        trimmed[4..].trim().to_string()
    } else {
        trimmed.to_string()
    }
}

/// Extract a JWT token from a `Set-Cookie` header value like `JWT=abc.def; Path=/; HttpOnly`.
fn extract_jwt_from_set_cookie(headers: &HeaderMap) -> Option<String> {
    for value in headers.get_all(SET_COOKIE).iter() {
        let Ok(cookie_str) = value.to_str() else {
            continue;
        };
        for part in cookie_str.split(';') {
            let part = part.trim();
            if let Some(val) = part.strip_prefix("JWT=") {
                let normalized = normalize_token(val);
                if !normalized.is_empty() {
                    return Some(normalized);
                }
            }
        }
    }
    None
}

fn default_headers() -> Result<HeaderMap, AppError> {
    let mut headers = HeaderMap::new();
    headers.insert(
        HDR_UA,
        HeaderValue::from_static(USER_AGENT),
    );
    headers.insert(ACCEPT, HeaderValue::from_static("application/json"));
    headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
    headers.insert("Platform", HeaderValue::from_static("pc"));
    headers.insert("Crossplay", HeaderValue::from_static("true"));
    headers.insert("Language", HeaderValue::from_static("en"));
    Ok(headers)
}

fn format_api_error(status: StatusCode, body: &str) -> String {
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(body) {
        if let Some(err) = val.get("error") {
            if !err.is_null() {
                if let Some(s) = err.as_str() {
                    return s.to_string();
                }
                return err.to_string();
            }
        }
        if let Some(msg) = val.get("message").and_then(|m| m.as_str()) {
            return msg.to_string();
        }
    }
    let trimmed = body.trim();
    if trimmed.is_empty() {
        status
            .canonical_reason()
            .unwrap_or("Request failed")
            .to_string()
    } else {
        trimmed.chars().take(300).collect()
    }
}

#[derive(Serialize)]
struct SigninRequestBody<'a> {
    auth_type: &'static str,
    email: &'a str,
    password: &'a str,
    device_id: &'a str,
}

struct HttpClients {
    client: Client,
    asset_client: Client,
}

fn build_http_clients(proxy: &ProxySettings) -> Result<HttpClients, AppError> {
    let mut api_builder = Client::builder()
        .default_headers(default_headers()?)
        .timeout(REQUEST_TIMEOUT);

    let mut asset_headers = HeaderMap::new();
    asset_headers.insert(HDR_UA, HeaderValue::from_static(USER_AGENT));
    asset_headers.insert(
        ACCEPT,
        HeaderValue::from_static("image/webp,image/png,image/*;q=0.8"),
    );
    let mut asset_builder = Client::builder()
        .default_headers(asset_headers)
        .timeout(ASSET_TIMEOUT);

    match proxy.mode {
        ProxyMode::System => {}
        ProxyMode::Direct => {
            api_builder = api_builder.no_proxy();
            asset_builder = asset_builder.no_proxy();
        }
        ProxyMode::Custom => {
            let (normalized, _redacted) = validate_and_normalize_proxy_url(&proxy.url)
                .map_err(AppError::Validation)?;
            let api_proxy = Proxy::all(&normalized)
                .map_err(|e| AppError::Validation(format!("Invalid proxy URL: {e}")))?;
            let asset_proxy = Proxy::all(&normalized)
                .map_err(|e| AppError::Validation(format!("Invalid proxy URL: {e}")))?;
            api_builder = api_builder.proxy(api_proxy);
            asset_builder = asset_builder.proxy(asset_proxy);
        }
    }

    Ok(HttpClients {
        client: api_builder.build()?,
        asset_client: asset_builder.build()?,
    })
}

#[derive(Clone)]
pub struct WfmHttpClient {
    clients: Arc<std::sync::RwLock<HttpClients>>,
    asset_semaphore: Arc<Semaphore>,
    limiter: Arc<RateLimiter>,
    base_url: String,
}

impl WfmHttpClient {
    pub fn new() -> Result<Self, AppError> {
        Self::new_with_proxy(&ProxySettings::default())
    }

    pub fn new_with_proxy(proxy: &ProxySettings) -> Result<Self, AppError> {
        Self::with_rate_limiter_and_proxy(Arc::new(RateLimiter::default()), proxy)
    }

    pub fn with_rate_limiter(limiter: Arc<RateLimiter>) -> Result<Self, AppError> {
        Self::with_rate_limiter_and_proxy(limiter, &ProxySettings::default())
    }

    pub fn with_rate_limiter_and_proxy(
        limiter: Arc<RateLimiter>,
        proxy: &ProxySettings,
    ) -> Result<Self, AppError> {
        let clients = build_http_clients(proxy)?;
        Ok(Self {
            clients: Arc::new(std::sync::RwLock::new(clients)),
            asset_semaphore: Arc::new(Semaphore::new(MAX_CONCURRENT_ASSETS)),
            limiter,
            base_url: WFM_API_BASE.to_string(),
        })
    }

    pub fn apply_proxy(&self, proxy: &ProxySettings) -> Result<(), AppError> {
        let next = build_http_clients(proxy)?;
        let mut guard = self
            .clients
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        *guard = next;
        Ok(())
    }

    fn api_client(&self) -> Client {
        self.clients
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .client
            .clone()
    }

    fn asset_client(&self) -> Client {
        self.clients
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .asset_client
            .clone()
    }

    pub async fn fetch_asset_bytes(&self, rel_path: &str) -> Result<Vec<u8>, AppError> {
        let normalized = normalize_asset_path(rel_path)
            .ok_or_else(|| AppError::Validation("Invalid asset path".to_string()))?;
        let _permit = self
            .asset_semaphore
            .acquire()
            .await
            .map_err(|_| AppError::Storage("Asset downloader closed".to_string()))?;

        let url = format!("{WFM_ASSETS_BASE}{normalized}");
        let resp = self.asset_client().get(url).send().await?;
        let status = resp.status();
        if !status.is_success() {
            return Err(AppError::Api {
                status: status.as_u16(),
                message: format!("Asset request failed with HTTP {}", status.as_u16()),
            });
        }
        let bytes = resp.bytes().await?;
        if bytes.is_empty() {
            return Err(AppError::Api {
                status: 404,
                message: "Asset response was empty".to_string(),
            });
        }
        if bytes.len() > MAX_ASSET_BYTES {
            return Err(AppError::Api {
                status: 413,
                message: "Asset exceeded size limit".to_string(),
            });
        }
        Ok(bytes.to_vec())
    }

    fn url(&self, path: &str) -> String {
        format!("{}{}", self.base_url, path)
    }

    async fn check_response(&self, resp: Response, is_auth_endpoint: bool) -> Result<String, AppError> {
        let status = resp.status();
        let body = resp.text().await?;
        if status.is_success() {
            return Ok(body);
        }

        let message = format_api_error(status, &body);
        if is_auth_endpoint && (status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN) {
            return Err(AppError::Auth(message));
        }
        Err(AppError::Api {
            status: status.as_u16(),
            message,
        })
    }

    async fn get_public_envelope<T: DeserializeOwned>(&self, path: &str) -> Result<T, AppError> {
        self.limiter.acquire().await;
        let resp = self.api_client().get(self.url(path)).send().await?;
        let body = self.check_response(resp, false).await?;
        let envelope: ApiEnvelope<T> = serde_json::from_str(&body)?;
        Ok(envelope.data)
    }

    async fn send_authed_raw<B: Serialize>(
        &self,
        method: Method,
        path: &str,
        token: &str,
        json_body: Option<&B>,
    ) -> Result<String, AppError> {
        let normalized = normalize_token(token);
        if normalized.is_empty() {
            return Err(AppError::Auth("Missing authentication token".to_string()));
        }

        let auth_header = format!("Bearer {normalized}");
        let header_val = HeaderValue::from_str(&auth_header)
            .map_err(|_| AppError::Auth("Invalid authentication token format".to_string()))?;

        self.limiter.acquire().await;
        let mut req = self
            .api_client()
            .request(method, self.url(path))
            .header(AUTHORIZATION, header_val);
        if let Some(body) = json_body {
            req = req.json(body);
        }
        let resp = req.send().await?;
        self.check_response(resp, true).await
    }

    async fn send_authed_envelope<T: DeserializeOwned, B: Serialize>(
        &self,
        method: Method,
        path: &str,
        token: &str,
        json_body: Option<&B>,
    ) -> Result<T, AppError> {
        let body = self
            .send_authed_raw(method, path, token, json_body)
            .await?;
        let envelope: ApiEnvelope<T> = serde_json::from_str(&body)?;
        Ok(envelope.data)
    }

    /// Sign in via `/v1/auth/signin` using `auth_type: "header"` and literal `Authorization: JWT`.
    /// Never logs email, password, or returned token.
    pub async fn signin_v1(
        &self,
        email: &str,
        password: &str,
        device_id: &str,
    ) -> Result<String, AppError> {
        self.limiter.acquire().await;
        let payload = SigninRequestBody {
            auth_type: "header",
            email,
            password,
            device_id,
        };

        let resp = self
            .api_client()
            .post(self.url("/v1/auth/signin"))
            .header(AUTHORIZATION, HeaderValue::from_static("JWT"))
            .json(&payload)
            .send()
            .await?;

        let status = resp.status();
        let headers = resp.headers().clone();

        if !status.is_success() {
            let body = resp.text().await.unwrap_or_default();
            let message = format_api_error(status, &body);
            if status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN {
                return Err(AppError::Auth(message));
            }
            return Err(AppError::Api {
                status: status.as_u16(),
                message,
            });
        }

        if let Some(auth_val) = headers.get(AUTHORIZATION).and_then(|v| v.to_str().ok()) {
            let token = normalize_token(auth_val);
            if !token.is_empty() {
                return Ok(token);
            }
        }

        if let Some(token) = extract_jwt_from_set_cookie(&headers) {
            return Ok(token);
        }

        Err(AppError::Auth(
            "Sign-in succeeded but no JWT token was returned".to_string(),
        ))
    }

    pub async fn get_items(&self) -> Result<Vec<ItemShort>, AppError> {
        self.get_public_envelope("/v2/items").await
    }

    pub async fn get_item_orders(&self, slug: &str) -> Result<Vec<OrderWithUser>, AppError> {
        let path = format!("/v2/orders/item/{slug}");
        self.get_public_envelope(&path).await
    }

    pub async fn get_me(&self, token: &str) -> Result<UserPrivate, AppError> {
        self.send_authed_envelope::<UserPrivate, ()>(Method::GET, "/v2/me", token, None)
            .await
    }

    pub async fn get_my_orders(&self, token: &str) -> Result<Vec<Order>, AppError> {
        self.send_authed_envelope::<Vec<Order>, ()>(Method::GET, "/v2/orders/my", token, None)
            .await
    }

    pub async fn create_order(
        &self,
        token: &str,
        req: &CreateOrderRequest,
    ) -> Result<Order, AppError> {
        self.send_authed_envelope(Method::POST, "/v2/order", token, Some(req))
            .await
    }

    pub async fn update_order(
        &self,
        token: &str,
        id: &str,
        req: &UpdateOrderRequest,
    ) -> Result<Order, AppError> {
        let path = format!("/v2/order/{id}");
        self.send_authed_envelope(Method::PATCH, &path, token, Some(req))
            .await
    }

    pub async fn close_order(
        &self,
        token: &str,
        id: &str,
        quantity: u32,
    ) -> Result<Transaction, AppError> {
        let path = format!("/v2/order/{id}/close");
        let req = CloseOrderRequest { quantity };
        self.send_authed_envelope(Method::POST, &path, token, Some(&req))
            .await
    }

    pub async fn delete_order(&self, token: &str, id: &str) -> Result<(), AppError> {
        let path = format!("/v2/order/{id}");
        self.send_authed_raw::<()>(Method::DELETE, &path, token, None)
            .await?;
        Ok(())
    }

    pub async fn get_riven_weapons(&self) -> Result<Vec<RivenWeapon>, AppError> {
        let raw: Vec<WfmRivenWeaponV2Raw> = self.get_public_envelope("/v2/riven/weapons").await?;
        let mut weapons: Vec<RivenWeapon> = raw
            .into_iter()
            .map(|w| {
                let en = w.i18n.and_then(|i| i.en);
                let name = en
                    .as_ref()
                    .and_then(|e| e.name.clone())
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| w.slug.replace('_', " "));
                RivenWeapon {
                    id: w.id,
                    slug: w.slug,
                    name,
                    group: w.group,
                    riven_type: w.riven_type,
                    disposition: w.disposition,
                    req_mastery_rank: w.req_mastery_rank,
                    icon: en.as_ref().and_then(|e| e.icon.clone()),
                    thumb: en.as_ref().and_then(|e| e.thumb.clone()),
                }
            })
            .collect();
        weapons.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        Ok(weapons)
    }

    pub async fn get_riven_attributes(&self) -> Result<Vec<RivenAttributeMeta>, AppError> {
        let raw: Vec<WfmRivenAttributeV2Raw> =
            self.get_public_envelope("/v2/riven/attributes").await?;
        let mut attrs: Vec<RivenAttributeMeta> = raw
            .into_iter()
            .map(|a| {
                let en = a.i18n.and_then(|i| i.en);
                let name = en
                    .as_ref()
                    .and_then(|e| e.effect.clone().or_else(|| e.name.clone()))
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| a.slug.replace('_', " "));
                RivenAttributeMeta {
                    id: a.id,
                    slug: a.slug,
                    name,
                    group: a.group,
                    prefix: a.prefix,
                    suffix: a.suffix,
                    unit: a.unit,
                    positive_only: a.positive_only,
                    positive_is_negative: a.positive_is_negative,
                    exclusive_to: a.exclusive_to,
                }
            })
            .collect();
        attrs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        Ok(attrs)
    }

    /// Searches Warframe.market v1 riven auctions.
    /// Always sends `sort_by=price_asc` (never `create_desc`, which WFM rejects with HTTP 400).
    pub async fn search_riven_auctions(
        &self,
        query: &WfmRivenAuctionQuery,
    ) -> Result<Vec<WfmRivenAuctionRaw>, AppError> {
        let mut url = Url::parse(&self.url("/v1/auctions/search"))
            .map_err(|e| AppError::Internal(format!("Invalid WFM auctions URL: {e}")))?;
        {
            let mut pairs = url.query_pairs_mut();
            pairs.append_pair("type", "riven");
            pairs.append_pair("sort_by", "price_asc");
            if let Some(ws) = query
                .weapon_url_name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                pairs.append_pair("weapon_url_name", ws);
            }
            if !query.positive_stats.is_empty() {
                pairs.append_pair("positive_stats", &query.positive_stats.join(","));
            }
            if let Some(neg) = query
                .negative_stat
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                pairs.append_pair("negative_stats", neg);
            } else if query.must_have_negative {
                pairs.append_pair("negative_stats", "has");
            }
            if let Some(min_r) = query.re_rolls_min {
                pairs.append_pair("re_rolls_min", &min_r.to_string());
            }
            if let Some(max_r) = query.re_rolls_max {
                pairs.append_pair("re_rolls_max", &max_r.to_string());
            }
        }

        self.limiter.acquire().await;
        let resp = self.api_client().get(url).send().await?;
        let body = self.check_response(resp, false).await?;
        let envelope: WfmAuctionSearchEnvelope = serde_json::from_str(&body)?;
        Ok(envelope.payload.auctions)
    }

    pub async fn get_external_json_text(&self, raw_url: &str) -> Result<String, AppError> {
        let url = validate_external_json_url(raw_url)?;
        let resp = self
            .asset_client()
            .get(url)
            .header(ACCEPT, HeaderValue::from_static("application/json"))
            .send()
            .await?;
        let status = resp.status();
        if !status.is_success() {
            return Err(AppError::Api {
                status: status.as_u16(),
                message: format!("External JSON fetch returned HTTP {}", status.as_u16()),
            });
        }
        if let Some(len) = resp.content_length() {
            if len as usize > MAX_EXTERNAL_JSON_BYTES {
                return Err(AppError::Validation(format!(
                    "External JSON exceeds size limit ({len} bytes)"
                )));
            }
        }
        let bytes = resp.bytes().await?;
        if bytes.len() > MAX_EXTERNAL_JSON_BYTES {
            return Err(AppError::Validation(format!(
                "External JSON exceeds size limit ({} bytes)",
                bytes.len()
            )));
        }
        String::from_utf8(bytes.to_vec())
            .map_err(|e| AppError::Api {
                status: 502,
                message: format!("Invalid UTF-8 in external JSON: {e}"),
            })
    }
}

#[derive(Debug, Clone, Default)]
pub struct WfmRivenAuctionQuery {
    pub weapon_url_name: Option<String>,
    pub positive_stats: Vec<String>,
    pub negative_stat: Option<String>,
    pub must_have_negative: bool,
    pub re_rolls_min: Option<u32>,
    pub re_rolls_max: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct WfmRivenWeaponI18nEn {
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    icon: Option<String>,
    #[serde(default)]
    thumb: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WfmRivenWeaponI18n {
    #[serde(default)]
    en: Option<WfmRivenWeaponI18nEn>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WfmRivenWeaponV2Raw {
    id: String,
    slug: String,
    #[serde(default)]
    group: Option<String>,
    #[serde(default)]
    riven_type: Option<String>,
    #[serde(default)]
    disposition: Option<f64>,
    #[serde(default)]
    req_mastery_rank: Option<u8>,
    #[serde(default)]
    i18n: Option<WfmRivenWeaponI18n>,
}

#[derive(Debug, Deserialize)]
struct WfmRivenAttrI18nEn {
    #[serde(default)]
    effect: Option<String>,
    #[serde(default)]
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct WfmRivenAttrI18n {
    #[serde(default)]
    en: Option<WfmRivenAttrI18nEn>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WfmRivenAttributeV2Raw {
    id: String,
    slug: String,
    #[serde(default)]
    group: Option<String>,
    #[serde(default)]
    prefix: Option<String>,
    #[serde(default)]
    suffix: Option<String>,
    #[serde(default)]
    unit: Option<String>,
    #[serde(default)]
    positive_only: bool,
    #[serde(default)]
    positive_is_negative: bool,
    #[serde(default)]
    exclusive_to: Vec<String>,
    #[serde(default)]
    i18n: Option<WfmRivenAttrI18n>,
}

#[derive(Debug, Deserialize)]
struct WfmAuctionSearchEnvelope {
    payload: WfmAuctionSearchPayload,
}

#[derive(Debug, Deserialize)]
struct WfmAuctionSearchPayload {
    #[serde(default)]
    auctions: Vec<WfmRivenAuctionRaw>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WfmRivenAuctionAttrRaw {
    #[serde(default)]
    pub url_name: String,
    #[serde(default)]
    pub value: f64,
    #[serde(default)]
    pub positive: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WfmRivenAuctionItemRaw {
    #[serde(default)]
    pub weapon_url_name: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub mastery_level: Option<u8>,
    #[serde(default)]
    pub mod_rank: Option<u8>,
    #[serde(default)]
    pub re_rolls: Option<u32>,
    #[serde(default)]
    pub polarity: Option<String>,
    #[serde(default)]
    pub attributes: Vec<WfmRivenAuctionAttrRaw>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WfmRivenAuctionOwnerRaw {
    #[serde(default)]
    pub ingame_name: String,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub reputation: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WfmRivenAuctionRaw {
    pub id: String,
    #[serde(default)]
    pub buyout_price: Option<u32>,
    #[serde(default)]
    pub starting_price: Option<u32>,
    #[serde(default)]
    pub top_bid: Option<u32>,
    #[serde(default)]
    pub is_direct_sell: bool,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub created: Option<String>,
    #[serde(default)]
    pub updated: Option<String>,
    #[serde(default)]
    pub visible: Option<bool>,
    #[serde(default)]
    pub closed: Option<bool>,
    pub item: WfmRivenAuctionItemRaw,
    pub owner: WfmRivenAuctionOwnerRaw,
}

pub fn map_wfm_auction_to_listing(
    a: WfmRivenAuctionRaw,
    weapons: &[RivenWeapon],
    attrs: &[RivenAttributeMeta],
) -> RivenListing {
    let (weapon_slug, weapon_name, weapon_thumb) =
        weapon_name_to_slug(&a.item.weapon_url_name, weapons);
    let riven_name = a.item.name.trim().to_string();
    let seller_name = a.owner.ingame_name.trim().to_string();
    let seller_status = match a
        .owner
        .status
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase())
        .as_deref()
    {
        Some("ingame") => RivenSellerStatus::Ingame,
        Some("online") => RivenSellerStatus::Online,
        Some("offline") | Some("invisible") => RivenSellerStatus::Offline,
        _ => RivenSellerStatus::Unknown,
    };

    let price = a.buyout_price.or(a.starting_price).filter(|&p| p > 0);
    let listing_url = format!("https://warframe.market/auction/{}", a.id);
    let whisper_message = match price {
        Some(p) => format!(
            "/w {seller_name} Hi, I am interested in buying your {weapon_name} {riven_name} riven for {p}p (warframe.market)"
        ),
        None => format!(
            "/w {seller_name} Hi, I am interested in buying your {weapon_name} {riven_name} riven that you sell on warframe.market"
        ),
    };

    let attributes = a
        .item
        .attributes
        .into_iter()
        .map(|attr| {
            let meta = attrs
                .iter()
                .find(|m| m.slug.eq_ignore_ascii_case(&attr.url_name));
            RivenListingAttr {
                name: meta
                    .map(|m| m.name.clone())
                    .unwrap_or_else(|| attr.url_name.replace('_', " ")),
                unit: meta.and_then(|m| m.unit.clone()),
                positive_is_negative: meta
                    .map(|m| m.positive_is_negative)
                    .unwrap_or_else(|| attr.url_name == "recoil"),
                slug: attr.url_name,
                value: attr.value,
                positive: attr.positive,
                matched: false,
            }
        })
        .collect();

    RivenListing {
        id: a.id,
        source: RivenSource::WarframeMarket,
        weapon_slug,
        weapon_name,
        weapon_thumb,
        riven_name,
        price,
        starting_price: a.starting_price.filter(|&p| p > 0),
        buyout_price: a.buyout_price.filter(|&p| p > 0),
        top_bid: a.top_bid.filter(|&p| p > 0),
        is_direct_sell: a.is_direct_sell,
        mastery_level: a.item.mastery_level,
        mod_rank: a.item.mod_rank,
        rerolls: a.item.re_rolls,
        polarity: a.item.polarity,
        attributes,
        match_percent: 0,
        seller_name,
        seller_status,
        seller_reputation: a.owner.reputation,
        listing_url,
        whisper_message,
        note: a.note.filter(|s| !s.trim().is_empty()),
        created_at: a.created,
        updated_at: a.updated,
        age_label: None,
    }
}

/// Filter, sort, and summarize competing orders for a market check.
pub fn compute_market_check(
    my_order: &Order,
    all_orders: &[OrderWithUser],
    my_user_id: Option<&str>,
) -> MarketCheckResult {
    let mut competitors: Vec<OrderWithUser> = all_orders
        .iter()
        .filter(|o| {
            o.order.visible
                && o.user.status == UserStatus::Ingame
                && o.order.order_type == my_order.order_type
                && o.order.id != my_order.id
                && my_user_id.map_or(true, |uid| o.user.id != uid)
                && o.order.rank == my_order.rank
                && o.order.charges == my_order.charges
                && o.order.subtype == my_order.subtype
                && o.order.amber_stars == my_order.amber_stars
                && o.order.cyan_stars == my_order.cyan_stars
        })
        .cloned()
        .collect();

    match my_order.order_type {
        OrderType::Sell => competitors.sort_by_key(|o| o.order.platinum),
        OrderType::Buy => competitors.sort_by(|a, b| b.order.platinum.cmp(&a.order.platinum)),
    }

    competitors.truncate(5);

    let best = competitors.first().map(|o| o.order.platinum);
    let beat_price = best.map(|p| match my_order.order_type {
        OrderType::Sell => p.saturating_sub(1).max(1),
        OrderType::Buy => p + 1,
    });

    MarketCheckResult {
        competitors,
        match_price: best,
        beat_price,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wfm::models::UserShort;

    fn make_order(
        id: &str,
        order_type: OrderType,
        platinum: u32,
        visible: bool,
        rank: Option<u8>,
        subtype: Option<&str>,
    ) -> Order {
        Order {
            id: id.to_string(),
            order_type,
            platinum,
            quantity: 1,
            per_trade: None,
            visible,
            rank,
            charges: None,
            subtype: subtype.map(str::to_string),
            amber_stars: None,
            cyan_stars: None,
            created_at: None,
            updated_at: None,
            item_id: "item-1".to_string(),
        }
    }

    fn make_order_with_user(
        id: &str,
        user_id: &str,
        order_type: OrderType,
        platinum: u32,
        visible: bool,
        status: UserStatus,
        rank: Option<u8>,
    ) -> OrderWithUser {
        OrderWithUser {
            order: make_order(id, order_type, platinum, visible, rank, None),
            user: UserShort {
                id: user_id.to_string(),
                ingame_name: format!("Tenno_{user_id}"),
                slug: format!("tenno_{user_id}"),
                avatar: None,
                reputation: 1,
                platform: "pc".to_string(),
                crossplay: true,
                locale: Some("en".to_string()),
                status,
                last_seen: None,
            },
        }
    }

    #[test]
    fn normalize_token_variants() {
        assert_eq!(normalize_token("Bearer abc.def.ghi"), "abc.def.ghi");
        assert_eq!(normalize_token("bearer   abc.def.ghi  "), "abc.def.ghi");
        assert_eq!(normalize_token("JWT xyz.123"), "xyz.123");
        assert_eq!(normalize_token("jwt  xyz.123\n"), "xyz.123");
        assert_eq!(normalize_token("  plain.token  "), "plain.token");
        assert_eq!(normalize_token(""), "");
    }

    #[test]
    fn normalize_asset_path_variants() {
        assert_eq!(
            normalize_asset_path("items/images/en/thumbs/a.webp").as_deref(),
            Some("items/images/en/thumbs/a.webp")
        );
        assert_eq!(
            normalize_asset_path("/items/images/en/a.png").as_deref(),
            Some("items/images/en/a.png")
        );
        assert_eq!(
            normalize_asset_path("https://warframe.market/static/assets/items/images/en/a.png").as_deref(),
            Some("items/images/en/a.png")
        );
        assert!(normalize_asset_path("../secret").is_none());
        assert!(normalize_asset_path("items\\a.png").is_none());
        assert!(normalize_asset_path("https://evil.example/a.png").is_none());
        assert!(normalize_asset_path("   ").is_none());
    }

    #[test]
    fn deserialize_v2_items_envelope() {
        let json = r#"{
            "apiVersion": "0.18.0",
            "data": [
                {
                    "id": "54a73e6de779893a797fff33",
                    "slug": "ash_prime_set",
                    "tags": ["warframe", "prime", "set"],
                    "vaulted": true,
                    "i18n": {
                        "en": {
                            "name": "Ash Prime Set",
                            "thumb": "items/images/en/thumbs/ash_prime_set.png"
                        }
                    }
                }
            ],
            "error": null
        }"#;
        let parsed: ApiEnvelope<Vec<ItemShort>> = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.api_version.as_deref(), Some("0.18.0"));
        assert_eq!(parsed.data.len(), 1);
        assert_eq!(parsed.data[0].slug, "ash_prime_set");
        assert_eq!(parsed.data[0].vaulted, Some(true));
        assert_eq!(
            parsed.data[0].i18n.en.as_ref().unwrap().name,
            "Ash Prime Set"
        );
    }

    #[test]
    fn deserialize_v2_item_orders_envelope() {
        let json = r#"{
            "apiVersion": "0.18.0",
            "data": [
                {
                    "id": "ord-1",
                    "type": "sell",
                    "platinum": 120,
                    "quantity": 2,
                    "visible": true,
                    "rank": 10,
                    "createdAt": "2026-01-01T00:00:00Z",
                    "updatedAt": "2026-01-02T00:00:00Z",
                    "itemId": "item-1",
                    "user": {
                        "id": "user-1",
                        "ingameName": "VoltMain",
                        "slug": "voltmain",
                        "reputation": 42,
                        "platform": "pc",
                        "crossplay": true,
                        "status": "ingame"
                    }
                }
            ],
            "error": null
        }"#;
        let parsed: ApiEnvelope<Vec<OrderWithUser>> = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.data.len(), 1);
        assert_eq!(parsed.data[0].order.order_type, OrderType::Sell);
        assert_eq!(parsed.data[0].order.platinum, 120);
        assert_eq!(parsed.data[0].order.rank, Some(10));
        assert_eq!(parsed.data[0].user.status, UserStatus::Ingame);
        assert_eq!(parsed.data[0].user.ingame_name, "VoltMain");
    }

    #[test]
    fn deserialize_v2_my_orders_envelope() {
        let json = r#"{
            "apiVersion": "0.18.0",
            "data": [
                {
                    "id": "my-1",
                    "type": "buy",
                    "platinum": 50,
                    "quantity": 3,
                    "visible": false,
                    "itemId": "item-2"
                }
            ],
            "error": null
        }"#;
        let parsed: ApiEnvelope<Vec<Order>> = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.data.len(), 1);
        assert_eq!(parsed.data[0].order_type, OrderType::Buy);
        assert!(!parsed.data[0].visible);
    }

    #[test]
    fn deserialize_v2_me_envelope() {
        let json = r#"{
            "apiVersion": "0.18.0",
            "data": {
                "id": "me-1",
                "ingameName": "Ordis",
                "slug": "ordis",
                "reputation": 99,
                "masteryLevel": 30,
                "platform": "pc",
                "crossplay": true,
                "status": "online"
            },
            "error": null
        }"#;
        let parsed: ApiEnvelope<UserPrivate> = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.data.id, "me-1");
        assert_eq!(parsed.data.ingame_name, "Ordis");
        assert_eq!(parsed.data.status, UserStatus::Online);
    }

    #[test]
    fn deserialize_v2_items_with_sub_icon_and_max_charges() {
        let json = r#"{
            "apiVersion": "0.18.0",
            "data": [
                {
                    "id": "tipedo-bp-1",
                    "slug": "tipedo_prime_blueprint",
                    "tags": ["prime", "weapon", "blueprint"],
                    "i18n": {
                        "en": {
                            "name": "Tipedo Prime Blueprint",
                            "icon": "items/images/en/tipedo_prime_set.png",
                            "thumb": "items/images/en/thumbs/tipedo_prime_set.png",
                            "subIcon": "sub_icons/blueprint_128x128.png"
                        }
                    }
                },
                {
                    "id": "charged-1",
                    "slug": "requiem_mod_example",
                    "tags": ["mod"],
                    "maxCharges": 3,
                    "i18n": {
                        "en": {
                            "name": "Requiem Mod Example"
                        }
                    }
                }
            ],
            "error": null
        }"#;
        let parsed: ApiEnvelope<Vec<ItemShort>> = serde_json::from_str(json).unwrap();
        assert_eq!(parsed.data.len(), 2);
        assert_eq!(
            parsed.data[0].i18n.en.as_ref().and_then(|e| e.sub_icon.as_deref()),
            Some("sub_icons/blueprint_128x128.png")
        );
        assert_eq!(parsed.data[1].max_charges, Some(3));
    }

    #[test]
    fn market_check_sell_filters_sorts_caps_and_floors_at_1() {
        let my_order = make_order("mine", OrderType::Sell, 50, true, Some(5), None);
        let all = vec![
            // Filtered out: same order id
            make_order_with_user("mine", "u0", OrderType::Sell, 1, true, UserStatus::Ingame, Some(5)),
            // Filtered out: same user id
            make_order_with_user("o-self", "me", OrderType::Sell, 1, true, UserStatus::Ingame, Some(5)),
            // Filtered out: offline/invisible
            make_order_with_user("o-off", "u1", OrderType::Sell, 2, true, UserStatus::Invisible, Some(5)),
            // Filtered out: online (not ingame)
            make_order_with_user("o-on", "u2", OrderType::Sell, 3, true, UserStatus::Online, Some(5)),
            // Filtered out: hidden
            make_order_with_user("o-hid", "u3", OrderType::Sell, 4, false, UserStatus::Ingame, Some(5)),
            // Filtered out: wrong type
            make_order_with_user("o-buy", "u4", OrderType::Buy, 100, true, UserStatus::Ingame, Some(5)),
            // Filtered out: wrong rank
            make_order_with_user("o-rk", "u5", OrderType::Sell, 5, true, UserStatus::Ingame, Some(0)),
            // Valid competitors (7 of them to test top-5 cap)
            make_order_with_user("o-70", "u6", OrderType::Sell, 70, true, UserStatus::Ingame, Some(5)),
            make_order_with_user("o-30", "u7", OrderType::Sell, 30, true, UserStatus::Ingame, Some(5)),
            make_order_with_user("o-60", "u8", OrderType::Sell, 60, true, UserStatus::Ingame, Some(5)),
            make_order_with_user("o-10", "u9", OrderType::Sell, 10, true, UserStatus::Ingame, Some(5)),
            make_order_with_user("o-50", "u10", OrderType::Sell, 50, true, UserStatus::Ingame, Some(5)),
            make_order_with_user("o-20", "u11", OrderType::Sell, 20, true, UserStatus::Ingame, Some(5)),
            make_order_with_user("o-40", "u12", OrderType::Sell, 40, true, UserStatus::Ingame, Some(5)),
        ];

        let res = compute_market_check(&my_order, &all, Some("me"));
        let prices: Vec<u32> = res.competitors.iter().map(|o| o.order.platinum).collect();
        assert_eq!(prices, vec![10, 20, 30, 40, 50]);
        assert_eq!(res.match_price, Some(10));
        assert_eq!(res.beat_price, Some(9));

        // 1p floor check on sell order
        let floor_all = vec![make_order_with_user(
            "o-1",
            "u99",
            OrderType::Sell,
            1,
            true,
            UserStatus::Ingame,
            Some(5),
        )];
        let floor_res = compute_market_check(&my_order, &floor_all, Some("me"));
        assert_eq!(floor_res.match_price, Some(1));
        assert_eq!(floor_res.beat_price, Some(1));
    }

    #[test]
    fn market_check_buy_sorts_desc_and_adds_one() {
        let my_order = make_order("mine", OrderType::Buy, 40, true, None, None);
        let all = vec![
            make_order_with_user("b-10", "u1", OrderType::Buy, 10, true, UserStatus::Ingame, None),
            make_order_with_user("b-80", "u2", OrderType::Buy, 80, true, UserStatus::Ingame, None),
            make_order_with_user("b-50", "u3", OrderType::Buy, 50, true, UserStatus::Ingame, None),
            make_order_with_user("b-30", "u4", OrderType::Buy, 30, true, UserStatus::Ingame, None),
            make_order_with_user("b-70", "u5", OrderType::Buy, 70, true, UserStatus::Ingame, None),
            make_order_with_user("b-20", "u6", OrderType::Buy, 20, true, UserStatus::Ingame, None),
        ];

        let res = compute_market_check(&my_order, &all, None);
        let prices: Vec<u32> = res.competitors.iter().map(|o| o.order.platinum).collect();
        assert_eq!(prices, vec![80, 70, 50, 30, 20]);
        assert_eq!(res.match_price, Some(80));
        assert_eq!(res.beat_price, Some(81));
    }

    #[test]
    fn http_client_builds_for_system_direct_and_custom_proxies() {
        let client = WfmHttpClient::new_with_proxy(&ProxySettings {
            mode: ProxyMode::System,
            url: String::new(),
        })
        .expect("system proxy client");

        client
            .apply_proxy(&ProxySettings {
                mode: ProxyMode::Direct,
                url: String::new(),
            })
            .expect("direct client");

        client
            .apply_proxy(&ProxySettings {
                mode: ProxyMode::Custom,
                url: "127.0.0.1:7890".to_string(),
            })
            .expect("custom proxy client");

        assert!(client
            .apply_proxy(&ProxySettings {
                mode: ProxyMode::Custom,
                url: "socks5://127.0.0.1:1080".to_string(),
            })
            .is_err());

        assert!(client
            .apply_proxy(&ProxySettings {
                mode: ProxyMode::Custom,
                url: "   ".to_string(),
            })
            .is_err());
    }

    #[test]
    fn validate_external_json_url_allowlist() {
        assert!(validate_external_json_url(
            "https://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Primary.json"
        )
        .is_ok());
        assert!(validate_external_json_url(
            "https://cdn.jsdelivr.net/gh/WFCD/warframe-items@master/data/json/Primary.json"
        )
        .is_ok());

        assert!(matches!(
            validate_external_json_url(
                "http://raw.githubusercontent.com/WFCD/warframe-items/master/data/json/Primary.json"
            ),
            Err(AppError::Validation(_))
        ));
        assert!(matches!(
            validate_external_json_url("https://evil.example.com/a.json"),
            Err(AppError::Validation(_))
        ));
        assert!(matches!(
            validate_external_json_url("not a url"),
            Err(AppError::Validation(_))
        ));
    }

    #[tokio::test]
    #[ignore = "hits live api.warframe.market read-only endpoints"]
    async fn live_wfm_v2_smoke() {
        let client = WfmHttpClient::new().expect("http client init");
        let items = client.get_items().await.expect("GET /v2/items");
        assert!(items.len() > 1000, "expected >1000 items, got {}", items.len());

        let orders = client
            .get_item_orders("nikana_prime_set")
            .await
            .expect("GET /v2/orders/item/nikana_prime_set");
        assert!(
            !orders.is_empty(),
            "expected at least 1 order for nikana_prime_set"
        );
        println!(
            "Live smoke OK: {} items, {} orders for nikana_prime_set",
            items.len(),
            orders.len()
        );
    }
}
