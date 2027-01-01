use serde::{Deserialize, Serialize};

pub const ITEMS_CACHE_SCHEMA_VERSION: u32 = 2;
pub const ORDER_MAX_PLATINUM: u32 = 900_000;
pub const ORDER_MAX_QUANTITY: u32 = 9_999;
pub const ORDER_MAX_PER_TRADE: u32 = 6;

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
#[serde(rename_all = "camelCase")]
pub struct ItemI18nEntry {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thumb: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sub_icon: Option<String>,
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
    pub max_charges: Option<u8>,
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

impl ItemShort {
    pub fn supports_bulk(&self) -> bool {
        self.bulk_tradable.unwrap_or(false)
    }

    pub fn max_rank_limit(&self) -> Option<u8> {
        self.max_rank.filter(|&v| v > 0)
    }

    pub fn max_charges_limit(&self) -> Option<u8> {
        self.max_charges.filter(|&v| v > 0)
    }

    pub fn allowed_subtypes(&self) -> Option<&[String]> {
        self.subtypes.as_deref().filter(|s| !s.is_empty())
    }

    pub fn max_amber_stars_limit(&self) -> Option<u8> {
        self.max_amber_stars.filter(|&v| v > 0)
    }

    pub fn max_cyan_stars_limit(&self) -> Option<u8> {
        self.max_cyan_stars.filter(|&v| v > 0)
    }

    pub fn preferred_asset_path(&self) -> Option<&str> {
        let en = self.i18n.en.as_ref()?;
        [en.sub_icon.as_deref(), en.thumb.as_deref(), en.icon.as_deref()]
            .into_iter()
            .flatten()
            .map(str::trim)
            .find(|s| !s.is_empty())
    }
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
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

impl CreateOrderRequest {
    pub fn validate(&self) -> Result<(), String> {
        if self.item_id.trim().is_empty() {
            return Err("Item ID is required".to_string());
        }
        if !(1..=ORDER_MAX_PLATINUM).contains(&self.platinum) {
            return Err(format!(
                "Platinum must be between 1 and {ORDER_MAX_PLATINUM}"
            ));
        }
        if !(1..=ORDER_MAX_QUANTITY).contains(&self.quantity) {
            return Err(format!(
                "Quantity must be between 1 and {ORDER_MAX_QUANTITY}"
            ));
        }
        if let Some(pt) = self.per_trade {
            if !(1..=ORDER_MAX_PER_TRADE).contains(&pt) {
                return Err(format!(
                    "Per Trade must be between 1 and {ORDER_MAX_PER_TRADE}"
                ));
            }
            if self.quantity < pt {
                return Err(format!(
                    "Quantity ({}) must be at least Per Trade ({pt})",
                    self.quantity
                ));
            }
            if pt > 1 && self.quantity % pt != 0 {
                return Err(format!(
                    "Quantity ({}) must be a multiple of Per Trade ({pt})",
                    self.quantity
                ));
            }
        }
        Ok(())
    }

