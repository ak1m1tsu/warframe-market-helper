use serde::{Deserialize, Serialize};

fn default_platform() -> String {
    "pc".to_string()
}

fn default_true() -> bool {
    true
}

fn default_per_trade() -> u32 {
    1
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
    #[serde(default = "default_per_trade")]
    pub per_trade: u32,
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

impl CreateOrderRequest {
    pub fn validate(&self) -> Result<(), String> {
        if self.item_id.trim().is_empty() {
            return Err("Item ID is required".to_string());
        }
        if self.platinum < 1 {
            return Err("Platinum must be at least 1".to_string());
        }
        if self.quantity < 1 {
            return Err("Quantity must be at least 1".to_string());
        }
        if self.per_trade < 1 {
            return Err("Per Trade must be at least 1".to_string());
        }
        if self.quantity < self.per_trade {
            return Err(format!(
                "Quantity ({}) must be at least Per Trade ({})",
                self.quantity, self.per_trade
            ));
        }
        if self.per_trade > 1 && self.quantity % self.per_trade != 0 {
            return Err(format!(
                "Quantity ({}) must be a multiple of Per Trade ({})",
                self.quantity, self.per_trade
            ));
        }
        Ok(())
    }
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
    #[serde(default = "default_true")]
    pub notify_riven_sniper: bool,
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
            notify_riven_sniper: true,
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
    #[serde(default = "default_true")]
    pub notify_riven_sniper: bool,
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum UpdateChannel {
    Stable,
    Dev,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSettings {
    #[serde(default = "default_true")]
    pub auto_check_enabled: bool,
    #[serde(default)]
    pub include_dev_builds: bool,
}

impl Default for UpdateSettings {
    fn default() -> Self {
        Self {
            auto_check_enabled: true,
            include_dev_builds: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAvailableInfo {
    pub version: String,
    pub display_tag: String,
    pub channel: UpdateChannel,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pub_date: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UpdateCheckStatus {
    UpToDate,
    Available,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub status: UpdateCheckStatus,
    pub current_version: String,
    pub current_display_tag: String,
    pub current_channel: UpdateChannel,
    pub checked_at_ms: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub update: Option<UpdateAvailableInfo>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum UpdateProgressStage {
    Started,
    Downloading,
    Installing,
    Finished,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub stage: UpdateProgressStage,
    pub downloaded_bytes: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total_bytes: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub percent: Option<u8>,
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

    fn base_create_req() -> CreateOrderRequest {
        CreateOrderRequest {
            item_id: "item-123".to_string(),
            order_type: OrderType::Sell,
            platinum: 10,
            quantity: 12,
            visible: true,
            per_trade: 1,
            rank: None,
            charges: None,
            subtype: None,
            amber_stars: None,
            cyan_stars: None,
        }
    }

    #[test]
    fn create_order_request_always_serializes_per_trade_and_defaults_to_one() {
        let single_json = serde_json::to_value(base_create_req()).unwrap();
        assert_eq!(single_json.get("perTrade").and_then(|v| v.as_u64()), Some(1));

        let omitted: CreateOrderRequest = serde_json::from_str(
            r#"{"itemId":"item-123","type":"sell","platinum":10,"quantity":1,"visible":true}"#,
        )
        .unwrap();
        assert_eq!(omitted.per_trade, 1);
        let reserialized = serde_json::to_value(omitted).unwrap();
        assert_eq!(reserialized.get("perTrade").and_then(|v| v.as_u64()), Some(1));

        let mut bulk = base_create_req();
        bulk.per_trade = 6;
        let bulk_json = serde_json::to_value(bulk).unwrap();
        assert_eq!(bulk_json.get("perTrade").and_then(|v| v.as_u64()), Some(6));
    }

    #[test]
    fn create_order_request_validation() {
        // Valid single sell/buy
        assert!(base_create_req().validate().is_ok());
        let mut single_buy = base_create_req();
        single_buy.order_type = OrderType::Buy;
        single_buy.per_trade = 1;
        assert!(single_buy.validate().is_ok());

        // Valid bulk sell/buy
        let mut bulk_sell = base_create_req();
        bulk_sell.per_trade = 6;
        bulk_sell.quantity = 18;
        assert!(bulk_sell.validate().is_ok());

        let mut bulk_buy = base_create_req();
        bulk_buy.order_type = OrderType::Buy;
        bulk_buy.per_trade = 3;
        bulk_buy.quantity = 9;
        assert!(bulk_buy.validate().is_ok());

        // Invalid item_id
        let mut bad_item = base_create_req();
        bad_item.item_id = "   ".to_string();
        assert!(bad_item.validate().is_err());

        // Invalid platinum
        let mut bad_plat = base_create_req();
        bad_plat.platinum = 0;
        assert!(bad_plat.validate().is_err());

        // Invalid quantity
        let mut bad_qty = base_create_req();
        bad_qty.quantity = 0;
        assert!(bad_qty.validate().is_err());

        // Invalid per_trade == 0
        let mut bad_per_zero = base_create_req();
        bad_per_zero.per_trade = 0;
        assert!(bad_per_zero.validate().is_err());

        // Invalid quantity < per_trade
        let mut bad_less = base_create_req();
        bad_less.per_trade = 6;
        bad_less.quantity = 4;
        assert!(bad_less.validate().is_err());

        // Invalid non-multiple quantity
        let mut bad_multiple = base_create_req();
        bad_multiple.per_trade = 6;
        bad_multiple.quantity = 10;
        assert!(bad_multiple.validate().is_err());
    }

    #[test]
    fn update_models_serialize_camel_case_and_skip_none() {
        assert_eq!(
            serde_json::to_value(UpdateSettings::default()).unwrap(),
            serde_json::json!({
                "autoCheckEnabled": true,
                "includeDevBuilds": false
            })
        );

        let info = UpdateAvailableInfo {
            version: "0.2.0".to_string(),
            display_tag: "v0.2.0".to_string(),
            channel: UpdateChannel::Stable,
            pub_date: None,
            notes: None,
        };
        let info_val = serde_json::to_value(&info).unwrap();
        let info_obj = info_val.as_object().unwrap();
        assert_eq!(
            info_obj.get("version").and_then(|v| v.as_str()),
            Some("0.2.0")
        );
        assert_eq!(
            info_obj.get("displayTag").and_then(|v| v.as_str()),
            Some("v0.2.0")
        );
        assert_eq!(
            info_obj.get("channel").and_then(|v| v.as_str()),
            Some("stable")
        );
        assert!(!info_obj.contains_key("pubDate"));
        assert!(!info_obj.contains_key("notes"));

        let check_res = UpdateCheckResult {
            status: UpdateCheckStatus::UpToDate,
            current_version: "0.1.0".to_string(),
            current_display_tag: "v0.1.0".to_string(),
            current_channel: UpdateChannel::Stable,
            checked_at_ms: 1_700_000_000_000,
            update: None,
        };
        let res_val = serde_json::to_value(&check_res).unwrap();
        let res_obj = res_val.as_object().unwrap();
        assert_eq!(
            res_obj.get("status").and_then(|v| v.as_str()),
            Some("up_to_date")
        );
        assert_eq!(
            res_obj.get("currentVersion").and_then(|v| v.as_str()),
            Some("0.1.0")
        );
        assert_eq!(
            res_obj.get("currentDisplayTag").and_then(|v| v.as_str()),
            Some("v0.1.0")
        );
        assert_eq!(
            res_obj.get("currentChannel").and_then(|v| v.as_str()),
            Some("stable")
        );
        assert_eq!(
            res_obj.get("checkedAtMs").and_then(|v| v.as_i64()),
            Some(1_700_000_000_000i64)
        );
        assert!(!res_obj.contains_key("update"));

        assert_eq!(
            serde_json::to_value(UpdateCheckStatus::Available).unwrap(),
            serde_json::json!("available")
        );
        assert_eq!(
            serde_json::to_value(UpdateChannel::Dev).unwrap(),
            serde_json::json!("dev")
        );

        let progress = UpdateProgressEvent {
            stage: UpdateProgressStage::Downloading,
            downloaded_bytes: 2048,
            total_bytes: None,
            percent: None,
        };
        let prog_val = serde_json::to_value(&progress).unwrap();
        let prog_obj = prog_val.as_object().unwrap();
        assert_eq!(
            prog_obj.get("stage").and_then(|v| v.as_str()),
            Some("downloading")
        );
        assert_eq!(
            prog_obj.get("downloadedBytes").and_then(|v| v.as_u64()),
            Some(2048)
        );
        assert!(!prog_obj.contains_key("totalBytes"));
        assert!(!prog_obj.contains_key("percent"));

        assert_eq!(
            serde_json::to_value(UpdateProgressStage::Started).unwrap(),
            serde_json::json!("started")
        );
        assert_eq!(
            serde_json::to_value(UpdateProgressStage::Installing).unwrap(),
            serde_json::json!("installing")
        );
        assert_eq!(
            serde_json::to_value(UpdateProgressStage::Finished).unwrap(),
            serde_json::json!("finished")
        );
    }
}
