use std::collections::HashMap;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RivenSource {
    WarframeMarket,
    RivenMarket,
}

impl RivenSource {
    pub fn as_str(self) -> &'static str {
        match self {
            RivenSource::WarframeMarket => "warframe_market",
            RivenSource::RivenMarket => "riven_market",
        }
    }

    pub fn display_label(self) -> &'static str {
        match self {
            RivenSource::WarframeMarket => "warframe.market",
            RivenSource::RivenMarket => "riven.market",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RivenSellerStatus {
    Ingame,
    Online,
    Offline,
    #[default]
    Unknown,
}

impl RivenSellerStatus {
    pub fn display_label(self) -> &'static str {
        match self {
            RivenSellerStatus::Ingame => "In-Game",
            RivenSellerStatus::Online => "Online",
            RivenSellerStatus::Offline => "Offline",
            RivenSellerStatus::Unknown => "Unknown",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RivenSellerStatusFilter {
    #[default]
    All,
    OnlineOrIngame,
    IngameOnly,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RivenSortBy {
    #[default]
    BestMatch,
    PriceAsc,
    PriceDesc,
    Newest,
    RerollsAsc,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RivenSniperStatus {
    #[default]
    Idle,
    Scanning,
    Active,
    Paused,
    Error,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenWeapon {
    pub id: String,
    pub slug: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub riven_type: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub disposition: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub req_mastery_rank: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thumb: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenAttributeMeta {
    pub id: String,
    pub slug: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prefix: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub suffix: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[serde(default)]
    pub positive_only: bool,
    #[serde(default)]
    pub positive_is_negative: bool,
    #[serde(default)]
    pub exclusive_to: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenCatalogCache {
    pub fetched_at_unix: i64,
    pub weapons: Vec<RivenWeapon>,
    pub attributes: Vec<RivenAttributeMeta>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenCatalogResponse {
    pub weapons: Vec<RivenWeapon>,
    pub attributes: Vec<RivenAttributeMeta>,
    pub fetched_at_unix: i64,
    pub from_cache: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenStatFilter {
    pub slug: String,
    #[serde(default)]
    pub required: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenSearchFilter {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weapon_slug: Option<String>,
    #[serde(default)]
    pub positive_stats: Vec<RivenStatFilter>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub negative_stat: Option<RivenStatFilter>,
    #[serde(default)]
    pub must_have_negative: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_price: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_price: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_rerolls: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_rerolls: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min_match_percent: Option<u8>,
    #[serde(default)]
    pub sources: Vec<RivenSource>,
    #[serde(default)]
    pub seller_status: RivenSellerStatusFilter,
    #[serde(default)]
    pub sort_by: RivenSortBy,
}

impl Default for RivenSearchFilter {
    fn default() -> Self {
        Self {
            weapon_slug: None,
            positive_stats: Vec::new(),
            negative_stat: None,
            must_have_negative: false,
            min_price: None,
            max_price: None,
            min_rerolls: None,
            max_rerolls: None,
            min_match_percent: None,
            sources: vec![RivenSource::WarframeMarket, RivenSource::RivenMarket],
            seller_status: RivenSellerStatusFilter::All,
            sort_by: RivenSortBy::BestMatch,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenListingAttr {
    pub slug: String,
    pub name: String,
    pub value: f64,
    pub positive: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unit: Option<String>,
    #[serde(default)]
    pub positive_is_negative: bool,
    #[serde(default)]
    pub matched: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenListing {
    pub id: String,
    pub source: RivenSource,
    pub weapon_slug: String,
    pub weapon_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub weapon_thumb: Option<String>,
    pub riven_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub price: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub starting_price: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub buyout_price: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub top_bid: Option<u32>,
    #[serde(default)]
    pub is_direct_sell: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mastery_level: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mod_rank: Option<u8>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rerolls: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub polarity: Option<String>,
    #[serde(default)]
    pub attributes: Vec<RivenListingAttr>,
    #[serde(default)]
    pub match_percent: u8,
    pub seller_name: String,
    #[serde(default)]
    pub seller_status: RivenSellerStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seller_reputation: Option<i32>,
    pub listing_url: String,
    pub whisper_message: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub note: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub updated_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub age_label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenSearchResponse {
    pub listings: Vec<RivenListing>,
    #[serde(default)]
    pub warnings: Vec<String>,
    pub total_fetched: usize,
    pub fetched_at_ms: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenSniperConfig {
    pub id: String,
    pub name: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    #[serde(default = "default_poll_interval")]
    pub poll_interval_secs: u64,
    pub filter: RivenSearchFilter,
    #[serde(default = "default_true")]
    pub notify_discord: bool,
    #[serde(default)]
    pub mention_user: bool,
    #[serde(default)]
    pub created_at_ms: i64,
}

fn default_true() -> bool {
    true
}

fn default_poll_interval() -> u64 {
    60
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenSniperHit {
    pub id: String,
    pub config_id: String,
    pub config_name: String,
    pub detected_at_ms: i64,
    pub listing: RivenListing,
    #[serde(default)]
    pub discord_sent: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenSniperRuntimeState {
    pub config_id: String,
    #[serde(default)]
    pub status: RivenSniperStatus,
    #[serde(default)]
    pub seeded: bool,
    #[serde(default)]
    pub seen_count: usize,
    #[serde(default)]
    pub matched_count: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_scan_ms: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
}

impl RivenSniperRuntimeState {
    pub fn idle(config_id: impl Into<String>, enabled: bool) -> Self {
        Self {
            config_id: config_id.into(),
            status: if enabled {
                RivenSniperStatus::Idle
            } else {
                RivenSniperStatus::Paused
            },
            seeded: false,
            seen_count: 0,
            matched_count: 0,
            last_scan_ms: None,
            last_error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenSniperSnapshot {
    pub configs: Vec<RivenSniperConfig>,
    pub states: Vec<RivenSniperRuntimeState>,
    pub recent_hits: Vec<RivenSniperHit>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenWeaponVariant {
    pub name: String,
    pub disposition: f64,
    #[serde(default)]
    pub is_base: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenWeaponCombatProfile {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub critical_chance: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub critical_multiplier: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status_chance: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub impact_share: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub puncture_share: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub slash_share: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenWeaponDetailsEntry {
    pub weapon_slug: String,
    #[serde(default)]
    pub variants: Vec<RivenWeaponVariant>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub combat_profile: Option<RivenWeaponCombatProfile>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenWeaponDetailsCache {
    pub fetched_at_unix: i64,
    pub weapons: HashMap<String, RivenWeaponDetailsEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RivenWeaponDetailsResponse {
    pub weapons: HashMap<String, RivenWeaponDetailsEntry>,
    pub fetched_at_unix: i64,
    pub from_cache: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub warning: Option<String>,
}