    pub fn prepare_for_item(&self, item: &ItemShort) -> Result<CreateOrderRequest, String> {
        let mut normalized = self.clone();
        if normalized.item_id.trim().is_empty() {
            return Err("Item ID is required".to_string());
        }
        if !(1..=ORDER_MAX_PLATINUM).contains(&normalized.platinum) {
            return Err(format!(
                "Platinum must be between 1 and {ORDER_MAX_PLATINUM}"
            ));
        }
        if !(1..=ORDER_MAX_QUANTITY).contains(&normalized.quantity) {
            return Err(format!(
                "Quantity must be between 1 and {ORDER_MAX_QUANTITY}"
            ));
        }

        if item.supports_bulk() {
            let pt = normalized.per_trade.unwrap_or(1);
            if !(1..=ORDER_MAX_PER_TRADE).contains(&pt) {
                return Err(format!(
                    "Per Trade must be between 1 and {ORDER_MAX_PER_TRADE}"
                ));
            }
            if normalized.quantity < pt {
                return Err(format!(
                    "Quantity ({}) must be at least Per Trade ({pt})",
                    normalized.quantity
                ));
            }
            if pt > 1 && normalized.quantity % pt != 0 {
                return Err(format!(
                    "Quantity ({}) must be a multiple of Per Trade ({pt})",
                    normalized.quantity
                ));
            }
            normalized.per_trade = Some(pt);
        } else {
            match normalized.per_trade {
                None | Some(1) => normalized.per_trade = None,
                Some(_) => {
                    return Err(
                        "This item does not support bulk trading (perTrade)".to_string(),
                    );
                }
            }
        }

        if let Some(max) = item.max_rank_limit() {
            match normalized.rank {
                Some(r) if r <= max => {}
                Some(r) => return Err(format!("Rank ({r}) must be between 0 and {max}")),
                None => return Err(format!("Rank (0–{max}) is required for this item")),
            }
        } else if normalized.rank.is_some() {
            return Err("Rank is not allowed for this item".to_string());
        }

        if let Some(max) = item.max_charges_limit() {
            match normalized.charges {
                Some(c) if c <= max => {}
                Some(c) => return Err(format!("Charges ({c}) must be between 0 and {max}")),
                None => return Err(format!("Charges (0–{max}) is required for this item")),
            }
        } else if normalized.charges.is_some() {
            return Err("Charges are not allowed for this item".to_string());
        }

        if let Some(allowed) = item.allowed_subtypes() {
            match normalized.subtype.as_deref().map(str::trim) {
                Some(st) if !st.is_empty() && allowed.iter().any(|a| a == st) => {
                    normalized.subtype = Some(st.to_string());
                }
                Some(st) => {
                    return Err(format!(
                        "Subtype '{st}' is not valid for this item (allowed: {})",
                        allowed.join(", ")
                    ));
                }
                None => {
                    return Err(format!(
                        "Subtype is required for this item (allowed: {})",
                        allowed.join(", ")
                    ));
                }
            }
        } else if normalized.subtype.is_some() {
            return Err("Subtype is not allowed for this item".to_string());
        }

        if let Some(max) = item.max_amber_stars_limit() {
            match normalized.amber_stars {
                Some(a) if a <= max => {}
                Some(a) => return Err(format!("Amber stars ({a}) must be between 0 and {max}")),
                None => return Err(format!("Amber stars (0–{max}) is required for this item")),
            }
        } else if normalized.amber_stars.is_some() {
            return Err("Amber stars are not allowed for this item".to_string());
        }

        if let Some(max) = item.max_cyan_stars_limit() {
            match normalized.cyan_stars {
                Some(c) if c <= max => {}
                Some(c) => return Err(format!("Cyan stars ({c}) must be between 0 and {max}")),
                None => return Err(format!("Cyan stars (0–{max}) is required for this item")),
            }
        } else if normalized.cyan_stars.is_some() {
            return Err("Cyan stars are not allowed for this item".to_string());
        }

        Ok(normalized)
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

impl UpdateOrderRequest {
    pub fn validate(&self) -> Result<(), String> {
        if let Some(p) = self.platinum {
            if !(1..=ORDER_MAX_PLATINUM).contains(&p) {
                return Err(format!(
                    "Platinum must be between 1 and {ORDER_MAX_PLATINUM}"
                ));
            }
        }
        if let Some(q) = self.quantity {
            if !(1..=ORDER_MAX_QUANTITY).contains(&q) {
                return Err(format!(
                    "Quantity must be between 1 and {ORDER_MAX_QUANTITY}"
                ));
            }
        }
        if let Some(pt) = self.per_trade {
            if !(1..=ORDER_MAX_PER_TRADE).contains(&pt) {
                return Err(format!(
                    "Per Trade must be between 1 and {ORDER_MAX_PER_TRADE}"
                ));
            }
            if let Some(q) = self.quantity {
                if q < pt {
                    return Err(format!("Quantity ({q}) must be at least Per Trade ({pt})"));
                }
                if pt > 1 && q % pt != 0 {
                    return Err(format!("Quantity ({q}) must be a multiple of Per Trade ({pt})"));
                }
            }
        }
        Ok(())
    }

    pub fn prepare_for_item(
        &self,
        item: &ItemShort,
        existing: Option<&Order>,
    ) -> Result<UpdateOrderRequest, String> {
        let mut normalized = self.clone();
        if let Some(p) = normalized.platinum {
            if !(1..=ORDER_MAX_PLATINUM).contains(&p) {
                return Err(format!(
                    "Platinum must be between 1 and {ORDER_MAX_PLATINUM}"
                ));
            }
        }
        if let Some(q) = normalized.quantity {
            if !(1..=ORDER_MAX_QUANTITY).contains(&q) {
                return Err(format!(
                    "Quantity must be between 1 and {ORDER_MAX_QUANTITY}"
                ));
            }
        }

        if item.supports_bulk() {
            let effective_qty = normalized.quantity.or_else(|| existing.map(|o| o.quantity));
            if let Some(pt) = normalized.per_trade {
                if !(1..=ORDER_MAX_PER_TRADE).contains(&pt) {
                    return Err(format!(
                        "Per Trade must be between 1 and {ORDER_MAX_PER_TRADE}"
                    ));
                }
                if let Some(q) = effective_qty {
                    if q < pt {
                        return Err(format!("Quantity ({q}) must be at least Per Trade ({pt})"));
                    }
                    if pt > 1 && q % pt != 0 {
                        return Err(format!(
                            "Quantity ({q}) must be a multiple of Per Trade ({pt})"
                        ));
                    }
                }
            } else if let (Some(q), Some(existing_pt)) =
                (normalized.quantity, existing.and_then(|o| o.per_trade))
            {
                if existing_pt > 1 && q % existing_pt != 0 {
                    return Err(format!(
                        "Quantity ({q}) must be a multiple of Per Trade ({existing_pt})"
                    ));
                }
            }
        } else {
            match normalized.per_trade {
                None | Some(1) => normalized.per_trade = None,
                Some(_) => {
                    return Err(
                        "This item does not support bulk trading (perTrade)".to_string(),
                    );
                }
            }
        }

        if let Some(r) = normalized.rank {
            match item.max_rank_limit() {
                Some(max) if r <= max => {}
                Some(max) => return Err(format!("Rank ({r}) must be between 0 and {max}")),
                None => return Err("Rank is not allowed for this item".to_string()),
            }
        }
        if let Some(c) = normalized.charges {
            match item.max_charges_limit() {
                Some(max) if c <= max => {}
                Some(max) => return Err(format!("Charges ({c}) must be between 0 and {max}")),
                None => return Err("Charges are not allowed for this item".to_string()),
            }
        }
        if let Some(st_raw) = normalized.subtype.as_deref() {
            let st = st_raw.trim();
            match item.allowed_subtypes() {
                Some(allowed) if !st.is_empty() && allowed.iter().any(|a| a == st) => {
                    normalized.subtype = Some(st.to_string());
                }
                Some(allowed) => {
                    return Err(format!(
                        "Subtype '{st}' is not valid for this item (allowed: {})",
                        allowed.join(", ")
                    ));
                }
                None => return Err("Subtype is not allowed for this item".to_string()),
            }
        }
        if let Some(a) = normalized.amber_stars {
            match item.max_amber_stars_limit() {
                Some(max) if a <= max => {}
                Some(max) => return Err(format!("Amber stars ({a}) must be between 0 and {max}")),
                None => return Err("Amber stars are not allowed for this item".to_string()),
            }
        }
        if let Some(c) = normalized.cyan_stars {
            match item.max_cyan_stars_limit() {
                Some(max) if c <= max => {}
                Some(max) => return Err(format!("Cyan stars ({c}) must be between 0 and {max}")),
                None => return Err("Cyan stars are not allowed for this item".to_string()),
            }
        }

        Ok(normalized)
    }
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
    #[serde(default)]
    pub schema_version: u32,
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
            max_charges: None,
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
        assert!(!item_obj.contains_key("maxCharges"));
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
            per_trade: None,
            rank: None,
            charges: None,
            subtype: None,
            amber_stars: None,
            cyan_stars: None,
        }
    }

