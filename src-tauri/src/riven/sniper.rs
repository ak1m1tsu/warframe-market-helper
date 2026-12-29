use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use chrono::Utc;
use tauri::{AppHandle, Emitter};
use tokio::sync::{mpsc, RwLock};
use uuid::Uuid;

use crate::discord::DiscordNotifier;
use crate::error::AppError;
use crate::logger::AppLogger;
use crate::riven::models::{
    RivenCatalogCache, RivenSniperConfig, RivenSniperHit, RivenSniperRuntimeState,
    RivenSniperSnapshot, RivenSniperStatus,
};
use crate::riven::riven_market::RivenMarketClient;
use crate::riven::search::execute_riven_search;
use crate::storage;
use crate::wfm::http::WfmHttpClient;

const MAX_RECENT_HITS: usize = 50;
const MAX_DISCORD_ALERTS_PER_SCAN: usize = 5;
const MIN_POLL_INTERVAL_SECS: u64 = 30;
const MAX_POLL_INTERVAL_SECS: u64 = 3600;
const DEFAULT_POLL_INTERVAL_SECS: u64 = 60;
const LOOP_TICK_SECS: u64 = 5;

pub const RIVEN_SNIPER_EVENT: &str = "wfm:riven-sniper-update";

pub fn clamp_poll_interval(secs: u64) -> u64 {
    if secs == 0 {
        DEFAULT_POLL_INTERVAL_SECS
    } else {
        secs.clamp(MIN_POLL_INTERVAL_SECS, MAX_POLL_INTERVAL_SECS)
    }
}

enum SniperCmd {
    ScanNow(String),
    Wake,
}

struct SniperInner {
    app: AppHandle,
    http: WfmHttpClient,
    rm: RivenMarketClient,
    discord: DiscordNotifier,
    logger: AppLogger,
    data_dir: PathBuf,
    catalog: Arc<RwLock<Option<RivenCatalogCache>>>,
    configs: RwLock<Vec<RivenSniperConfig>>,
    states: RwLock<HashMap<String, RivenSniperRuntimeState>>,
    seen: RwLock<HashMap<String, HashSet<String>>>,
    recent_hits: RwLock<Vec<RivenSniperHit>>,
}

#[derive(Clone)]
pub struct RivenSniperManager {
    inner: Arc<SniperInner>,
    tx: mpsc::UnboundedSender<SniperCmd>,
}

impl RivenSniperManager {
    #[allow(clippy::too_many_arguments)]
    pub fn spawn(
        app: AppHandle,
        http: WfmHttpClient,
        rm: RivenMarketClient,
        discord: DiscordNotifier,
        logger: AppLogger,
        data_dir: PathBuf,
        catalog: Arc<RwLock<Option<RivenCatalogCache>>>,
        initial_configs: Vec<RivenSniperConfig>,
    ) -> Self {
        let mut states = HashMap::new();
        for cfg in &initial_configs {
            states.insert(
                cfg.id.clone(),
                RivenSniperRuntimeState::idle(cfg.id.clone(), cfg.enabled),
            );
        }

        let inner = Arc::new(SniperInner {
            app,
            http,
            rm,
            discord,
            logger,
            data_dir,
            catalog,
            configs: RwLock::new(initial_configs),
            states: RwLock::new(states),
            seen: RwLock::new(HashMap::new()),
            recent_hits: RwLock::new(Vec::new()),
        });

        let (tx, mut rx) = mpsc::unbounded_channel::<SniperCmd>();
        let worker_inner = inner.clone();

        tauri::async_runtime::spawn(async move {
            let mut ticker = tokio::time::interval(Duration::from_secs(LOOP_TICK_SECS));
            ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);

            loop {
                tokio::select! {
                    _ = ticker.tick() => {
                        let due_ids = find_due_config_ids(&worker_inner).await;
                        for id in due_ids {
                            scan_config_by_id(&worker_inner, &id).await;
                        }
                    }
                    Some(cmd) = rx.recv() => {
                        match cmd {
                            SniperCmd::ScanNow(id) => {
                                scan_config_by_id(&worker_inner, &id).await;
                            }
                            SniperCmd::Wake => {
                                let due_ids = find_due_config_ids(&worker_inner).await;
                                for id in due_ids {
                                    scan_config_by_id(&worker_inner, &id).await;
                                }
                            }
                        }
                    }
                }
            }
        });

