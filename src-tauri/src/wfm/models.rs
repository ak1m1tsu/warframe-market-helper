use serde::{Deserialize, Serialize};

fn default_platform() -> String {
    "pc".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ApiEnvelope<T> {
    #[serde(rename = "apiVersion", default)]
    pub api_version: Option<String>,
    pub data: T,
    #[serde(default)]
    pub error: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ItemI18nEntry {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thumb: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ItemI18n {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub en: Option<ItemI18nEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemShort {
    pub id: String,
    pub slug: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_rank: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subtypes: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_amber_stars: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_cyan_stars: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bulk_tradable: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vaulted: Option<bool>,
    #[serde(default)]
    pub i18n: ItemI18n,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UserStatus {
    #[default]
    #[serde(alias = "offline")]
    Invisible,
    Online,
    Ingame,
}

impl UserStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            UserStatus::Invisible => "invisible",
            UserStatus::Online => "online",
            UserStatus::Ingame => "ingame",
        }
    }

    pub fn display_label(self) -> &'static str {
        match self {
            UserStatus::Invisible => "Invisible",
            UserStatus::Online => "Online",
            UserStatus::Ingame => "In-Game",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum OrderType {
    Buy,
    Sell,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserShort {
    pub id: String,
    pub ingame_name: String,
    pub slug: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub avatar: Option<String>,
    #[serde(default)]
    pub reputation: i32,
    #[serde(default = "default_platform")]
    pub platform: String,
    #[serde(default = "default_true")]
    pub crossplay: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub locale: Option<String>,
    #[serde(default)]
    pub status: UserStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_seen: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserPrivate {
    pub id: String,
    pub ingame_name: String,
    pub slug: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub avatar: Option<String>,
    #[serde(default)]
    pub reputation: i32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mastery_level: Option<u32>,
    #[serde(default = "default_platform")]
    pub platform: String,
    #[serde(default = "default_true")]
    pub crossplay: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub locale: Option<String>,
    #[serde(default)]
    pub status: UserStatus,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Order {
    pub id: String,
    #[serde(rename = "type")]
    pub order_type: OrderType,
    pub platinum: u32,
    pub quantity: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub per_trade: Option<u32>,
    #[serde(default = "default_true")]
    pub visible: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rank: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub charges: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subtype: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub amber_stars: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cyan_stars: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
    pub item_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OrderWithUser {
    #[serde(flatten)]
    pub order: Order,
    pub user: UserShort,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateOrderRequest {
    pub item_id: String,
    #[serde(rename = "type")]
    pub order_type: OrderType,
    pub platinum: u32,
    pub quantity: u32,
    pub visible: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub per_trade: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rank: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub charges: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtype: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amber_stars: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cyan_stars: Option<u8>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateOrderRequest {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub platinum: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quantity: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visible: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub per_trade: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rank: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub charges: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtype: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amber_stars: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cyan_stars: Option<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CloseOrderRequest {
    pub quantity: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: String,
    #[serde(rename = "type", default, skip_serializing_if = "Option::is_none")]
    pub order_type: Option<OrderType>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub platinum: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quantity: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum WsConnectionState {
    #[default]
    Disconnected,
    Connecting,
    Authenticating,
    Connected,
    Error {
        message: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthSessionInfo {
    pub authenticated: bool,
    pub user: Option<UserPrivate>,
    pub status: UserStatus,
    pub ws_state: WsConnectionState,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketCheckResult {
    pub competitors: Vec<OrderWithUser>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub match_price: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub beat_price: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageCacheStats {
    pub file_count: u64,
    pub total_bytes: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProxyMode {
    #[default]
    System,
    Custom,
    Direct,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxySettings {
    #[serde(default)]
    pub mode: ProxyMode,
    #[serde(default)]
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordSettings {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_true")]
    pub notify_trade_closed: bool,
    #[serde(default = "default_true")]
    pub notify_auth_expired: bool,
    #[serde(default = "default_true")]
    pub notify_ws_disconnect: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mention_user_id: Option<String>,
}

impl Default for DiscordSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            notify_trade_closed: true,
            notify_auth_expired: true,
            notify_ws_disconnect: true,
            mention_user_id: None,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordDeliveryStatus {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_attempt_ms: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_success_ms: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_event: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordConfigView {
    #[serde(flatten)]
    pub settings: DiscordSettings,
    pub has_webhook_url: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub webhook_url_hint: Option<String>,
    pub delivery: DiscordDeliveryStatus,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveDiscordSettingsRequest {
    pub enabled: bool,
    pub notify_trade_closed: bool,
    pub notify_auth_expired: bool,
    pub notify_ws_disconnect: bool,
    #[serde(default)]
    pub mention_user_id: Option<String>,
    #[serde(default)]
    pub new_webhook_url: Option<String>,
    #[serde(default)]
    pub clear_webhook_url: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemsResponse {
    pub items: Vec<ItemShort>,
    pub fetched_at_unix: i64,
    pub from_cache: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemsCache {
    pub fetched_at_unix: i64,
    pub items: Vec<ItemShort>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn none_optional_fields_are_omitted_from_json() {
        let order = Order {
            id: "o1".to_string(),
            order_type: OrderType::Sell,
            platinum: 50,
            quantity: 1,
            per_trade: None,
            visible: true,
            rank: None,
            charges: None,
            subtype: None,
            amber_stars: None,
            cyan_stars: None,
            created_at: None,
            updated_at: None,
            item_id: "i1".to_string(),
        };
        let order_json = serde_json::to_value(&order).unwrap();
        let obj = order_json.as_object().unwrap();
        assert!(!obj.contains_key("rank"));
        assert!(!obj.contains_key("subtype"));
        assert!(!obj.contains_key("amberStars"));
        assert!(!obj.contains_key("cyanStars"));

        let item = ItemShort {
            id: "i1".to_string(),
            slug: "nikana_prime_set".to_string(),
            tags: vec![],
            max_rank: None,
            subtypes: None,
            max_amber_stars: None,
            max_cyan_stars: None,
            bulk_tradable: None,
            vaulted: None,
            i18n: ItemI18n::default(),
        };
        let item_json = serde_json::to_value(&item).unwrap();
        let item_obj = item_json.as_object().unwrap();
        assert!(!item_obj.contains_key("maxRank"));
        assert!(!item_obj.contains_key("subtypes"));
        assert!(!item_obj.contains_key("maxAmberStars"));
        assert!(!item_obj.contains_key("maxCyanStars"));
    }
}