    fn make_item(
        id: &str,
        slug: &str,
        bulk_tradable: Option<bool>,
        max_rank: Option<u8>,
        max_charges: Option<u8>,
        subtypes: Option<Vec<&str>>,
        max_amber_stars: Option<u8>,
        max_cyan_stars: Option<u8>,
        sub_icon: Option<&str>,
    ) -> ItemShort {
        ItemShort {
            id: id.to_string(),
            slug: slug.to_string(),
            tags: vec![],
            max_rank,
            max_charges,
            subtypes: subtypes.map(|v| v.into_iter().map(|s| s.to_string()).collect()),
            max_amber_stars,
            max_cyan_stars,
            bulk_tradable,
            vaulted: None,
            i18n: ItemI18n {
                en: Some(ItemI18nEntry {
                    name: slug.to_string(),
                    icon: Some("items/images/en/parent.png".to_string()),
                    thumb: Some("items/images/en/thumbs/parent.png".to_string()),
                    sub_icon: sub_icon.map(|s| s.to_string()),
                }),
            },
        }
    }

    #[test]
    fn create_order_request_omits_per_trade_when_none() {
        let single_json = serde_json::to_value(base_create_req()).unwrap();
        let obj = single_json.as_object().unwrap();
        assert_eq!(obj.get("itemId").and_then(|v| v.as_str()), Some("item-123"));
        assert_eq!(obj.get("type").and_then(|v| v.as_str()), Some("sell"));
        assert_eq!(obj.get("platinum").and_then(|v| v.as_u64()), Some(10));
        assert_eq!(obj.get("quantity").and_then(|v| v.as_u64()), Some(12));
        assert_eq!(obj.get("visible").and_then(|v| v.as_bool()), Some(true));
        assert!(!obj.contains_key("perTrade"));
        assert!(!obj.contains_key("rank"));
        assert!(!obj.contains_key("charges"));
        assert!(!obj.contains_key("subtype"));
        assert!(!obj.contains_key("amberStars"));
        assert!(!obj.contains_key("cyanStars"));

        let omitted: CreateOrderRequest = serde_json::from_str(
            r#"{"itemId":"item-123","type":"sell","platinum":10,"quantity":1,"visible":true}"#,
        )
        .unwrap();
        assert_eq!(omitted.per_trade, None);
    }

