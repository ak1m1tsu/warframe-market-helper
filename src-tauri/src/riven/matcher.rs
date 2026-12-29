use std::collections::HashSet;

use crate::riven::models::{
    RivenAttributeMeta, RivenListing, RivenSearchFilter, RivenSellerStatus,
    RivenSellerStatusFilter, RivenSortBy, RivenWeapon,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QueryPlan {
    pub positive_stats: Vec<String>,
    pub negative_stat: Option<String>,
}

fn weapon_matches_exclusive(weapon: &RivenWeapon, exclusive_to: &[String]) -> bool {
    if exclusive_to.is_empty() {
        return true;
    }
    exclusive_to.iter().any(|ex| {
        weapon
            .group
            .as_deref()
            .is_some_and(|g| g.eq_ignore_ascii_case(ex))
            || weapon
                .riven_type
                .as_deref()
                .is_some_and(|t| t.eq_ignore_ascii_case(ex))
            || weapon.slug.eq_ignore_ascii_case(ex)
    })
}

pub fn validate_filter(
    filter: &RivenSearchFilter,
    weapons: &[RivenWeapon],
    attributes: &[RivenAttributeMeta],
) -> Result<(), String> {
    if filter.positive_stats.len() > 3 {
        return Err("At most 3 positive stats can be selected".to_string());
    }

    if let (Some(min), Some(max)) = (filter.min_price, filter.max_price) {
        if min > max {
            return Err("Minimum price cannot exceed maximum price".to_string());
        }
    }

    if let (Some(min), Some(max)) = (filter.min_rerolls, filter.max_rerolls) {
        if min > max {
            return Err("Minimum rerolls cannot exceed maximum rerolls".to_string());
        }
    }

    if let Some(min_match) = filter.min_match_percent {
        if min_match > 100 {
            return Err("Minimum match percentage must be between 0 and 100".to_string());
        }
    }

    let mut seen_slugs: HashSet<String> = HashSet::new();
    for stat in &filter.positive_stats {
        let slug = stat.slug.trim();
        if slug.is_empty() {
            return Err("Positive stat slug cannot be empty".to_string());
        }
        let key = slug.to_ascii_lowercase();
        if !seen_slugs.insert(key) {
            return Err(format!("Duplicate stat selected: {slug}"));
        }
    }

    if let Some(neg) = filter.negative_stat.as_ref() {
        let slug = neg.slug.trim();
        if slug.is_empty() {
            return Err("Negative stat slug cannot be empty".to_string());
        }
        if !seen_slugs.insert(slug.to_ascii_lowercase()) {
            return Err(format!("Stat cannot be both positive and negative: {slug}"));
        }
        if let Some(meta) = attributes
            .iter()
            .find(|a| a.slug.eq_ignore_ascii_case(slug))
        {
            if meta.positive_only {
                return Err(format!(
                    "{} cannot be selected as a negative stat",
                    meta.name
                ));
            }
        }
    }

    if let Some(weapon_slug) = filter
        .weapon_slug
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if let Some(weapon) = weapons
            .iter()
            .find(|w| w.slug.eq_ignore_ascii_case(weapon_slug))
        {
            let selected_slugs = filter
                .positive_stats
                .iter()
                .map(|s| s.slug.as_str())
                .chain(filter.negative_stat.iter().map(|s| s.slug.as_str()));
            for slug in selected_slugs {
                if let Some(meta) = attributes
                    .iter()
                    .find(|a| a.slug.eq_ignore_ascii_case(slug))
                {
                    if !weapon_matches_exclusive(weapon, &meta.exclusive_to) {
                        return Err(format!(
                            "Stat '{}' is not available for {}",
                            meta.name, weapon.name
                        ));
                    }
                }
            }
        }
    }

    Ok(())
}