        Self { inner, tx }
    }

    pub async fn snapshot(&self) -> RivenSniperSnapshot {
        build_snapshot(&self.inner).await
    }

    pub async fn save_config(&self, mut config: RivenSniperConfig) -> Result<RivenSniperSnapshot, AppError> {
        let name = config.name.trim().to_string();
        if name.is_empty() {
            return Err(AppError::Validation("Sniper name cannot be empty".to_string()));
        }
        config.name = name;
        config.poll_interval_secs = clamp_poll_interval(config.poll_interval_secs);

        let now_ms = Utc::now().timestamp_millis();
        let mut trigger_scan_id: Option<String> = None;

        {
            let mut configs = self.inner.configs.write().await;
            let mut states = self.inner.states.write().await;
            let mut seen = self.inner.seen.write().await;

            let existing_idx = if config.id.trim().is_empty() {
                None
            } else {
                configs.iter().position(|c| c.id == config.id)
            };

            match existing_idx {
                Some(idx) => {
                    let filter_changed = configs[idx].filter != config.filter;
                    config.created_at_ms = configs[idx].created_at_ms;
                    let id = config.id.clone();
                    configs[idx] = config.clone();

                    let entry = states
                        .entry(id.clone())
                        .or_insert_with(|| RivenSniperRuntimeState::idle(id.clone(), config.enabled));
                    if filter_changed {
                        entry.seeded = false;
                        entry.seen_count = 0;
                        entry.last_error = None;
                        seen.remove(&id);
                    }
                    if !config.enabled {
                        entry.status = RivenSniperStatus::Paused;
                    } else if entry.status == RivenSniperStatus::Paused {
                        entry.status = if entry.seeded {
                            RivenSniperStatus::Active
                        } else {
                            RivenSniperStatus::Idle
                        };
                        trigger_scan_id = Some(id);
                    }
                }
                None => {
                    config.id = Uuid::new_v4().to_string();
                    config.created_at_ms = now_ms;
                    let id = config.id.clone();
                    let enabled = config.enabled;
                    configs.push(config);
                    states.insert(id.clone(), RivenSniperRuntimeState::idle(id.clone(), enabled));
                    if enabled {
                        trigger_scan_id = Some(id);
                    }
                }
            }

            storage::save_riven_snipers(&self.inner.data_dir, &configs)?;
        }

        let snap = build_snapshot(&self.inner).await;
        emit_snapshot(&self.inner.app, &snap);

        if let Some(id) = trigger_scan_id {
            let _ = self.tx.send(SniperCmd::ScanNow(id));
        }

        Ok(snap)
    }

    pub async fn toggle_config(&self, id: &str, enabled: bool) -> Result<RivenSniperSnapshot, AppError> {
        let mut found = false;
        {
            let mut configs = self.inner.configs.write().await;
            let mut states = self.inner.states.write().await;
            if let Some(cfg) = configs.iter_mut().find(|c| c.id == id) {
                cfg.enabled = enabled;
                found = true;
                let st = states
                    .entry(id.to_string())
                    .or_insert_with(|| RivenSniperRuntimeState::idle(id.to_string(), enabled));
                st.status = if enabled {
                    if st.seeded {
                        RivenSniperStatus::Active
                    } else {
                        RivenSniperStatus::Idle
                    }
                } else {
                    RivenSniperStatus::Paused
                };
                storage::save_riven_snipers(&self.inner.data_dir, &configs)?;
            }
        }

        if !found {
            return Err(AppError::Validation("Sniper configuration not found".to_string()));
        }

        let snap = build_snapshot(&self.inner).await;
        emit_snapshot(&self.inner.app, &snap);

        if enabled {
            let _ = self.tx.send(SniperCmd::Wake);
        }

        Ok(snap)
    }

    pub async fn delete_config(&self, id: &str) -> Result<RivenSniperSnapshot, AppError> {
        {
            let mut configs = self.inner.configs.write().await;
            let before = configs.len();
            configs.retain(|c| c.id != id);
            if configs.len() == before {
                return Err(AppError::Validation("Sniper configuration not found".to_string()));
            }
            storage::save_riven_snipers(&self.inner.data_dir, &configs)?;
        }
        self.inner.states.write().await.remove(id);
        self.inner.seen.write().await.remove(id);

        let snap = build_snapshot(&self.inner).await;
        emit_snapshot(&self.inner.app, &snap);
        Ok(snap)
    }

    pub async fn scan_now(&self, id: &str) -> Result<RivenSniperSnapshot, AppError> {
        let exists = self.inner.configs.read().await.iter().any(|c| c.id == id);
        if !exists {
            return Err(AppError::Validation("Sniper configuration not found".to_string()));
        }
        scan_config_by_id(&self.inner, id).await;
        Ok(build_snapshot(&self.inner).await)
    }

    pub async fn clear_hits(&self) -> Result<RivenSniperSnapshot, AppError> {
        self.inner.recent_hits.write().await.clear();
        let snap = build_snapshot(&self.inner).await;
        emit_snapshot(&self.inner.app, &snap);
        Ok(snap)
    }
}