    #[test]
    fn prepare_create_order_for_standard_item_strips_per_trade_and_rejects_unsupported() {
        let tipedo_bp = make_item(
            "tipedo-bp-id",
            "tipedo_prime_blueprint",
            None,
            None,
            None,
            None,
            None,
            None,
            Some("sub_icons/blueprint_128x128.png"),
        );

        let mut req_none = base_create_req();
        req_none.item_id = tipedo_bp.id.clone();
        req_none.quantity = 1;
        let prepared_none = req_none.prepare_for_item(&tipedo_bp).unwrap();
        assert_eq!(prepared_none.per_trade, None);
        assert!(!serde_json::to_value(&prepared_none)
            .unwrap()
            .as_object()
            .unwrap()
            .contains_key("perTrade"));

        let mut req_one = req_none.clone();
        req_one.per_trade = Some(1);
        let prepared_one = req_one.prepare_for_item(&tipedo_bp).unwrap();
        assert_eq!(prepared_one.per_trade, None);
        assert!(!serde_json::to_value(&prepared_one)
            .unwrap()
            .as_object()
            .unwrap()
            .contains_key("perTrade"));

        let mut req_bulk = req_none.clone();
        req_bulk.quantity = 2;
        req_bulk.per_trade = Some(2);
        assert!(req_bulk.prepare_for_item(&tipedo_bp).is_err());

        let mut with_rank = req_none.clone();
        with_rank.rank = Some(0);
        assert!(with_rank.prepare_for_item(&tipedo_bp).is_err());

        let mut with_charges = req_none.clone();
        with_charges.charges = Some(1);
        assert!(with_charges.prepare_for_item(&tipedo_bp).is_err());

        let mut with_subtype = req_none.clone();
        with_subtype.subtype = Some("intact".to_string());
        assert!(with_subtype.prepare_for_item(&tipedo_bp).is_err());

        let mut with_amber = req_none.clone();
        with_amber.amber_stars = Some(0);
        assert!(with_amber.prepare_for_item(&tipedo_bp).is_err());

        let mut with_cyan = req_none.clone();
        with_cyan.cyan_stars = Some(0);
        assert!(with_cyan.prepare_for_item(&tipedo_bp).is_err());
    }

