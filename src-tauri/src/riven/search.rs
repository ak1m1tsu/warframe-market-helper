use std::collections::HashSet;

use chrono::Utc;

use crate::error::AppError;
use crate::logger::AppLogger;
use crate::riven::matcher::{build_query_plans, evaluate_listing, sort_listings, validate_filter};
use crate::riven::models::{
    RivenAttributeMeta, RivenListing, RivenSearchFilter, RivenSearchResponse, RivenSource,
    RivenWeapon,
};
use crate::riven::riven_market::{RivenMarketClient, RmRivenQuery};
use crate::riven::stat_map::wfm_slug_to_rm_stat;
use crate::wfm::http::{map_wfm_auction_to_listing, WfmHttpClient, WfmRivenAuctionQuery};

pub async fn execute_riven_search(
    http: &WfmHttpClient,
    rm: &RivenMarketClient,
    logger: &AppLogger,
    filter: &RivenSearchFilter,
    weapons: &[RivenWeapon],
    attributes: &[RivenAttributeMeta],
) -> Result<RivenSearchResponse, AppError> {
    validate_filter(filter, weapons, attributes).map_err(AppError::Validation)?;

    let plans = build_query_plans(filter);
    let active_sources: Vec<RivenSource> = if filter.sources.is_empty() {
        vec![RivenSource::WarframeMarket, RivenSource::RivenMarket]
    } else {
        filter.sources.clone()
    };

    let want_wfm = active_sources.contains(&RivenSource::WarframeMarket);
    let want_rm = active_sources.contains(&RivenSource::RivenMarket);

    let weapon_display_name = filter
        .weapon_slug
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|slug| {
            weapons
                .iter()
                .find(|w| w.slug.eq_ignore_ascii_case(slug))
                .map(|w| w.name.clone())
        });

    let wfm_fut = async {
        if !want_wfm {
            return (Vec::new(), Vec::new(), false, 0usize);
        }
        let mut results: Vec<RivenListing> = Vec::new();
        let mut warnings: Vec<String> = Vec::new();
        let mut succeeded = 0usize;
        let mut failed = 0usize;

        for plan in &plans {
            let query = WfmRivenAuctionQuery {
                weapon_url_name: filter.weapon_slug.clone(),
                positive_stats: plan.positive_stats.clone(),
                negative_stat: plan.negative_stat.clone(),
                must_have_negative: filter.must_have_negative,
                re_rolls_min: filter.min_rerolls,
                re_rolls_max: filter.max_rerolls,
            };
            match http.search_riven_auctions(&query).await {
                Ok(auctions) => {
                    succeeded += 1;
                    for auc in auctions {
                        if auc.visible == Some(false) || auc.closed == Some(true) {
                            continue;
                        }
                        results.push(map_wfm_auction_to_listing(auc, weapons, attributes));
                    }
                }
                Err(err) => {
                    failed += 1;
                    let msg = format!("warframe.market search error: {err}");
                    logger.warn("riven", &msg);
                    if !warnings.contains(&msg) {
                        warnings.push(msg);
                    }
                }
            }
        }

        let all_failed = failed > 0 && succeeded == 0;
        let fetched = results.len();
        (results, warnings, all_failed, fetched)
    };

    let rm_fut = async {
        if !want_rm {
            return (Vec::new(), Vec::new(), false, 0usize);
        }
        let mut results: Vec<RivenListing> = Vec::new();
        let mut warnings: Vec<String> = Vec::new();
        let mut succeeded = 0usize;
        let mut failed = 0usize;
        let mut skipped_unmapped = 0usize;

        for plan in &plans {
            let mut rm_stats = Vec::new();
            let mut missing_mapping = false;

            for slug in &plan.positive_stats {
                if let Some(rm_key) = wfm_slug_to_rm_stat(slug) {
                    rm_stats.push(rm_key.to_string());
                } else {
                    missing_mapping = true;
                    break;
                }
            }

            let rm_neg = if let Some(neg_slug) = plan.negative_stat.as_deref() {
                if let Some(rm_key) = wfm_slug_to_rm_stat(neg_slug) {
                    Some(rm_key.to_string())
                } else {
                    missing_mapping = true;
                    None
                }
            } else {
                None
            };

            if missing_mapping {
                skipped_unmapped += 1;
                continue;
            }

            let query = RmRivenQuery {
                weapon: weapon_display_name.clone(),
                stats: rm_stats,
                negative_stat: rm_neg,
                must_have_negative: filter.must_have_negative,
                min_price: filter.min_price,
                max_price: filter.max_price,
                min_rerolls: filter.min_rerolls,
                max_rerolls: filter.max_rerolls,
                limit: 100,
            };

            match rm.search_rivens(&query, weapons, attributes).await {
                Ok(mut items) => {
                    succeeded += 1;
                    results.append(&mut items);
                }
                Err(err) => {
                    failed += 1;
                    let msg = format!("riven.market search error: {err}");
                    logger.warn("riven", &msg);
                    if !warnings.contains(&msg) {
                        warnings.push(msg);
                    }
                }
            }
        }

        if skipped_unmapped > 0 {
            warnings.push(format!(
                "Skipped {skipped_unmapped} riven.market query plan(s) with stats unsupported by riven.market"
            ));
        }

        let all_failed = failed > 0 && succeeded == 0;
        let fetched = results.len();
        (results, warnings, all_failed, fetched)
    };

    let ((wfm_listings, wfm_warnings, wfm_failed, wfm_fetched), (rm_listings, rm_warnings, rm_failed, rm_fetched)) =
        tokio::join!(wfm_fut, rm_fut);

    let total_fetched = wfm_fetched + rm_fetched;
    let mut warnings = wfm_warnings;
    warnings.extend(rm_warnings);

    let attempted_all_failed = match (want_wfm, want_rm) {
        (true, true) => wfm_failed && rm_failed,
        (true, false) => wfm_failed,
        (false, true) => rm_failed,
        (false, false) => false,
    };

    if attempted_all_failed && total_fetched == 0 {
        let message = if warnings.is_empty() {
            "All riven search sources failed".to_string()
        } else {
            warnings.join("; ")
        };
        return Err(AppError::Api {
            status: 502,
            message,
        });
    }

    let mut seen: HashSet<(RivenSource, String)> = HashSet::new();
    let mut listings: Vec<RivenListing> = Vec::new();
    for mut listing in wfm_listings.into_iter().chain(rm_listings.into_iter()) {
        if !seen.insert((listing.source, listing.id.clone())) {
            continue;
        }
        if evaluate_listing(&mut listing, filter) {
            listings.push(listing);
        }
    }

    sort_listings(&mut listings, filter.sort_by);

    Ok(RivenSearchResponse {
        listings,
        warnings,
        total_fetched,
        fetched_at_ms: Utc::now().timestamp_millis(),
    })
}
