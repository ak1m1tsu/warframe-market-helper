use std::fmt;
use std::sync::atomic::Ordering;
use std::sync::OnceLock;

use chrono::{DateTime, Utc};
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::UpdaterExt;
use tokio::sync::{Mutex, RwLock};

use crate::error::AppError;
use crate::logger::AppLogger;
use crate::state::AppState;
use crate::wfm::models::{
    ProxyMode, ProxySettings, UpdateAvailableInfo, UpdateChannel, UpdateCheckResult,
    UpdateCheckStatus, UpdateProgressEvent, UpdateProgressStage, UpdateSettings,
};

pub const STABLE_MANIFEST_URL: &str =
    "https://github.com/ak1m1tsu/warframe-market-helper/releases/latest/download/latest.json";
pub const DEV_MANIFEST_URL: &str =
    "https://github.com/ak1m1tsu/warframe-market-helper/releases/download/dev-channel/latest.json";
pub const UPDATE_PROGRESS_EVENT: &str = "wfm:update-progress";

const PROGRESS_EMIT_MIN_BYTES: u64 = 64 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UpdateCandidate<T> {
    pub version: semver::Version,
    pub channel: UpdateChannel,
    pub pub_date_unix: Option<i64>,
    pub payload: T,
}

#[derive(Clone, PartialEq, Eq)]
pub enum UpdaterProxyConfig {
    System,
    Direct,
    Custom { url: reqwest::Url, redacted: String },
}

impl fmt::Debug for UpdaterProxyConfig {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::System => write!(f, "System"),
            Self::Direct => write!(f, "Direct"),
            Self::Custom { redacted, .. } => {
                f.debug_struct("Custom").field("proxy", redacted).finish()
            }
        }
    }
}

pub fn detect_channel(version: &semver::Version) -> UpdateChannel {
    if version.pre.is_empty() {
        UpdateChannel::Stable
    } else {
        UpdateChannel::Dev
    }
}

pub fn format_display_tag(version_str: &str) -> (String, UpdateChannel) {
    let trimmed = version_str.trim();
    let stripped = trimmed
        .strip_prefix('v')
        .or_else(|| trimmed.strip_prefix('V'))
        .unwrap_or(trimmed);

    if let Ok(v) = semver::Version::parse(stripped) {
        let base = format!("{}.{}.{}", v.major, v.minor, v.patch);
        if v.pre.is_empty() {
            return (format!("v{base}"), UpdateChannel::Stable);
        }

        let pre = v.pre.as_str();
        let parts: Vec<&str> = pre.split('.').collect();
        if parts.len() == 3
            && parts[0] == "dev"
            && !parts[1].is_empty()
            && parts[1].chars().all(|c| c.is_ascii_digit())
            && parts[2].starts_with('g')
            && parts[2].len() > 1
        {
            let sha = &parts[2][1..];
            return (format!("v{base}-{sha}"), UpdateChannel::Dev);
        }

        return (format!("v{base}-{pre}"), UpdateChannel::Dev);
    }

    let channel = if stripped.contains('-') {
        UpdateChannel::Dev
    } else {
        UpdateChannel::Stable
    };
    (format!("v{stripped}"), channel)
}

fn base_tuple(v: &semver::Version) -> (u64, u64, u64) {
    (v.major, v.minor, v.patch)
}

pub fn select_best_update<T>(
    current: &semver::Version,
    include_dev_builds: bool,
    stable: Option<UpdateCandidate<T>>,
    dev: Option<UpdateCandidate<T>>,
) -> Option<UpdateCandidate<T>> {
    if !include_dev_builds {
        return stable.filter(|s| s.version > *current);
    }

    let dev_present = dev.is_some();
    let current_base = base_tuple(current);
    let winner = [stable, dev]
        .into_iter()
        .flatten()
        .filter(|c| base_tuple(&c.version) >= current_base)
        .max_by(|a, b| {
            base_tuple(&a.version)
                .cmp(&base_tuple(&b.version))
                .then_with(|| match (a.pub_date_unix, b.pub_date_unix) {
                    (Some(da), Some(db)) if da != db => da.cmp(&db),
                    _ => a.version.cmp(&b.version),
                })
        })?;

    if winner.version == *current {
        return None;
    }

    if base_tuple(&winner.version) > current_base {
        return Some(winner);
    }

    if current.pre.is_empty() && !winner.version.pre.is_empty() {
        return Some(winner);
    }

    if !current.pre.is_empty() {
        if !winner.version.pre.is_empty() {
            return if winner.version > *current {
                Some(winner)
            } else {
                None
            };
        }
        return if dev_present { Some(winner) } else { None };
    }

    None
}

