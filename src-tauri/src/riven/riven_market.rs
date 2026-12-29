use std::sync::Arc;
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderValue, ACCEPT, USER_AGENT as HDR_UA};
use reqwest::{Client, Proxy, Url};

use crate::error::AppError;
use crate::riven::models::{
    RivenAttributeMeta, RivenListing, RivenListingAttr, RivenSellerStatus, RivenSource,
    RivenWeapon,
};
use crate::riven::stat_map::{rm_stat_to_wfm_slug, weapon_name_to_slug};
use crate::wfm::http::USER_AGENT;
use crate::wfm::models::{ProxyMode, ProxySettings};
use crate::wfm::rate_limit::RateLimiter;
use crate::wfm::ws::validate_and_normalize_proxy_url;

pub const RIVEN_MARKET_SHOWRIVENS_URL: &str =
    "https://riven.market/_modules/riven/showrivens.php";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const RM_MIN_INTERVAL: Duration = Duration::from_millis(600);

#[derive(Debug, Clone, Default)]
pub struct RmRivenQuery {
    pub weapon: Option<String>,
    pub stats: Vec<String>,
    pub negative_stat: Option<String>,
    pub must_have_negative: bool,
    pub min_price: Option<u32>,
    pub max_price: Option<u32>,
    pub min_rerolls: Option<u32>,
    pub max_rerolls: Option<u32>,
    pub limit: u32,
}

fn build_rm_client(proxy: &ProxySettings) -> Result<Client, AppError> {
    let mut headers = HeaderMap::new();
    headers.insert(HDR_UA, HeaderValue::from_static(USER_AGENT));
    headers.insert(ACCEPT, HeaderValue::from_static("text/html,*/*;q=0.8"));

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

#[derive(Clone)]
pub struct RivenMarketClient {
    client: Arc<std::sync::RwLock<Client>>,
    limiter: Arc<RateLimiter>,
}

pub fn build_showrivens_url(query: &RmRivenQuery) -> Result<Url, AppError> {
    let mut url = Url::parse(RIVEN_MARKET_SHOWRIVENS_URL)
        .map_err(|e| AppError::Internal(format!("Invalid riven.market URL: {e}")))?;

    let limit = if query.limit == 0 { 100 } else { query.limit };
    let weapon_param = query
        .weapon
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.replace(' ', "_"))
        .unwrap_or_else(|| "Any".to_string());
    let stats_param = if query.stats.is_empty() {
        "Any".to_string()
    } else {
        query.stats.join(",")
    };
    let neg_param = if let Some(neg) = query.negative_stat.as_deref().filter(|s| !s.is_empty()) {
        neg.to_string()
    } else if query.must_have_negative {
        "Any".to_string()
    } else {
        "all".to_string()
    };
    let price_param = query.max_price.map(|p| p.min(99999)).unwrap_or(99999).to_string();
    let rerolls_param = query
        .max_rerolls
        .map(|r| r.to_string())
        .unwrap_or_else(|| "-1".to_string());

    url.query_pairs_mut()
        .append_pair("baseurl", "Lw==")
        .append_pair("platform", "PC")
        .append_pair("limit", &limit.to_string())
        .append_pair("recency", "-1")
        .append_pair("veiled", "false")
        .append_pair("onlinefirst", "true")
        .append_pair("polarity", "all")
        .append_pair("rank", "all")
        .append_pair("mastery", "16")
        .append_pair("weapon", &weapon_param)
        .append_pair("stats", &stats_param)
        .append_pair("neg", &neg_param)
        .append_pair("price", &price_param)
        .append_pair("rerolls", &rerolls_param)
        .append_pair("sort", "time")
        .append_pair("direction", "DESC")
        .append_pair("page", "1");

    Ok(url)
}

impl RivenMarketClient {
    pub fn new() -> Result<Self, AppError> {
        Self::new_with_proxy(&ProxySettings::default())
    }

    pub fn new_with_proxy(proxy: &ProxySettings) -> Result<Self, AppError> {
        let client = build_rm_client(proxy)?;
        Ok(Self {
            client: Arc::new(std::sync::RwLock::new(client)),
            limiter: Arc::new(RateLimiter::new(RM_MIN_INTERVAL)),
        })
    }