async fn find_due_config_ids(inner: &SniperInner) -> Vec<String> {
    let now_ms = Utc::now().timestamp_millis();
    let configs = inner.configs.read().await;
    let states = inner.states.read().await;

    configs
        .iter()
        .filter(|cfg| cfg.enabled)
        .filter(|cfg| {
            let interval_ms = clamp_poll_interval(cfg.poll_interval_secs) as i64 * 1000;
            match states.get(&cfg.id).and_then(|s| s.last_scan_ms) {
                None => true,
                Some(last_ms) => now_ms.saturating_sub(last_ms) >= interval_ms,
            }
        })
        .map(|cfg| cfg.id.clone())
        .collect()
}

async fn ensure_catalog_loaded(inner: &SniperInner) -> Option<RivenCatalogCache> {
    if let Some(cache) = inner.catalog.read().await.clone() {
        return Some(cache);
    }
    let weapons = inner.http.get_riven_weapons().await.ok()?;
    let attributes = inner.http.get_riven_attributes().await.ok()?;
    let cache = RivenCatalogCache {
        fetched_at_unix: Utc::now().timestamp(),
        weapons,
        attributes,
    };
    let _ = storage::save_riven_catalog_cache(&inner.data_dir, &cache);
    *inner.catalog.write().await = Some(cache.clone());
    Some(cache)
}