pub fn resolve_updater_proxy(proxy: &ProxySettings) -> Result<UpdaterProxyConfig, AppError> {
    match proxy.mode {
        ProxyMode::System => Ok(UpdaterProxyConfig::System),
        ProxyMode::Direct => Ok(UpdaterProxyConfig::Direct),
        ProxyMode::Custom => {
            let (norm, redacted) = crate::wfm::ws::validate_and_normalize_proxy_url(&proxy.url)
                .map_err(AppError::Validation)?;
            let url = reqwest::Url::parse(&norm)
                .map_err(|e| AppError::Validation(format!("Invalid proxy URL: {e}")))?;
            Ok(UpdaterProxyConfig::Custom { url, redacted })
        }
    }
}

fn configured_pubkey_is_present() -> bool {
    static PRESENT: OnceLock<bool> = OnceLock::new();
    *PRESENT.get_or_init(|| {
        let raw = include_str!("../tauri.conf.json");
        serde_json::from_str::<serde_json::Value>(raw)
            .ok()
            .and_then(|val| {
                val.get("plugins")?
                    .get("updater")?
                    .get("pubkey")?
                    .as_str()
                    .map(|s| !s.trim().is_empty())
            })
            .unwrap_or(false)
    })
}

fn runtime_pubkey_is_present(app: &AppHandle) -> bool {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|u| u.get("pubkey"))
        .and_then(|p| p.as_str())
        .map(|s| !s.trim().is_empty())
        .unwrap_or_else(configured_pubkey_is_present)
}

fn is_not_found_updater_error(err: &tauri_plugin_updater::Error) -> bool {
    if matches!(
        err,
        tauri_plugin_updater::Error::ReleaseNotFound | tauri_plugin_updater::Error::EmptyEndpoints
    ) {
        return true;
    }
    let msg = err.to_string().to_ascii_lowercase();
    msg.contains("404") || msg.contains("not found")
}

#[derive(Clone)]
struct PendingUpdate {
    info: UpdateAvailableInfo,
    update: tauri_plugin_updater::Update,
}

pub struct UpdaterManager {
    settings: RwLock<UpdateSettings>,
    pending: Mutex<Option<PendingUpdate>>,
    op_lock: Mutex<()>,
}

impl UpdaterManager {
    pub fn new(initial_settings: UpdateSettings) -> Self {
        Self {
            settings: RwLock::new(initial_settings),
            pending: Mutex::new(None),
            op_lock: Mutex::new(()),
        }
    }

    pub async fn get_settings(&self) -> UpdateSettings {
        self.settings.read().await.clone()
    }

    pub async fn set_settings(&self, next: UpdateSettings) -> UpdateSettings {
        *self.settings.write().await = next.clone();
        if !next.include_dev_builds {
            let mut pending = self.pending.lock().await;
            if pending
                .as_ref()
                .map(|p| p.info.channel == UpdateChannel::Dev)
                .unwrap_or(false)
            {
                *pending = None;
            }
        }
        next
    }