    #[test]
    fn prepare_create_order_for_bulk_item_requires_per_trade_within_1_to_6() {
        let amber_star = make_item(
            "amber-id",
            "ayatan_amber_star",
            Some(true),
            None,
            None,
            None,
            None,
            None,
            None,
        );

        let mut req_default = base_create_req();
        req_default.item_id = amber_star.id.clone();
        req_default.quantity = 3;
        req_default.per_trade = None;
        let prepared_default = req_default.prepare_for_item(&amber_star).unwrap();
        assert_eq!(prepared_default.per_trade, Some(1));
        assert_eq!(
            serde_json::to_value(&prepared_default)
                .unwrap()
                .get("perTrade")
                .and_then(|v| v.as_u64()),
            Some(1)
        );

        let mut req_one = req_default.clone();
        req_one.per_trade = Some(1);
        assert_eq!(
            req_one.prepare_for_item(&amber_star).unwrap().per_trade,
            Some(1)
        );

        let mut req_six = req_default.clone();
        req_six.per_trade = Some(6);
        req_six.quantity = 12;
        assert_eq!(
            req_six.prepare_for_item(&amber_star).unwrap().per_trade,
            Some(6)
        );

        let mut req_seven = req_default.clone();
        req_seven.per_trade = Some(7);
        req_seven.quantity = 14;
        assert!(req_seven.prepare_for_item(&amber_star).is_err());

        let mut req_non_multiple = req_default.clone();
        req_non_multiple.per_trade = Some(5);
        req_non_multiple.quantity = 7;
        assert!(req_non_multiple.prepare_for_item(&amber_star).is_err());

        let mut req_zero = req_default.clone();
        req_zero.per_trade = Some(0);
        assert!(req_zero.prepare_for_item(&amber_star).is_err());
    }