    pub fn apply_proxy(&self, proxy: &ProxySettings) -> Result<(), AppError> {
        let next = build_rm_client(proxy)?;
        let mut guard = self
            .client
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        *guard = next;
        Ok(())
    }

    fn http_client(&self) -> Client {
        self.client
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    pub async fn search_rivens(
        &self,
        query: &RmRivenQuery,
        weapons: &[RivenWeapon],
        attrs: &[RivenAttributeMeta],
    ) -> Result<Vec<RivenListing>, AppError> {
        let url = build_showrivens_url(query)?;

        self.limiter.acquire().await;
        let resp = self.http_client().get(url).send().await?;
        let status = resp.status();
        let body = resp.text().await?;
        if !status.is_success() {
            return Err(AppError::Api {
                status: status.as_u16(),
                message: format!("riven.market returned HTTP {}", status.as_u16()),
            });
        }

        Ok(parse_showrivens_html(&body, weapons, attrs))
    }
}

fn decode_html_entities(s: &str) -> String {
    s.replace("&gt;", ">")
        .replace("&lt;", "<")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
}

fn extract_attr(tag: &str, attr_name: &str) -> Option<String> {
    let double_needle = format!("{attr_name}=\"");
    if let Some(pos) = tag.find(&double_needle) {
        let rest = &tag[pos + double_needle.len()..];
        let end = rest.find('"')?;
        return Some(decode_html_entities(&rest[..end]));
    }
    let single_needle = format!("{attr_name}='");
    if let Some(pos) = tag.find(&single_needle) {
        let rest = &tag[pos + single_needle.len()..];
        let end = rest.find('\'')?;
        return Some(decode_html_entities(&rest[..end]));
    }
    None
}

fn strip_html_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for ch in s.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

fn extract_seller_name(card: &str) -> String {
    let Some(idx) = card.find("<div class=\"attribute seller") else {
        return "Unknown".to_string();
    };
    let after_marker = &card[idx..];
    let Some(gt_pos) = after_marker.find('>') else {
        return "Unknown".to_string();
    };
    let content = &after_marker[gt_pos + 1..];

    let end_div = content.find("</div>").unwrap_or(content.len());
    let block = &content[..end_div];

    // Prefer text before <br>, '(', or end of block
    let before_br = block
        .split("<br")
        .next()
        .unwrap_or(block)
        .split("<BR")
        .next()
        .unwrap_or(block);
    let stripped = strip_html_tags(before_br);
    let before_paren = stripped.split('(').next().unwrap_or(&stripped);
    let decoded = decode_html_entities(before_paren).trim().to_string();
    if decoded.is_empty() {
        "Unknown".to_string()
    } else {
        decoded
    }
}

fn extract_seller_status(card: &str) -> RivenSellerStatus {
    let Some(idx) = card.find("<div class=\"attribute online") else {
        return RivenSellerStatus::Unknown;
    };
    let after_marker = &card[idx..];
    let Some(gt_pos) = after_marker.find('>') else {
        return RivenSellerStatus::Unknown;
    };
    let open_tag = &after_marker[..gt_pos];
    let end_div = after_marker[gt_pos + 1..]
        .find("</div>")
        .unwrap_or(after_marker.len() - gt_pos - 1);
    let inner = &after_marker[gt_pos + 1..gt_pos + 1 + end_div];
    if open_tag.to_ascii_lowercase().contains("offline")
        || inner.to_ascii_lowercase().contains("offline")
    {
        RivenSellerStatus::Offline
    } else {
        RivenSellerStatus::Online
    }
}

fn percent_encode_path_segment(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => {
                out.push_str(&format!("%{byte:02X}"));
            }
        }
    }
    out
}