    pub async fn check_for_update(
        &self,
        app: &AppHandle,
        proxy: &ProxySettings,
        logger: &AppLogger,
    ) -> Result<UpdateCheckResult, AppError> {
        let _guard = self.op_lock.try_lock().map_err(|_| {
            AppError::Validation("An update operation is already in progress".to_string())
        })?;

        if !runtime_pubkey_is_present(app) {
            logger.warn(
                "updater",
                "Update check skipped: updater public key is not configured",
            );
            return Err(AppError::Validation(
                "Updater public key is not configured in this build.".to_string(),
            ));
        }

        let proxy_cfg = resolve_updater_proxy(proxy)?;
        let settings = self.settings.read().await.clone();

        let current_version_str = app.package_info().version.to_string();
        let current_semver = semver::Version::parse(&current_version_str).map_err(|e| {
            AppError::Internal(format!(
                "Invalid current application version '{current_version_str}': {e}"
            ))
        })?;
        let (current_display_tag, current_channel) = format_display_tag(&current_version_str);

        logger.debug(
            "updater",
            format!(
                "Checking for updates (current={current_display_tag}, include_dev={}, proxy={proxy_cfg:?})",
                settings.include_dev_builds
            ),
        );

        let stable_cand = fetch_endpoint_candidate(
            app,
            STABLE_MANIFEST_URL,
            UpdateChannel::Stable,
            &proxy_cfg,
            logger,
        )
        .await?;

        let dev_cand = if settings.include_dev_builds {
            fetch_endpoint_candidate(
                app,
                DEV_MANIFEST_URL,
                UpdateChannel::Dev,
                &proxy_cfg,
                logger,
            )
            .await?
        } else {
            None
        };

        let checked_at_ms = Utc::now().timestamp_millis();

        if let Some(winner) = select_best_update(
            &current_semver,
            settings.include_dev_builds,
            stable_cand,
            dev_cand,
        ) {
            let (upd, pub_date) = winner.payload;
            let version_str = winner.version.to_string();
            let (display_tag, _) = format_display_tag(&version_str);
            let notes = upd
                .body
                .clone()
                .or_else(|| {
                    upd.raw_json
                        .get("notes")
                        .and_then(|v| v.as_str())
                        .map(str::to_string)
                })
                .filter(|s| !s.trim().is_empty());

            let info = UpdateAvailableInfo {
                version: version_str,
                display_tag: display_tag.clone(),
                channel: winner.channel,
                pub_date,
                notes,
            };

            *self.pending.lock().await = Some(PendingUpdate {
                info: info.clone(),
                update: upd,
            });

            logger.info(
                "updater",
                format!(
                    "Update available: {} ({:?} channel)",
                    display_tag, winner.channel
                ),
            );

            Ok(UpdateCheckResult {
                status: UpdateCheckStatus::Available,
                current_version: current_version_str,
                current_display_tag,
                current_channel,
                checked_at_ms,
                update: Some(info),
            })
        } else {
            *self.pending.lock().await = None;
            logger.debug(
                "updater",
                format!("Application is up to date ({current_display_tag})"),
            );
            Ok(UpdateCheckResult {
                status: UpdateCheckStatus::UpToDate,
                current_version: current_version_str,
                current_display_tag,
                current_channel,
                checked_at_ms,
                update: None,
            })
        }
    }

    pub async fn install_update(&self, app: &AppHandle, state: &AppState) -> Result<(), AppError> {
        let _guard = self.op_lock.try_lock().map_err(|_| {
            AppError::Validation("An update operation is already in progress".to_string())
        })?;

        let pending = self.pending.lock().await.clone().ok_or_else(|| {
            AppError::Validation(
                "No pending update to install. Please check for updates first.".to_string(),
            )
        })?;

        let _ = app.emit(
            UPDATE_PROGRESS_EVENT,
            UpdateProgressEvent {
                stage: UpdateProgressStage::Started,
                downloaded_bytes: 0,
                total_bytes: None,
                percent: Some(0),
            },
        );

        let mut downloaded_bytes: u64 = 0;
        let mut final_total_bytes: Option<u64> = None;
        let mut last_emitted_bytes: u64 = 0;
        let mut last_emitted_percent: Option<u8> = None;

        let emit_app = app.clone();
        let bytes = match pending
            .update
            .download(
                |chunk_len, content_len| {
                    downloaded_bytes = downloaded_bytes.saturating_add(chunk_len as u64);
                    final_total_bytes = content_len;
                    let percent = content_len
                        .filter(|&t| t > 0)
                        .map(|t| (downloaded_bytes.saturating_mul(100) / t).min(100) as u8);

                    let percent_changed = percent != last_emitted_percent;
                    let bytes_elapsed =
                        downloaded_bytes.saturating_sub(last_emitted_bytes) >= PROGRESS_EMIT_MIN_BYTES;
                    let reached_end = content_len
                        .map(|t| downloaded_bytes >= t)
                        .unwrap_or(false);

                    if percent_changed || bytes_elapsed || reached_end {
                        last_emitted_bytes = downloaded_bytes;
                        last_emitted_percent = percent;
                        let _ = emit_app.emit(
                            UPDATE_PROGRESS_EVENT,
                            UpdateProgressEvent {
                                stage: UpdateProgressStage::Downloading,
                                downloaded_bytes,
                                total_bytes: content_len,
                                percent,
                            },
                        );
                    }
                },
                || {},
            )
            .await
        {
            Ok(data) => data,
            Err(e) => {
                state
                    .logger
                    .error("updater", format!("Failed downloading update: {e}"));
                return Err(AppError::Network(format!("Failed downloading update: {e}")));
            }
        };

        let _ = app.emit(
            UPDATE_PROGRESS_EVENT,
            UpdateProgressEvent {
                stage: UpdateProgressStage::Downloading,
                downloaded_bytes,
                total_bytes: final_total_bytes,
                percent: Some(100),
            },
        );

        let _ = app.emit(
            UPDATE_PROGRESS_EVENT,
            UpdateProgressEvent {
                stage: UpdateProgressStage::Installing,
                downloaded_bytes,
                total_bytes: final_total_bytes,
                percent: Some(100),
            },
        );

        state.logger.info(
            "updater",
            format!(
                "Installing update {} and shutting down background connections",
                pending.info.display_tag
            ),
        );

        state.is_exiting.store(true, Ordering::SeqCst);
        state.discord.on_ws_intentional_disconnect().await;
        state.ws.shutdown().await;

        if let Err(e) = pending.update.install(bytes) {
            state.is_exiting.store(false, Ordering::SeqCst);
            state
                .logger
                .error("updater", format!("Update installation failed: {e}"));
            return Err(AppError::Internal(format!("Failed installing update: {e}")));
        }

        let _ = app.emit(
            UPDATE_PROGRESS_EVENT,
            UpdateProgressEvent {
                stage: UpdateProgressStage::Finished,
                downloaded_bytes,
                total_bytes: final_total_bytes,
                percent: Some(100),
            },
        );

        app.restart();
    }
}