    #[test]
    fn prepare_create_order_enforces_required_item_attributes() {
        // Mod (max_rank = 10, non-bulk)
        let mod_item = make_item(
            "mod-id",
            "serration",
            None,
            Some(10),
            None,
            None,
            None,
            None,
            None,
        );
        let mut mod_req = base_create_req();
        mod_req.item_id = mod_item.id.clone();
        mod_req.quantity = 1;
        assert!(mod_req.prepare_for_item(&mod_item).is_err()); // missing rank
        mod_req.rank = Some(0);
        let ok_mod = mod_req.prepare_for_item(&mod_item).unwrap();
        assert_eq!(ok_mod.rank, Some(0));
        assert_eq!(ok_mod.per_trade, None);
        mod_req.rank = Some(10);
        assert!(mod_req.prepare_for_item(&mod_item).is_ok());
        mod_req.rank = Some(11);
        assert!(mod_req.prepare_for_item(&mod_item).is_err());

        // Relic (bulk_tradable + subtypes)
        let relic_item = make_item(
            "relic-id",
            "axi_a1_relic",
            Some(true),
            None,
            None,
            Some(vec!["intact", "radiant"]),
            None,
            None,
            None,
        );
        let mut relic_req = base_create_req();
        relic_req.item_id = relic_item.id.clone();
        relic_req.quantity = 12;
        relic_req.per_trade = Some(6);
        assert!(relic_req.prepare_for_item(&relic_item).is_err()); // missing subtype
        relic_req.subtype = Some("flawless".to_string());
        assert!(relic_req.prepare_for_item(&relic_item).is_err()); // invalid subtype
        relic_req.subtype = Some("radiant".to_string());
        assert!(relic_req.prepare_for_item(&relic_item).is_ok());

        // Ayatan sculpture (bulk_tradable + amber/cyan stars)
        let sculpture = make_item(
            "ayatan-id",
            "ayatan_anasa_sculpture",
            Some(true),
            None,
            None,
            None,
            Some(1),
            Some(2),
            None,
        );
        let mut ayatan_req = base_create_req();
        ayatan_req.item_id = sculpture.id.clone();
        ayatan_req.quantity = 1;
        ayatan_req.amber_stars = Some(1);
        assert!(ayatan_req.prepare_for_item(&sculpture).is_err()); // missing cyan
        ayatan_req.cyan_stars = Some(2);
        assert!(ayatan_req.prepare_for_item(&sculpture).is_ok());
        ayatan_req.amber_stars = Some(2);
        assert!(ayatan_req.prepare_for_item(&sculpture).is_err()); // out of range

        // Charged item (max_charges = 3, non-bulk)
        let charged = make_item(
            "charged-id",
            "vome_residue",
            None,
            None,
            Some(3),
            None,
            None,
            None,
            None,
        );
        let mut charged_req = base_create_req();
        charged_req.item_id = charged.id.clone();
        charged_req.quantity = 1;
        assert!(charged_req.prepare_for_item(&charged).is_err()); // missing charges
        charged_req.charges = Some(0);
        let ok_charged = charged_req.prepare_for_item(&charged).unwrap();
        assert_eq!(ok_charged.charges, Some(0));
        assert_eq!(ok_charged.per_trade, None);
        charged_req.charges = Some(3);
        assert!(charged_req.prepare_for_item(&charged).is_ok());
        charged_req.charges = Some(4);
        assert!(charged_req.prepare_for_item(&charged).is_err());

        // Global bounds
        let tipedo_bp = make_item(
            "tipedo-bp-id",
            "tipedo_prime_blueprint",
            None,
            None,
            None,
            None,
            None,
            None,
            None,
        );
        let mut bound_req = base_create_req();
        bound_req.item_id = tipedo_bp.id.clone();
        bound_req.platinum = 0;
        assert!(bound_req.prepare_for_item(&tipedo_bp).is_err());
        bound_req.platinum = 900_001;
        assert!(bound_req.prepare_for_item(&tipedo_bp).is_err());
        bound_req.platinum = 900_000;
        bound_req.quantity = 9_999;
        assert!(bound_req.prepare_for_item(&tipedo_bp).is_ok());
        bound_req.quantity = 0;
        assert!(bound_req.prepare_for_item(&tipedo_bp).is_err());
        bound_req.quantity = 10_000;
        assert!(bound_req.prepare_for_item(&tipedo_bp).is_err());
    }