async fn scan_config_by_id(inner: &SniperInner, id: &str) {
    let Some(cfg) = inner.configs.read().await.iter().find(|c| c.id == id).cloned() else {
        return;
    };

    // Mark scanning
    {
        let mut states = inner.states.write().await;
        let st = states
            .entry(cfg.id.clone())
            .or_insert_with(|| RivenSniperRuntimeState::idle(cfg.id.clone(), cfg.enabled));
        st.status = RivenSniperStatus::Scanning;
    }
    emit_snapshot(&inner.app, &build_snapshot(inner).await);

    let Some(catalog) = ensure_catalog_loaded(inner).await else {
        let mut states = inner.states.write().await;
        if let Some(st) = states.get_mut(&cfg.id) {
            st.status = RivenSniperStatus::Error;
            st.last_scan_ms = Some(Utc::now().timestamp_millis());
            st.last_error = Some("Failed to load riven catalog".to_string());
        }
        drop(states);
        emit_snapshot(&inner.app, &build_snapshot(inner).await);
        return;
    };

    let result = execute_riven_search(
        &inner.http,
        &inner.rm,
        &inner.logger,
        &cfg.filter,
        &catalog.weapons,
        &catalog.attributes,
    )
    .await;

    let now_ms = Utc::now().timestamp_millis();

    match result {
        Ok(resp) => {
            let mut new_listings = Vec::new();
            let was_seeded: bool;
            let seen_count: usize;

            {
                let mut seen_map = inner.seen.write().await;
                let seen_set = seen_map.entry(cfg.id.clone()).or_default();
                let states = inner.states.read().await;
                was_seeded = states.get(&cfg.id).is_some_and(|s| s.seeded);
                drop(states);

                for listing in resp.listings {
                    let key = format!("{}:{}", listing.source.as_str(), listing.id);
                    if seen_set.insert(key) && was_seeded {
                        new_listings.push(listing);
                    }
                }
                seen_count = seen_set.len();
            }

            let mut discord_sent_count = 0usize;
            if was_seeded && !new_listings.is_empty() {
                let mut new_hits = Vec::with_capacity(new_listings.len());
                for listing in new_listings {
                    let discord_sent = if cfg.notify_discord
                        && discord_sent_count < MAX_DISCORD_ALERTS_PER_SCAN
                    {
                        let sent = inner
                            .discord
                            .notify_riven_sniped(&cfg.name, &listing, cfg.mention_user)
                            .await;
                        if sent {
                            discord_sent_count += 1;
                        }
                        sent
                    } else {
                        false
                    };
                    new_hits.push(RivenSniperHit {
                        id: Uuid::new_v4().to_string(),
                        config_id: cfg.id.clone(),
                        config_name: cfg.name.clone(),
                        detected_at_ms: now_ms,
                        listing,
                        discord_sent,
                    });
                }

                let new_count = new_hits.len();
                let mut hits = inner.recent_hits.write().await;
                new_hits.extend(hits.drain(..));
                new_hits.truncate(MAX_RECENT_HITS);
                *hits = new_hits;
                drop(hits);

                inner.logger.info(
                    "riven-sniper",
                    format!(
                        "Sniper '{}' found {new_count} new listing(s) ({discord_sent_count} Discord alert(s))",
                        cfg.name
                    ),
                );
            } else if !was_seeded {
                inner.logger.info(
                    "riven-sniper",
                    format!(
                        "Sniper '{}' seeded with {seen_count} existing listing(s)",
                        cfg.name
                    ),
                );
            }

            let mut states = inner.states.write().await;
            let st = states
                .entry(cfg.id.clone())
                .or_insert_with(|| RivenSniperRuntimeState::idle(cfg.id.clone(), cfg.enabled));
            st.seeded = true;
            st.seen_count = seen_count;
            if was_seeded && !resp.warnings.is_empty() {
                st.last_error = Some(resp.warnings.join("; "));
            } else {
                st.last_error = None;
            }
            st.last_scan_ms = Some(now_ms);
            st.status = if cfg.enabled {
                RivenSniperStatus::Active
            } else {
                RivenSniperStatus::Paused
            };
        }
        Err(err) => {
            inner.logger.warn(
                "riven-sniper",
                format!("Sniper '{}' scan failed: {err}", cfg.name),
            );
            let mut states = inner.states.write().await;
            let st = states
                .entry(cfg.id.clone())
                .or_insert_with(|| RivenSniperRuntimeState::idle(cfg.id.clone(), cfg.enabled));
            st.status = RivenSniperStatus::Error;
            st.last_scan_ms = Some(now_ms);
            st.last_error = Some(err.to_string());
        }
    }

    // Update matched_count for this config from recent_hits
    let hits_for_cfg = inner
        .recent_hits
        .read()
        .await
        .iter()
        .filter(|h| h.config_id == cfg.id)
        .count();
    if let Some(st) = inner.states.write().await.get_mut(&cfg.id) {
        st.matched_count = hits_for_cfg;
    }

    emit_snapshot(&inner.app, &build_snapshot(inner).await);
}

async fn build_snapshot(inner: &SniperInner) -> RivenSniperSnapshot {
    let configs = inner.configs.read().await.clone();
    let states_map = inner.states.read().await;
    let states = configs
        .iter()
        .map(|cfg| {
            states_map
                .get(&cfg.id)
                .cloned()
                .unwrap_or_else(|| RivenSniperRuntimeState::idle(cfg.id.clone(), cfg.enabled))
        })
        .collect();
    let recent_hits = inner.recent_hits.read().await.clone();
    RivenSniperSnapshot {
        configs,
        states,
        recent_hits,
    }
}

fn emit_snapshot(app: &AppHandle, snap: &RivenSniperSnapshot) {
    let _ = app.emit(RIVEN_SNIPER_EVENT, snap);
}