pub fn build_query_plans(filter: &RivenSearchFilter) -> Vec<QueryPlan> {
    let req_pos: Vec<String> = filter
        .positive_stats
        .iter()
        .filter(|s| s.required)
        .map(|s| s.slug.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();
    let opt_pos: Vec<String> = filter
        .positive_stats
        .iter()
        .filter(|s| !s.required)
        .map(|s| s.slug.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect();

    let req_neg: Option<String> = filter
        .negative_stat
        .as_ref()
        .filter(|s| s.required)
        .map(|s| s.slug.trim().to_string())
        .filter(|s| !s.is_empty());
    let opt_neg: Option<String> = filter
        .negative_stat
        .as_ref()
        .filter(|s| !s.required)
        .map(|s| s.slug.trim().to_string())
        .filter(|s| !s.is_empty());

    let has_req = !req_pos.is_empty() || req_neg.is_some();
    let has_opt = !opt_pos.is_empty() || opt_neg.is_some();

    if !has_req && !has_opt {
        return vec![QueryPlan {
            positive_stats: Vec::new(),
            negative_stat: None,
        }];
    }

    if has_req && !has_opt {
        return vec![QueryPlan {
            positive_stats: req_pos,
            negative_stat: req_neg,
        }];
    }

    let mut plans = Vec::new();
    if has_req && has_opt {
        for opt in opt_pos {
            let mut pos = req_pos.clone();
            if pos.len() < 3 {
                pos.push(opt);
            }
            plans.push(QueryPlan {
                positive_stats: pos,
                negative_stat: req_neg.clone(),
            });
        }
        if let Some(neg) = opt_neg {
            plans.push(QueryPlan {
                positive_stats: req_pos,
                negative_stat: Some(neg),
            });
        }
    } else {
        // Optional only
        for opt in opt_pos {
            plans.push(QueryPlan {
                positive_stats: vec![opt],
                negative_stat: None,
            });
        }
        if let Some(neg) = opt_neg {
            plans.push(QueryPlan {
                positive_stats: Vec::new(),
                negative_stat: Some(neg),
            });
        }
    }

    if plans.is_empty() {
        plans.push(QueryPlan {
            positive_stats: Vec::new(),
            negative_stat: None,
        });
    }
    plans
}

fn seller_matches(status: RivenSellerStatus, filter: RivenSellerStatusFilter) -> bool {
    match filter {
        RivenSellerStatusFilter::All => true,
        RivenSellerStatusFilter::OnlineOrIngame => {
            matches!(status, RivenSellerStatus::Ingame | RivenSellerStatus::Online)
        }
        RivenSellerStatusFilter::IngameOnly => status == RivenSellerStatus::Ingame,
    }
}

pub fn evaluate_listing(listing: &mut RivenListing, filter: &RivenSearchFilter) -> bool {
    if !filter.sources.is_empty() && !filter.sources.contains(&listing.source) {
        return false;
    }

    if let Some(ws) = filter
        .weapon_slug
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if !listing.weapon_slug.eq_ignore_ascii_case(ws) {
            return false;
        }
    }

    if filter.must_have_negative && !listing.attributes.iter().any(|a| !a.positive) {
        return false;
    }

    if let Some(min_price) = filter.min_price {
        match listing.price {
            Some(p) if p >= min_price => {}
            _ => return false,
        }
    }
    if let Some(max_price) = filter.max_price {
        match listing.price {
            Some(p) if p <= max_price => {}
            _ => return false,
        }
    }

    if let Some(min_rerolls) = filter.min_rerolls {
        match listing.rerolls {
            Some(r) if r >= min_rerolls => {}
            _ => return false,
        }
    }
    if let Some(max_rerolls) = filter.max_rerolls {
        match listing.rerolls {
            Some(r) if r <= max_rerolls => {}
            _ => return false,
        }
    }

    if !seller_matches(listing.seller_status, filter.seller_status) {
        return false;
    }

    // Reset matched flags before scoring
    for attr in &mut listing.attributes {
        attr.matched = false;
    }

    let req_pos: Vec<&str> = filter
        .positive_stats
        .iter()
        .filter(|s| s.required)
        .map(|s| s.slug.trim())
        .filter(|s| !s.is_empty())
        .collect();
    let opt_pos: Vec<&str> = filter
        .positive_stats
        .iter()
        .filter(|s| !s.required)
        .map(|s| s.slug.trim())
        .filter(|s| !s.is_empty())
        .collect();
    let req_neg: Option<&str> = filter
        .negative_stat
        .as_ref()
        .filter(|s| s.required)
        .map(|s| s.slug.trim())
        .filter(|s| !s.is_empty());
    let opt_neg: Option<&str> = filter
        .negative_stat
        .as_ref()
        .filter(|s| !s.required)
        .map(|s| s.slug.trim())
        .filter(|s| !s.is_empty());

    let mut matched_filter_stats = 0usize;

    // Required positive stats: ALL must match
    for slug in &req_pos {
        let found = listing
            .attributes
            .iter()
            .position(|a| a.positive && a.slug.eq_ignore_ascii_case(slug));
        let Some(idx) = found else {
            return false;
        };
        listing.attributes[idx].matched = true;
        matched_filter_stats += 1;
    }

    // Required negative stat
    if let Some(slug) = req_neg {
        let found = listing
            .attributes
            .iter()
            .position(|a| !a.positive && a.slug.eq_ignore_ascii_case(slug));
        let Some(idx) = found else {
            return false;
        };
        listing.attributes[idx].matched = true;
        matched_filter_stats += 1;
    }

    // Optional stats: if any specified, AT LEAST ONE must match
    let mut opt_matched = 0usize;
    for slug in &opt_pos {
        if let Some(idx) = listing
            .attributes
            .iter()
            .position(|a| a.positive && a.slug.eq_ignore_ascii_case(slug))
        {
            listing.attributes[idx].matched = true;
            opt_matched += 1;
        }
    }
    if let Some(slug) = opt_neg {
        if let Some(idx) = listing
            .attributes
            .iter()
            .position(|a| !a.positive && a.slug.eq_ignore_ascii_case(slug))
        {
            listing.attributes[idx].matched = true;
            opt_matched += 1;
        }
    }

    let has_optional = !opt_pos.is_empty() || opt_neg.is_some();
    if has_optional && opt_matched == 0 {
        return false;
    }
    matched_filter_stats += opt_matched;

    let total_selected =
        req_pos.len() + opt_pos.len() + usize::from(req_neg.is_some()) + usize::from(opt_neg.is_some());

    listing.match_percent = if total_selected == 0 {
        0
    } else {
        ((matched_filter_stats as f64 / total_selected as f64) * 100.0).round() as u8
    };

    if let Some(min_match) = filter.min_match_percent {
        if listing.match_percent < min_match {
            return false;
        }
    }

    true
}

fn price_asc_key(p: Option<u32>) -> u32 {
    p.unwrap_or(u32::MAX)
}

fn price_desc_key(p: Option<u32>) -> (u8, std::cmp::Reverse<u32>) {
    match p {
        Some(v) => (0, std::cmp::Reverse(v)),
        None => (1, std::cmp::Reverse(0)),
    }
}

fn newest_key(listing: &RivenListing) -> (u8, std::cmp::Reverse<&str>) {
    let ts = listing
        .updated_at
        .as_deref()
        .or(listing.created_at.as_deref())
        .filter(|s| !s.is_empty());
    match ts {
        Some(s) => (0, std::cmp::Reverse(s)),
        None => (1, std::cmp::Reverse("")),
    }
}

pub fn sort_listings(listings: &mut [RivenListing], sort_by: RivenSortBy) {
    listings.sort_by(|a, b| match sort_by {
        RivenSortBy::BestMatch => b
            .match_percent
            .cmp(&a.match_percent)
            .then_with(|| price_asc_key(a.price).cmp(&price_asc_key(b.price)))
            .then_with(|| newest_key(a).cmp(&newest_key(b))),
        RivenSortBy::PriceAsc => price_asc_key(a.price)
            .cmp(&price_asc_key(b.price))
            .then_with(|| b.match_percent.cmp(&a.match_percent)),
        RivenSortBy::PriceDesc => price_desc_key(a.price)
            .cmp(&price_desc_key(b.price))
            .then_with(|| b.match_percent.cmp(&a.match_percent)),
        RivenSortBy::Newest => newest_key(a)
            .cmp(&newest_key(b))
            .then_with(|| b.match_percent.cmp(&a.match_percent)),
        RivenSortBy::RerollsAsc => a
            .rerolls
            .unwrap_or(u32::MAX)
            .cmp(&b.rerolls.unwrap_or(u32::MAX))
            .then_with(|| price_asc_key(a.price).cmp(&price_asc_key(b.price))),
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::riven::models::{RivenListingAttr, RivenSource, RivenStatFilter};

    fn sample_weapons() -> Vec<RivenWeapon> {
        vec![RivenWeapon {
            id: "w1".to_string(),
            slug: "torid".to_string(),
            name: "Torid".to_string(),
            group: Some("primary".to_string()),
            riven_type: Some("rifle".to_string()),
            disposition: Some(1.3),
            req_mastery_rank: Some(4),
            icon: None,
            thumb: None,
        }]
    }

    fn sample_attrs() -> Vec<RivenAttributeMeta> {
        vec![
            RivenAttributeMeta {
                id: "a1".to_string(),
                slug: "critical_chance".to_string(),
                name: "Critical Chance".to_string(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".to_string()),
                positive_only: false,
                positive_is_negative: false,
                exclusive_to: vec![],
            },
            RivenAttributeMeta {
                id: "a2".to_string(),
                slug: "critical_damage".to_string(),
                name: "Critical Damage".to_string(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".to_string()),
                positive_only: false,
                positive_is_negative: false,
                exclusive_to: vec![],
            },
            RivenAttributeMeta {
                id: "a3".to_string(),
                slug: "range".to_string(),
                name: "Range".to_string(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".to_string()),
                positive_only: false,
                positive_is_negative: false,
                exclusive_to: vec!["melee".to_string()],
            },
            RivenAttributeMeta {
                id: "a4".to_string(),
                slug: "recoil".to_string(),
                name: "Recoil".to_string(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".to_string()),
                positive_only: false,
                positive_is_negative: true,
                exclusive_to: vec!["rifle".to_string(), "pistol".to_string()],
            },
            RivenAttributeMeta {
                id: "a5".to_string(),
                slug: "multishot".to_string(),
                name: "Multishot".to_string(),
                group: None,
                prefix: None,
                suffix: None,
                unit: Some("percent".to_string()),
                positive_only: true,
                positive_is_negative: false,
                exclusive_to: vec!["rifle".to_string()],
            },
        ]
    }

    fn make_listing(
        id: &str,
        price: Option<u32>,
        rerolls: Option<u32>,
        status: RivenSellerStatus,
        attrs: Vec<(&str, f64, bool)>,
    ) -> RivenListing {
        RivenListing {
            id: id.to_string(),
            source: RivenSource::WarframeMarket,
            weapon_slug: "torid".to_string(),
            weapon_name: "Torid".to_string(),
            weapon_thumb: None,
            riven_name: "Critatis".to_string(),
            price,
            starting_price: price,
            buyout_price: price,
            top_bid: None,
            is_direct_sell: true,
            mastery_level: Some(10),
            mod_rank: Some(8),
            rerolls,
            polarity: Some("madurai".to_string()),
            attributes: attrs
                .into_iter()
                .map(|(slug, value, positive)| RivenListingAttr {
                    slug: slug.to_string(),
                    name: slug.to_string(),
                    value,
                    positive,
                    unit: Some("percent".to_string()),
                    positive_is_negative: false,
                    matched: false,
                })
                .collect(),
            match_percent: 0,
            seller_name: "Tenno".to_string(),
            seller_status: status,
            seller_reputation: Some(5),
            listing_url: "https://warframe.market/auction/1".to_string(),
            whisper_message: "/w Tenno hi".to_string(),
            note: None,
            created_at: None,
            updated_at: Some("2026-01-01T00:00:00Z".to_string()),
            age_label: None,
        }
    }

    #[test]
    fn validates_filter_constraints() {
        let weapons = sample_weapons();
        let attrs = sample_attrs();

        // Max 3 positive stats
        let f_four = RivenSearchFilter {
            positive_stats: vec![
                RivenStatFilter { slug: "a".into(), required: true },
                RivenStatFilter { slug: "b".into(), required: true },
                RivenStatFilter { slug: "c".into(), required: true },
                RivenStatFilter { slug: "d".into(), required: true },
            ],
            ..Default::default()
        };
        assert!(validate_filter(&f_four, &weapons, &attrs).is_err());

        // Duplicate across pos & neg
        let f_dup = RivenSearchFilter {
            positive_stats: vec![RivenStatFilter {
                slug: "critical_chance".into(),
                required: true,
            }],
            negative_stat: Some(RivenStatFilter {
                slug: "critical_chance".into(),
                required: false,
            }),
            ..Default::default()
        };
        assert!(validate_filter(&f_dup, &weapons, &attrs).is_err());

        // positive_only as negative
        let f_pos_only = RivenSearchFilter {
            negative_stat: Some(RivenStatFilter {
                slug: "multishot".into(),
                required: true,
            }),
            ..Default::default()
        };
        assert!(validate_filter(&f_pos_only, &weapons, &attrs).is_err());

        // exclusive_to mismatch
        let f_excl = RivenSearchFilter {
            weapon_slug: Some("torid".into()),
            positive_stats: vec![RivenStatFilter {
                slug: "range".into(),
                required: true,
            }],
            ..Default::default()
        };
        assert!(validate_filter(&f_excl, &weapons, &attrs).is_err());

        // min > max
        let f_price = RivenSearchFilter {
            min_price: Some(500),
            max_price: Some(100),
            ..Default::default()
        };
        assert!(validate_filter(&f_price, &weapons, &attrs).is_err());

        // Valid rifle filter
        let f_ok = RivenSearchFilter {
            weapon_slug: Some("torid".into()),
            positive_stats: vec![
                RivenStatFilter { slug: "critical_chance".into(), required: true },
                RivenStatFilter { slug: "multishot".into(), required: false },
            ],
            negative_stat: Some(RivenStatFilter {
                slug: "recoil".into(),
                required: false,
            }),
            ..Default::default()
        };
        assert!(validate_filter(&f_ok, &weapons, &attrs).is_ok());
    }

    #[test]
    fn builds_query_plans_for_all_required_optional_combos() {
        // No stats
        let p0 = build_query_plans(&RivenSearchFilter::default());
        assert_eq!(p0.len(), 1);
        assert!(p0[0].positive_stats.is_empty());
        assert!(p0[0].negative_stat.is_none());

        // Required only
        let f_req = RivenSearchFilter {
            positive_stats: vec![RivenStatFilter {
                slug: "cc".into(),
                required: true,
            }],
            negative_stat: Some(RivenStatFilter {
                slug: "zoom".into(),
                required: true,
            }),
            ..Default::default()
        };
        let p_req = build_query_plans(&f_req);
        assert_eq!(p_req.len(), 1);
        assert_eq!(p_req[0].positive_stats, vec!["cc"]);
        assert_eq!(p_req[0].negative_stat.as_deref(), Some("zoom"));

        // Required + optional
        let f_mix = RivenSearchFilter {
            positive_stats: vec![
                RivenStatFilter { slug: "cc".into(), required: true },
                RivenStatFilter { slug: "cd".into(), required: false },
                RivenStatFilter { slug: "ms".into(), required: false },
            ],
            negative_stat: Some(RivenStatFilter {
                slug: "zoom".into(),
                required: false,
            }),
            ..Default::default()
        };
        let p_mix = build_query_plans(&f_mix);
        assert_eq!(p_mix.len(), 3);
        assert_eq!(p_mix[0].positive_stats, vec!["cc", "cd"]);
        assert_eq!(p_mix[1].positive_stats, vec!["cc", "ms"]);
        assert_eq!(p_mix[2].positive_stats, vec!["cc"]);
        assert_eq!(p_mix[2].negative_stat.as_deref(), Some("zoom"));

        // Optional only
        let f_opt = RivenSearchFilter {
            positive_stats: vec![
                RivenStatFilter { slug: "cc".into(), required: false },
                RivenStatFilter { slug: "cd".into(), required: false },
            ],
            negative_stat: Some(RivenStatFilter {
                slug: "zoom".into(),
                required: false,
            }),
            ..Default::default()
        };
        let p_opt = build_query_plans(&f_opt);
        assert_eq!(p_opt.len(), 3);
    }

    #[test]
    fn evaluates_required_optional_filters_and_match_percent() {
        let filter = RivenSearchFilter {
            weapon_slug: Some("torid".into()),
            positive_stats: vec![
                RivenStatFilter { slug: "critical_chance".into(), required: true },
                RivenStatFilter { slug: "critical_damage".into(), required: false },
                RivenStatFilter { slug: "multishot".into(), required: false },
            ],
            must_have_negative: true,
            min_price: Some(100),
            max_price: Some(1000),
            max_rerolls: Some(50),
            seller_status: RivenSellerStatusFilter::OnlineOrIngame,
            ..Default::default()
        };

        // Matches req CC + opt CD (2/3 = 67%) with negative
        let mut good = make_listing(
            "1",
            Some(500),
            Some(10),
            RivenSellerStatus::Ingame,
            vec![
                ("critical_chance", 150.0, true),
                ("critical_damage", 120.0, true),
                ("zoom", -40.0, false),
            ],
        );
        assert!(evaluate_listing(&mut good, &filter));
        assert_eq!(good.match_percent, 67);
        assert!(good.attributes[0].matched);
        assert!(good.attributes[1].matched);
        assert!(!good.attributes[2].matched);

        // Fails: missing optional stat (only required CC present)
        let mut no_opt = make_listing(
            "2",
            Some(500),
            Some(10),
            RivenSellerStatus::Ingame,
            vec![
                ("critical_chance", 150.0, true),
                ("fire_rate", 60.0, true),
                ("zoom", -40.0, false),
            ],
        );
        assert!(!evaluate_listing(&mut no_opt, &filter));

        // Fails: must_have_negative
        let mut no_neg = make_listing(
            "3",
            Some(500),
            Some(10),
            RivenSellerStatus::Online,
            vec![
                ("critical_chance", 150.0, true),
                ("critical_damage", 120.0, true),
            ],
        );
        assert!(!evaluate_listing(&mut no_neg, &filter));

        // Fails: offline seller
        let mut offline = make_listing(
            "4",
            Some(500),
            Some(10),
            RivenSellerStatus::Offline,
            vec![
                ("critical_chance", 150.0, true),
                ("critical_damage", 120.0, true),
                ("zoom", -40.0, false),
            ],
        );
        assert!(!evaluate_listing(&mut offline, &filter));

        // Fails: min_match_percent
        let mut strict = filter.clone();
        strict.min_match_percent = Some(100);
        assert!(!evaluate_listing(&mut good, &strict));
    }

    #[test]
    fn sorts_listings_by_all_modes() {
        let mut a = make_listing("a", Some(300), Some(5), RivenSellerStatus::Ingame, vec![]);
        a.match_percent = 67;
        a.updated_at = Some("2026-01-01T10:00:00Z".into());

        let mut b = make_listing("b", Some(500), Some(20), RivenSellerStatus::Ingame, vec![]);
        b.match_percent = 100;
        b.updated_at = Some("2026-01-02T10:00:00Z".into());

        let mut c = make_listing("c", None, Some(0), RivenSellerStatus::Ingame, vec![]);
        c.match_percent = 100;
        c.updated_at = Some("2026-01-03T10:00:00Z".into());

        let mut list = vec![a.clone(), b.clone(), c.clone()];
        sort_listings(&mut list, RivenSortBy::BestMatch);
        assert_eq!(list.iter().map(|l| l.id.as_str()).collect::<Vec<_>>(), vec!["b", "c", "a"]);

        sort_listings(&mut list, RivenSortBy::PriceAsc);
        assert_eq!(list.iter().map(|l| l.id.as_str()).collect::<Vec<_>>(), vec!["a", "b", "c"]);

        sort_listings(&mut list, RivenSortBy::PriceDesc);
        assert_eq!(list.iter().map(|l| l.id.as_str()).collect::<Vec<_>>(), vec!["b", "a", "c"]);

        sort_listings(&mut list, RivenSortBy::Newest);
        assert_eq!(list.iter().map(|l| l.id.as_str()).collect::<Vec<_>>(), vec!["c", "b", "a"]);

        sort_listings(&mut list, RivenSortBy::RerollsAsc);
        assert_eq!(list.iter().map(|l| l.id.as_str()).collect::<Vec<_>>(), vec!["c", "a", "b"]);
    }
}