    #[test]
    fn prepare_update_order_respects_item_capabilities() {
        let tipedo_bp = make_item(
            "tipedo-bp-id",
            "tipedo_prime_blueprint",
            None,
            None,
            None,
            None,
            None,
            None,
            None,
        );
        let amber_star = make_item(
            "amber-id",
            "ayatan_amber_star",
            Some(true),
            None,
            None,
            None,
            None,
            None,
            None,
        );

        let upd_one = UpdateOrderRequest {
            per_trade: Some(1),
            ..Default::default()
        };
        let prepared = upd_one.prepare_for_item(&tipedo_bp, None).unwrap();
        assert_eq!(prepared.per_trade, None);
        assert!(!serde_json::to_value(&prepared)
            .unwrap()
            .as_object()
            .unwrap()
            .contains_key("perTrade"));

        let upd_bulk = UpdateOrderRequest {
            per_trade: Some(2),
            ..Default::default()
        };
        assert!(upd_bulk.prepare_for_item(&tipedo_bp, None).is_err());

        let upd_rank = UpdateOrderRequest {
            rank: Some(0),
            ..Default::default()
        };
        assert!(upd_rank.prepare_for_item(&tipedo_bp, None).is_err());

        let upd_charges = UpdateOrderRequest {
            charges: Some(0),
            ..Default::default()
        };
        assert!(upd_charges.prepare_for_item(&tipedo_bp, None).is_err());

        let upd_subtype = UpdateOrderRequest {
            subtype: Some("intact".to_string()),
            ..Default::default()
        };
        assert!(upd_subtype.prepare_for_item(&tipedo_bp, None).is_err());

        let upd_max_plat = UpdateOrderRequest {
            platinum: Some(900_001),
            ..Default::default()
        };
        assert!(upd_max_plat.prepare_for_item(&tipedo_bp, None).is_err());

        let upd_max_qty = UpdateOrderRequest {
            quantity: Some(10_000),
            ..Default::default()
        };
        assert!(upd_max_qty.prepare_for_item(&tipedo_bp, None).is_err());

        let ok_bulk = UpdateOrderRequest {
            quantity: Some(12),
            per_trade: Some(6),
            ..Default::default()
        };
        assert!(ok_bulk.prepare_for_item(&amber_star, None).is_ok());

        let bad_bulk_max = UpdateOrderRequest {
            quantity: Some(14),
            per_trade: Some(7),
            ..Default::default()
        };
        assert!(bad_bulk_max.prepare_for_item(&amber_star, None).is_err());

        let bad_bulk_div = UpdateOrderRequest {
            quantity: Some(7),
            per_trade: Some(5),
            ..Default::default()
        };
        assert!(bad_bulk_div.prepare_for_item(&amber_star, None).is_err());

        let existing = Order {
            id: "o1".to_string(),
            order_type: OrderType::Sell,
            platinum: 5,
            quantity: 5,
            visible: true,
            per_trade: Some(1),
            rank: None,
            charges: None,
            subtype: None,
            amber_stars: None,
            cyan_stars: None,
            created_at: None,
            updated_at: None,
            item_id: amber_star.id.clone(),
        };
        let bad_existing_div = UpdateOrderRequest {
            per_trade: Some(3),
            ..Default::default()
        };
        assert!(bad_existing_div
            .prepare_for_item(&amber_star, Some(&existing))
            .is_err());
    }

    #[test]
    fn create_order_request_validation() {
        // Valid single sell/buy
        assert!(base_create_req().validate().is_ok());
        let mut single_buy = base_create_req();
        single_buy.order_type = OrderType::Buy;
        single_buy.per_trade = Some(1);
        assert!(single_buy.validate().is_ok());

        // Valid bulk sell/buy
        let mut bulk_sell = base_create_req();
        bulk_sell.per_trade = Some(6);
        bulk_sell.quantity = 18;
        assert!(bulk_sell.validate().is_ok());

        let mut bulk_buy = base_create_req();
        bulk_buy.order_type = OrderType::Buy;
        bulk_buy.per_trade = Some(3);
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
        bad_per_zero.per_trade = Some(0);
        assert!(bad_per_zero.validate().is_err());

        // Invalid quantity < per_trade
        let mut bad_less = base_create_req();
        bad_less.per_trade = Some(6);
        bad_less.quantity = 4;
        assert!(bad_less.validate().is_err());

        // Invalid non-multiple quantity
        let mut bad_multiple = base_create_req();
        bad_multiple.per_trade = Some(6);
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