pub fn parse_showrivens_html(
    html: &str,
    weapons: &[RivenWeapon],
    attrs: &[RivenAttributeMeta],
) -> Vec<RivenListing> {
    let mut listings = Vec::new();

    for chunk in html.split("<div class=\"riven ").skip(1) {
        let Some(open_tag_end) = chunk.find('>') else {
            continue;
        };
        let open_tag = &chunk[..open_tag_end];

        let raw_id = extract_attr(open_tag, "id").unwrap_or_default();
        let id = raw_id
            .strip_prefix("riven_")
            .unwrap_or(&raw_id)
            .trim()
            .to_string();
        if id.is_empty() {
            continue;
        }

        let raw_weapon = extract_attr(open_tag, "data-weapon").unwrap_or_default();
        let (weapon_slug, weapon_name, weapon_thumb) = weapon_name_to_slug(&raw_weapon, weapons);
        let riven_name = extract_attr(open_tag, "data-name").unwrap_or_default();

        let price = extract_attr(open_tag, "data-price")
            .and_then(|s| s.trim().replace(',', "").parse::<u32>().ok())
            .filter(|&p| p > 0);
        let mod_rank = extract_attr(open_tag, "data-rank")
            .and_then(|s| s.trim().parse::<u8>().ok());
        let mastery_level = extract_attr(open_tag, "data-mr")
            .and_then(|s| s.trim().parse::<u8>().ok());
        let rerolls = extract_attr(open_tag, "data-rerolls")
            .and_then(|s| s.trim().parse::<u32>().ok());
        let polarity = extract_attr(open_tag, "data-polarity")
            .map(|s| s.trim().to_ascii_lowercase())
            .filter(|s| !s.is_empty());
        let age_label = extract_attr(open_tag, "data-age")
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let mut attributes = Vec::new();
        for idx in 1..=4 {
            let stat_key = extract_attr(open_tag, &format!("data-stat{idx}"))
                .unwrap_or_default()
                .trim()
                .to_string();
            if stat_key.is_empty() {
                continue;
            }
            let raw_val = extract_attr(open_tag, &format!("data-stat{idx}val"))
                .and_then(|s| s.trim().parse::<f64>().ok())
                .unwrap_or(0.0);

            let positive = idx <= 3;
            let slug = rm_stat_to_wfm_slug(&stat_key)
                .map(str::to_string)
                .unwrap_or_else(|| stat_key.to_ascii_lowercase());

            let meta = attrs.iter().find(|a| a.slug.eq_ignore_ascii_case(&slug));
            let name = meta
                .map(|m| m.name.clone())
                .unwrap_or_else(|| stat_key.clone());
            let mut unit = meta.and_then(|m| m.unit.clone());
            let positive_is_negative = meta
                .map(|m| m.positive_is_negative)
                .unwrap_or_else(|| slug == "recoil");

            let mut value = raw_val;
            if !positive && !positive_is_negative {
                if unit.as_deref() == Some("multiply") && value > 2.0 {
                    unit = Some("percent".to_string());
                    value = -value;
                } else if unit.as_deref() != Some("multiply") && value > 0.0 {
                    value = -value;
                }
            } else if positive && positive_is_negative && value > 0.0 {
                value = -value;
            }

            attributes.push(RivenListingAttr {
                slug,
                name,
                value,
                positive,
                unit,
                positive_is_negative,
                matched: false,
            });
        }

        let seller_name = extract_seller_name(chunk);
        let seller_status = extract_seller_status(chunk);

        let listing_url = if !weapon_name.is_empty() {
            format!(
                "https://riven.market/list/PC/{}",
                percent_encode_path_segment(&weapon_name.replace(' ', "_"))
            )
        } else {
            format!(
                "https://riven.market/profile/{}",
                percent_encode_path_segment(&seller_name)
            )
        };

        let whisper_message = match price {
            Some(p) => format!(
                "/w {seller_name} Hey! I'd like to buy the {weapon_name} {riven_name} Riven that you sell on Riven.market for {p} Platinum!"
            ),
            None => format!(
                "/w {seller_name} Hey! I'd like to buy the {weapon_name} {riven_name} Riven that you sell on Riven.market!"
            ),
        };

        listings.push(RivenListing {
            id,
            source: RivenSource::RivenMarket,
            weapon_slug,
            weapon_name,
            weapon_thumb,
            riven_name,
            price,
            starting_price: None,
            buyout_price: price,
            top_bid: None,
            is_direct_sell: price.is_some(),
            mastery_level,
            mod_rank,
            rerolls,
            polarity,
            attributes,
            match_percent: 0,
            seller_name,
            seller_status,
            seller_reputation: None,
            listing_url,
            whisper_message,
            note: None,
            created_at: None,
            updated_at: None,
            age_label,
        });
    }

    listings
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_weapons() -> Vec<RivenWeapon> {
        vec![
            RivenWeapon {
                id: "w1".into(),
                slug: "torid".into(),
                name: "Torid".into(),
                group: Some("primary".into()),
                riven_type: Some("rifle".into()),
                disposition: Some(1.3),
                req_mastery_rank: Some(4),
                icon: None,
                thumb: Some("items/images/en/thumbs/torid.webp".into()),
            },
            RivenWeapon {
                id: "w2".into(),
                slug: "silva_and_aegis".into(),
                name: "Silva & Aegis".into(),
                group: Some("melee".into()),
                riven_type: Some("melee".into()),
                disposition: Some(1.1),
                req_mastery_rank: Some(0),
                icon: None,
                thumb: None,
            },
        ]
    }

    fn sample_attrs() -> Vec<RivenAttributeMeta> {
        vec![
            RivenAttributeMeta {
                id: "1".into(),
                slug: "critical_chance".into(),
                name: "Critical Chance".into(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".into()),
                positive_only: false,
                positive_is_negative: false,
                exclusive_to: vec![],
            },
            RivenAttributeMeta {
                id: "2".into(),
                slug: "multishot".into(),
                name: "Multishot".into(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".into()),
                positive_only: true,
                positive_is_negative: false,
                exclusive_to: vec![],
            },
            RivenAttributeMeta {
                id: "3".into(),
                slug: "recoil".into(),
                name: "Recoil".into(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".into()),
                positive_only: false,
                positive_is_negative: true,
                exclusive_to: vec![],
            },
            RivenAttributeMeta {
                id: "4".into(),
                slug: "damage_vs_infested".into(),
                name: "Damage vs Infested".into(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("multiply".into()),
                positive_only: false,
                positive_is_negative: false,
                exclusive_to: vec![],
            },
        ]
    }

    #[test]
    fn parses_realistic_showrivens_cards() {
        let html = r#"
        <div class="header">Results</div>
        <div class="riven " id="riven_12345" data-weapon="Torid" data-name="Crita-satinok" data-price="1800" data-rank="8" data-mr="14" data-age="2h ago" data-polarity="madurai" data-rerolls="23" data-stat1="CritChance" data-stat1val="165.4" data-stat2="Multi" data-stat2val="98.2" data-stat3="Recoil" data-stat3val="72.5" data-stat4="Infested" data-stat4val="24.3">
          <div class="attribute seller"><span>TennoTrader</span><br>(PC)</div>
          <div class="attribute online ">Online</div>
        </div>
        <div class="riven " id="riven_67890" data-weapon="Silva &amp; Aegis" data-name="Loctitis" data-price="250" data-rank="0" data-mr="8" data-age="1d ago" data-polarity="vazarin" data-rerolls="0" data-stat1="Range" data-stat1val="1.8" data-stat2="CritDmg" data-stat2val="88.1" data-stat3="" data-stat3val="" data-stat4="" data-stat4val="">
          <div class="attribute seller">ShadowWolf (online 1d ago)</div>
          <div class="attribute online offline">Offline</div>
        </div>
        "#;

        let listings = parse_showrivens_html(html, &sample_weapons(), &sample_attrs());
        assert_eq!(listings.len(), 2);

        let first = &listings[0];
        assert_eq!(first.id, "12345");
        assert_eq!(first.source, RivenSource::RivenMarket);
        assert_eq!(first.weapon_slug, "torid");
        assert_eq!(first.weapon_name, "Torid");
        assert_eq!(first.riven_name, "Crita-satinok");
        assert_eq!(first.price, Some(1800));
        assert_eq!(first.mod_rank, Some(8));
        assert_eq!(first.mastery_level, Some(14));
        assert_eq!(first.rerolls, Some(23));
        assert_eq!(first.polarity.as_deref(), Some("madurai"));
        assert_eq!(first.age_label.as_deref(), Some("2h ago"));
        assert_eq!(first.seller_name, "TennoTrader");
        assert_eq!(first.seller_status, RivenSellerStatus::Online);
        assert_eq!(first.attributes.len(), 4);
        // Recoil positive stat negated because positive_is_negative
        assert_eq!(first.attributes[2].slug, "recoil");
        assert!(first.attributes[2].positive);
        assert_eq!(first.attributes[2].value, -72.5);
        // Faction negative > 2.0 switched from multiply to percent and negated
        assert_eq!(first.attributes[3].slug, "damage_vs_infested");
        assert!(!first.attributes[3].positive);
        assert_eq!(first.attributes[3].unit.as_deref(), Some("percent"));
        assert_eq!(first.attributes[3].value, -24.3);
        assert_eq!(
            first.whisper_message,
            "/w TennoTrader Hey! I'd like to buy the Torid Crita-satinok Riven that you sell on Riven.market for 1800 Platinum!"
        );
        assert_eq!(first.listing_url, "https://riven.market/list/PC/Torid");

        let second = &listings[1];
        assert_eq!(second.id, "67890");
        assert_eq!(second.weapon_slug, "silva_and_aegis");
        assert_eq!(second.weapon_name, "Silva & Aegis");
        assert_eq!(second.seller_name, "ShadowWolf");
        assert_eq!(second.seller_status, RivenSellerStatus::Offline);
        assert_eq!(second.attributes.len(), 2);
        assert_eq!(
            second.listing_url,
            "https://riven.market/list/PC/Silva_%26_Aegis"
        );
    }

    #[test]
    fn builds_showrivens_url_with_valid_defaults_and_filters() {
        let default_url = build_showrivens_url(&RmRivenQuery::default()).unwrap();
        let params: std::collections::HashMap<String, String> = default_url
            .query_pairs()
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect();
        assert_eq!(params.get("weapon").map(String::as_str), Some("Any"));
        assert_eq!(params.get("stats").map(String::as_str), Some("Any"));
        assert_eq!(params.get("neg").map(String::as_str), Some("all"));
        assert_eq!(params.get("price").map(String::as_str), Some("99999"));
        assert_eq!(params.get("rerolls").map(String::as_str), Some("-1"));
        assert_eq!(params.get("limit").map(String::as_str), Some("100"));

        let filtered_url = build_showrivens_url(&RmRivenQuery {
            weapon: Some("Arca Plasmor".into()),
            stats: vec!["CritChance".into(), "Multi".into()],
            negative_stat: None,
            must_have_negative: true,
            min_price: Some(100),
            max_price: Some(500),
            min_rerolls: Some(2),
            max_rerolls: Some(10),
            limit: 50,
        })
        .unwrap();
        let fparams: std::collections::HashMap<String, String> = filtered_url
            .query_pairs()
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect();
        assert_eq!(fparams.get("weapon").map(String::as_str), Some("Arca_Plasmor"));
        assert_eq!(
            fparams.get("stats").map(String::as_str),
            Some("CritChance,Multi")
        );
        assert_eq!(fparams.get("neg").map(String::as_str), Some("Any"));
        assert_eq!(fparams.get("price").map(String::as_str), Some("500"));
        assert_eq!(fparams.get("rerolls").map(String::as_str), Some("10"));
        assert_eq!(fparams.get("limit").map(String::as_str), Some("50"));

        // Price over 99999 is capped
        let high_price_url = build_showrivens_url(&RmRivenQuery {
            max_price: Some(250_000),
            ..Default::default()
        })
        .unwrap();
        let hparams: std::collections::HashMap<String, String> = high_price_url
            .query_pairs()
            .map(|(k, v)| (k.into_owned(), v.into_owned()))
            .collect();
        assert_eq!(hparams.get("price").map(String::as_str), Some("99999"));
    }
}