async fn fetch_endpoint_candidate(
    app: &AppHandle,
    endpoint_url: &str,
    expected_channel: UpdateChannel,
    proxy_cfg: &UpdaterProxyConfig,
    logger: &AppLogger,
) -> Result<Option<UpdateCandidate<(tauri_plugin_updater::Update, Option<String>)>>, AppError> {
    let parsed_endpoint = reqwest::Url::parse(endpoint_url)
        .map_err(|e| AppError::Internal(format!("Invalid updater endpoint URL: {e}")))?;

    let mut builder = app
        .updater_builder()
        .endpoints(vec![parsed_endpoint])
        .map_err(|e| AppError::Internal(e.to_string()))?
        .version_comparator(|_current, _remote| true);

    match proxy_cfg {
        UpdaterProxyConfig::System => {}
        UpdaterProxyConfig::Direct => {
            builder = builder.no_proxy();
        }
        UpdaterProxyConfig::Custom { url, .. } => {
            builder = builder.proxy(url.clone());
        }
    }

    let updater = builder
        .build()
        .map_err(|e| AppError::Internal(format!("Updater init failed: {e}")))?;

    match updater.check().await {
        Ok(Some(upd)) => {
            let clean_ver = upd
                .version
                .trim()
                .strip_prefix('v')
                .or_else(|| upd.version.trim().strip_prefix('V'))
                .unwrap_or(upd.version.trim());
            let version = semver::Version::parse(clean_ver).map_err(|e| {
                AppError::Network(format!(
                    "Invalid remote version '{}' in {:?} manifest: {e}",
                    upd.version, expected_channel
                ))
            })?;
            let pub_date_unix = upd.date.map(|d| d.unix_timestamp()).or_else(|| {
                upd.raw_json
                    .get("pub_date")
                    .and_then(|v| v.as_str())
                    .and_then(|s| DateTime::parse_from_rfc3339(s).ok())
                    .map(|dt| dt.timestamp())
            });
            let pub_date_str = upd
                .raw_json
                .get("pub_date")
                .and_then(|v| v.as_str())
                .map(str::to_string)
                .or_else(|| {
                    upd.date
                        .and_then(|d| DateTime::from_timestamp(d.unix_timestamp(), 0))
                        .map(|dt| dt.to_rfc3339())
                });
            let channel = detect_channel(&version);
            Ok(Some(UpdateCandidate {
                version,
                channel,
                pub_date_unix,
                payload: (upd, pub_date_str),
            }))
        }
        Ok(None) => Ok(None),
        Err(err) => {
            if is_not_found_updater_error(&err) {
                logger.debug(
                    "updater",
                    format!("No manifest published at {expected_channel:?} channel yet (404)"),
                );
                Ok(None)
            } else {
                Err(AppError::Network(format!("Update check failed: {err}")))
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::error::AppError;
    use crate::wfm::models::{ProxyMode, ProxySettings, UpdateChannel};

    fn make_candidate(
        version: &'static str,
        channel: UpdateChannel,
        pub_date_unix: Option<i64>,
    ) -> UpdateCandidate<&'static str> {
        UpdateCandidate {
            version: semver::Version::parse(version).unwrap(),
            channel,
            pub_date_unix,
            payload: version,
        }
    }

    #[test]
    fn format_display_tag_and_detect_channel() {
        assert_eq!(
            detect_channel(&semver::Version::parse("0.1.0").unwrap()),
            UpdateChannel::Stable
        );
        assert_eq!(
            detect_channel(&semver::Version::parse("0.1.0-dev.42.ga1b2c3d").unwrap()),
            UpdateChannel::Dev
        );
        assert_eq!(
            detect_channel(&semver::Version::parse("0.1.0-dev.7.g0123456").unwrap()),
            UpdateChannel::Dev
        );

        assert_eq!(
            format_display_tag("0.1.0"),
            ("v0.1.0".to_string(), UpdateChannel::Stable)
        );
        assert_eq!(
            format_display_tag("v1.2.3"),
            ("v1.2.3".to_string(), UpdateChannel::Stable)
        );
        assert_eq!(
            format_display_tag("0.1.0-dev.42.ga1b2c3d"),
            ("v0.1.0-a1b2c3d".to_string(), UpdateChannel::Dev)
        );
        assert_eq!(
            format_display_tag("0.1.0-dev.7.g0123456"),
            ("v0.1.0-0123456".to_string(), UpdateChannel::Dev)
        );
        assert_eq!(
            format_display_tag("0.2.0-rc.1"),
            ("v0.2.0-rc.1".to_string(), UpdateChannel::Dev)
        );
        assert_eq!(
            format_display_tag("custom-build"),
            ("vcustom-build".to_string(), UpdateChannel::Dev)
        );
    }

    #[test]
    fn select_best_update_matrix() {
        // 1. Stable up to date (dev excluded)
        let s1 = select_best_update(
            &semver::Version::parse("0.1.0").unwrap(),
            false,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(1000))),
            None,
        );
        assert!(s1.is_none());

        // 2. Newer stable available (dev excluded)
        let s2 = select_best_update(
            &semver::Version::parse("0.1.0").unwrap(),
            false,
            Some(make_candidate("0.2.0", UpdateChannel::Stable, Some(2000))),
            None,
        )
        .expect("scenario 2 should offer stable 0.2.0");
        assert_eq!(s2.version, semver::Version::parse("0.2.0").unwrap());
        assert_eq!(s2.channel, UpdateChannel::Stable);

        // 3. Running 0.1.0-dev, opted out of dev builds -> 0.1.0 stable is higher SemVer
        let s3 = select_best_update(
            &semver::Version::parse("0.1.0-dev.42.ga1b2c3d").unwrap(),
            false,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(1000))),
            None,
        )
        .expect("scenario 3 should transition from 0.1.0-dev to 0.1.0 stable");
        assert_eq!(s3.version, semver::Version::parse("0.1.0").unwrap());
        assert_eq!(s3.channel, UpdateChannel::Stable);

        // 4. Running 0.2.0-dev, opted out of dev builds, only 0.1.0 stable exists -> no downgrade
        let s4 = select_best_update(
            &semver::Version::parse("0.2.0-dev.5.gb2c3d4e").unwrap(),
            false,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(1000))),
            None,
        );
        assert!(s4.is_none());

        // 5. Running 0.1.0 stable, opted into dev builds, newer post-tag dev build published after stable
        let s5 = select_best_update(
            &semver::Version::parse("0.1.0").unwrap(),
            true,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(1000))),
            Some(make_candidate(
                "0.1.0-dev.42.ga1b2c3d",
                UpdateChannel::Dev,
                Some(2000),
            )),
        )
        .expect("scenario 5 should offer newer post-tag dev build");
        assert_eq!(
            s5.version,
            semver::Version::parse("0.1.0-dev.42.ga1b2c3d").unwrap()
        );
        assert_eq!(s5.channel, UpdateChannel::Dev);

        // 6. Running 0.1.0 stable, opted into dev builds, dev build is older than stable pub_date
        let s6 = select_best_update(
            &semver::Version::parse("0.1.0").unwrap(),
            true,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(2000))),
            Some(make_candidate(
                "0.1.0-dev.30.ga1b2c3d",
                UpdateChannel::Dev,
                Some(1000),
            )),
        );
        assert!(s6.is_none());

        // 7. Running latest dev build already -> up to date (does not bounce back to older 0.1.0 stable)
        let s7 = select_best_update(
            &semver::Version::parse("0.1.0-dev.42.ga1b2c3d").unwrap(),
            true,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(1000))),
            Some(make_candidate(
                "0.1.0-dev.42.ga1b2c3d",
                UpdateChannel::Dev,
                Some(2000),
            )),
        );
        assert!(s7.is_none());

        // 8. Running 0.1.0-dev, opted into dev builds, 0.2.0 stable has higher base version than 0.1.0-dev.99
        let s8 = select_best_update(
            &semver::Version::parse("0.1.0-dev.42.ga1b2c3d").unwrap(),
            true,
            Some(make_candidate("0.2.0", UpdateChannel::Stable, Some(1500))),
            Some(make_candidate(
                "0.1.0-dev.99.gfffffff",
                UpdateChannel::Dev,
                Some(3000),
            )),
        )
        .expect("scenario 8 should prefer higher base version 0.2.0 stable");
        assert_eq!(s8.version, semver::Version::parse("0.2.0").unwrap());
        assert_eq!(s8.channel, UpdateChannel::Stable);

        // 9. Opted into dev builds, dev endpoint returned None, stable equals current -> None
        let s9 = select_best_update(
            &semver::Version::parse("0.1.0").unwrap(),
            true,
            Some(make_candidate("0.1.0", UpdateChannel::Stable, Some(1000))),
            None,
        );
        assert!(s9.is_none());
    }

    #[test]
    fn resolve_updater_proxy_modes_and_redaction() {
        let system_cfg = resolve_updater_proxy(&ProxySettings {
            mode: ProxyMode::System,
            url: String::new(),
        })
        .unwrap();
        assert!(matches!(system_cfg, UpdaterProxyConfig::System));

        let direct_cfg = resolve_updater_proxy(&ProxySettings {
            mode: ProxyMode::Direct,
            url: String::new(),
        })
        .unwrap();
        assert!(matches!(direct_cfg, UpdaterProxyConfig::Direct));

        let custom_cfg = resolve_updater_proxy(&ProxySettings {
            mode: ProxyMode::Custom,
            url: "127.0.0.1:7890".to_string(),
        })
        .unwrap();
        match custom_cfg {
            UpdaterProxyConfig::Custom { url, redacted } => {
                assert_eq!(url.scheme(), "http");
                assert_eq!(url.host_str(), Some("127.0.0.1"));
                assert_eq!(url.port(), Some(7890));
                assert_eq!(redacted, "127.0.0.1:7890");
            }
            other => panic!("expected Custom proxy config, got {other:?}"),
        }

        let auth_cfg = resolve_updater_proxy(&ProxySettings {
            mode: ProxyMode::Custom,
            url: "http://secretuser:secretpass@proxy.local:8080".to_string(),
        })
        .unwrap();
        let debug_str = format!("{auth_cfg:?}");
        assert!(!debug_str.contains("secretuser"));
        assert!(!debug_str.contains("secretpass"));
        assert!(debug_str.contains("proxy.local:8080"));
        match auth_cfg {
            UpdaterProxyConfig::Custom { url, redacted } => {
                assert_eq!(url.username(), "secretuser");
                assert_eq!(url.password(), Some("secretpass"));
                assert_eq!(redacted, "proxy.local:8080");
            }
            other => panic!("expected Custom proxy config, got {other:?}"),
        }

        let empty_err = resolve_updater_proxy(&ProxySettings {
            mode: ProxyMode::Custom,
            url: String::new(),
        });
        assert!(matches!(empty_err, Err(AppError::Validation(_))));

        let socks_err = resolve_updater_proxy(&ProxySettings {
            mode: ProxyMode::Custom,
            url: "socks5://127.0.0.1:1080".to_string(),
        });
        assert!(matches!(socks_err, Err(AppError::Validation(_))));
    }
}
