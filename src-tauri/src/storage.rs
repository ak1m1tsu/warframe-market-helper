use std::fs;
use std::path::{Path, PathBuf};

use uuid::Uuid;

use crate::error::AppError;
use crate::riven::models::{RivenCatalogCache, RivenSniperConfig, RivenWeaponDetailsCache};
use crate::wfm::models::{DiscordSettings, ImageCacheStats, ItemsCache, ProxySettings, UpdateSettings};

const KEYRING_SERVICE: &str = "warframe-market-helper";
const KEYRING_USERNAME: &str = "wfm-jwt";
const KEYRING_DISCORD_WEBHOOK: &str = "discord-webhook-url";

const DEVICE_ID_FILE: &str = "device_id.txt";
const ITEMS_CACHE_FILE: &str = "items_cache.json";
const FAVORITES_FILE: &str = "favorites.json";
const UI_SETTINGS_FILE: &str = "ui_settings.json";
const PROXY_SETTINGS_FILE: &str = "proxy_settings.json";
const DISCORD_SETTINGS_FILE: &str = "discord_settings.json";
const UPDATE_SETTINGS_FILE: &str = "update_settings.json";
const RIVEN_CATALOG_CACHE_FILE: &str = "riven_catalog_cache.json";
const RIVEN_VARIANTS_CACHE_FILE: &str = "riven_variants_cache.json";
const RIVEN_SNIPERS_FILE: &str = "riven_snipers.json";
const IMAGE_CACHE_DIR: &str = "image_cache";

pub const ITEMS_CACHE_TTL_SECS: i64 = 86_400;

fn token_entry() -> Result<keyring::Entry, AppError> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USERNAME)
        .map_err(|e| AppError::Storage(format!("Failed to access credential store: {e}")))
}

pub fn save_token(token: &str) -> Result<(), AppError> {
    let entry = token_entry()?;
    entry
        .set_password(token)
        .map_err(|e| AppError::Storage(format!("Failed to save token: {e}")))
}

pub fn load_token() -> Result<Option<String>, AppError> {
    let entry = token_entry()?;
    match entry.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(AppError::Storage(format!("Failed to load token: {e}"))),
    }
}

pub fn clear_token() -> Result<(), AppError> {
    let entry = token_entry()?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(AppError::Storage(format!("Failed to clear token: {e}"))),
    }
}

fn discord_webhook_entry() -> Result<keyring::Entry, AppError> {
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_DISCORD_WEBHOOK)
        .map_err(|e| AppError::Storage(format!("Failed to access credential store: {e}")))
}

pub fn save_discord_webhook_url(url: &str) -> Result<(), AppError> {
    let entry = discord_webhook_entry()?;
    entry
        .set_password(url)
        .map_err(|e| AppError::Storage(format!("Failed to save Discord webhook URL: {e}")))
}

pub fn load_discord_webhook_url() -> Result<Option<String>, AppError> {
    let entry = discord_webhook_entry()?;
    match entry.get_password() {
        Ok(url) => Ok(Some(url)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(AppError::Storage(format!(
            "Failed to load Discord webhook URL: {e}"
        ))),
    }
}

pub fn clear_discord_webhook_url() -> Result<(), AppError> {
    let entry = discord_webhook_entry()?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(AppError::Storage(format!(
            "Failed to clear Discord webhook URL: {e}"
        ))),
    }
}

pub fn is_cache_fresh(cache: &ItemsCache, now_unix: i64) -> bool {
    if cache.schema_version != crate::wfm::models::ITEMS_CACHE_SCHEMA_VERSION {
        return false;
    }
    let age = now_unix.saturating_sub(cache.fetched_at_unix);
    age >= 0 && age < ITEMS_CACHE_TTL_SECS
}

fn ensure_dir(data_dir: &Path) -> Result<(), AppError> {
    fs::create_dir_all(data_dir)
        .map_err(|e| AppError::Storage(format!("Failed to create data directory: {e}")))
}

pub fn load_or_create_device_id(data_dir: &Path) -> Result<String, AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(DEVICE_ID_FILE);
    if path.exists() {
        let existing = fs::read_to_string(&path)
            .map_err(|e| AppError::Storage(format!("Failed to read device ID: {e}")))?;
        let trimmed = existing.trim();
        if !trimmed.is_empty() {
            return Ok(trimmed.to_string());
        }
    }

    let id = Uuid::new_v4().to_string();
    fs::write(&path, &id)
        .map_err(|e| AppError::Storage(format!("Failed to write device ID: {e}")))?;
    Ok(id)
}

pub fn load_items_cache(data_dir: &Path) -> Result<Option<ItemsCache>, AppError> {
    let path = data_dir.join(ITEMS_CACHE_FILE);
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read items cache: {e}")))?;
    let cache: ItemsCache = serde_json::from_str(&content)?;
    Ok(Some(cache))
}

pub fn save_items_cache(data_dir: &Path, cache: &ItemsCache) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(ITEMS_CACHE_FILE);
    let content = serde_json::to_string(cache)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write items cache: {e}")))
}

pub fn load_favorites(data_dir: &Path) -> Result<Vec<String>, AppError> {
    let path = data_dir.join(FAVORITES_FILE);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read favorites: {e}")))?;
    let favorites: Vec<String> = serde_json::from_str(&content)?;
    Ok(favorites)
}

pub fn save_favorites(data_dir: &Path, favorites: &[String]) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(FAVORITES_FILE);
    let content = serde_json::to_string_pretty(favorites)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write favorites: {e}")))
}

pub fn load_ui_settings(data_dir: &Path) -> Result<Option<String>, AppError> {
    let path = data_dir.join(UI_SETTINGS_FILE);
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read UI settings: {e}")))?;
    Ok(Some(content))
}

pub fn save_ui_settings(data_dir: &Path, json: &str) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(UI_SETTINGS_FILE);
    fs::write(&path, json)
        .map_err(|e| AppError::Storage(format!("Failed to write UI settings: {e}")))
}

pub fn load_proxy_settings(data_dir: &Path) -> Result<ProxySettings, AppError> {
    let path = data_dir.join(PROXY_SETTINGS_FILE);
    if !path.exists() {
        return Ok(ProxySettings::default());
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read proxy settings: {e}")))?;
    let settings: ProxySettings = serde_json::from_str(&content)?;
    Ok(settings)
}

pub fn save_proxy_settings(data_dir: &Path, settings: &ProxySettings) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(PROXY_SETTINGS_FILE);
    let content = serde_json::to_string_pretty(settings)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write proxy settings: {e}")))
}

pub fn load_discord_settings(data_dir: &Path) -> Result<DiscordSettings, AppError> {
    let path = data_dir.join(DISCORD_SETTINGS_FILE);
    if !path.exists() {
        return Ok(DiscordSettings::default());
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read Discord settings: {e}")))?;
    let settings: DiscordSettings = serde_json::from_str(&content)?;
    Ok(settings)
}

pub fn save_discord_settings(data_dir: &Path, settings: &DiscordSettings) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(DISCORD_SETTINGS_FILE);
    let content = serde_json::to_string_pretty(settings)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write Discord settings: {e}")))
}

pub fn load_update_settings(data_dir: &Path) -> Result<UpdateSettings, AppError> {
    let path = data_dir.join(UPDATE_SETTINGS_FILE);
    if !path.exists() {
        return Ok(UpdateSettings::default());
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read update settings: {e}")))?;
    let settings: UpdateSettings = serde_json::from_str(&content)?;
    Ok(settings)
}

pub fn save_update_settings(data_dir: &Path, settings: &UpdateSettings) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(UPDATE_SETTINGS_FILE);
    let content = serde_json::to_string_pretty(settings)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write update settings: {e}")))
}

pub fn is_riven_catalog_fresh(cache: &RivenCatalogCache, now_unix: i64) -> bool {
    let age = now_unix.saturating_sub(cache.fetched_at_unix);
    age >= 0 && age < ITEMS_CACHE_TTL_SECS
}

pub fn load_riven_catalog_cache(data_dir: &Path) -> Result<Option<RivenCatalogCache>, AppError> {
    let path = data_dir.join(RIVEN_CATALOG_CACHE_FILE);
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read riven catalog cache: {e}")))?;
    let cache: RivenCatalogCache = serde_json::from_str(&content)?;
    Ok(Some(cache))
}

pub fn save_riven_catalog_cache(
    data_dir: &Path,
    cache: &RivenCatalogCache,
) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(RIVEN_CATALOG_CACHE_FILE);
    let content = serde_json::to_string(cache)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write riven catalog cache: {e}")))
}

pub fn is_riven_variants_fresh(cache: &RivenWeaponDetailsCache, now_unix: i64) -> bool {
    let age = now_unix.saturating_sub(cache.fetched_at_unix);
    (0..ITEMS_CACHE_TTL_SECS).contains(&age)
}

pub fn load_riven_variants_cache(
    data_dir: &Path,
) -> Result<Option<RivenWeaponDetailsCache>, AppError> {
    let path = data_dir.join(RIVEN_VARIANTS_CACHE_FILE);
    if !path.exists() {
        return Ok(None);
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read riven variants cache: {e}")))?;
    let cache: RivenWeaponDetailsCache = serde_json::from_str(&content)?;
    Ok(Some(cache))
}

pub fn save_riven_variants_cache(
    data_dir: &Path,
    cache: &RivenWeaponDetailsCache,
) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(RIVEN_VARIANTS_CACHE_FILE);
    let content = serde_json::to_string(cache)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write riven variants cache: {e}")))
}

pub fn load_riven_snipers(data_dir: &Path) -> Result<Vec<RivenSniperConfig>, AppError> {
    let path = data_dir.join(RIVEN_SNIPERS_FILE);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let content = fs::read_to_string(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read riven snipers: {e}")))?;
    let configs: Vec<RivenSniperConfig> = serde_json::from_str(&content)?;
    Ok(configs)
}

pub fn save_riven_snipers(
    data_dir: &Path,
    configs: &[RivenSniperConfig],
) -> Result<(), AppError> {
    ensure_dir(data_dir)?;
    let path = data_dir.join(RIVEN_SNIPERS_FILE);
    let content = serde_json::to_string_pretty(configs)?;
    fs::write(&path, content)
        .map_err(|e| AppError::Storage(format!("Failed to write riven snipers: {e}")))
}

fn fnv1a_64(bytes: &[u8], seed: u64) -> u64 {
    let mut hash = seed;
    for &b in bytes {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn safe_image_extension(asset_path: &str) -> &'static str {
    let without_query = asset_path.split('?').next().unwrap_or(asset_path);
    let ext = Path::new(without_query)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase());
    match ext.as_deref() {
        Some("webp") => "webp",
        Some("png") => "png",
        Some("jpg") => "jpg",
        Some("jpeg") => "jpeg",
        Some("gif") => "gif",
        _ => "bin",
    }
}

pub fn image_cache_dir(data_dir: &Path) -> PathBuf {
    data_dir.join(IMAGE_CACHE_DIR)
}

pub fn image_cache_path(data_dir: &Path, asset_path: &str) -> PathBuf {
    let bytes = asset_path.as_bytes();
    let h1 = fnv1a_64(bytes, 0xcbf29ce484222325);
    let h2 = fnv1a_64(bytes, 0x84222325cbf29ce4);
    let ext = safe_image_extension(asset_path);
    image_cache_dir(data_dir).join(format!("{h1:016x}{h2:016x}.{ext}"))
}

pub fn read_cached_image(data_dir: &Path, asset_path: &str) -> Result<Option<Vec<u8>>, AppError> {
    let path = image_cache_path(data_dir, asset_path);
    if !path.exists() {
        return Ok(None);
    }
    let bytes = fs::read(&path)
        .map_err(|e| AppError::Storage(format!("Failed to read cached image: {e}")))?;
    if bytes.is_empty() {
        return Ok(None);
    }
    Ok(Some(bytes))
}

pub fn write_cached_image(data_dir: &Path, asset_path: &str, bytes: &[u8]) -> Result<(), AppError> {
    let dir = image_cache_dir(data_dir);
    ensure_dir(&dir)?;
    let target = image_cache_path(data_dir, asset_path);
    let tmp = dir.join(format!(".tmp_{}_{}", Uuid::new_v4(), safe_image_extension(asset_path)));
    fs::write(&tmp, bytes)
        .map_err(|e| AppError::Storage(format!("Failed to write temp image: {e}")))?;
    if let Err(e) = fs::rename(&tmp, &target) {
        let _ = fs::remove_file(&tmp);
        return Err(AppError::Storage(format!("Failed to finalize cached image: {e}")));
    }
    Ok(())
}

pub fn get_image_cache_stats(data_dir: &Path) -> Result<ImageCacheStats, AppError> {
    let dir = image_cache_dir(data_dir);
    if !dir.exists() {
        return Ok(ImageCacheStats {
            file_count: 0,
            total_bytes: 0,
        });
    }
    let mut file_count = 0u64;
    let mut total_bytes = 0u64;
    for entry in fs::read_dir(&dir)
        .map_err(|e| AppError::Storage(format!("Failed to read image cache directory: {e}")))?
    {
        let entry = entry
            .map_err(|e| AppError::Storage(format!("Failed to read image cache entry: {e}")))?;
        let meta = entry
            .metadata()
            .map_err(|e| AppError::Storage(format!("Failed to stat cached image: {e}")))?;
        if meta.is_file() {
            file_count += 1;
            total_bytes += meta.len();
        }
    }
    Ok(ImageCacheStats {
        file_count,
        total_bytes,
    })
}

pub fn clear_image_cache(data_dir: &Path) -> Result<ImageCacheStats, AppError> {
    let dir = image_cache_dir(data_dir);
    if dir.exists() {
        for entry in fs::read_dir(&dir)
            .map_err(|e| AppError::Storage(format!("Failed to read image cache directory: {e}")))?
        {
            let entry = entry
                .map_err(|e| AppError::Storage(format!("Failed to read image cache entry: {e}")))?;
            let path = entry.path();
            if path.is_file() {
                fs::remove_file(&path)
                    .map_err(|e| AppError::Storage(format!("Failed to remove cached image: {e}")))?;
            }
        }
    }
    Ok(ImageCacheStats {
        file_count: 0,
        total_bytes: 0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::wfm::models::{ItemI18n, ItemI18nEntry, ItemShort};
    use std::path::PathBuf;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(name: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("wmh_test_{name}_{}", Uuid::new_v4()));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }

        fn path(&self) -> &Path {
            &self.0
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn device_id_is_created_once_and_persisted() {
        let dir = TempDir::new("device_id");
        let first = load_or_create_device_id(dir.path()).unwrap();
        let second = load_or_create_device_id(dir.path()).unwrap();
        assert!(!first.is_empty());
        assert_eq!(first, second);
        assert!(Uuid::parse_str(&first).is_ok());
    }

    #[test]
    fn items_cache_round_trip_and_ttl() {
        let dir = TempDir::new("items_cache");
        assert!(load_items_cache(dir.path()).unwrap().is_none());

        let cache = ItemsCache {
            schema_version: crate::wfm::models::ITEMS_CACHE_SCHEMA_VERSION,
            fetched_at_unix: 1_700_000_000,
            items: vec![ItemShort {
                id: "item-1".to_string(),
                slug: "ash_prime_set".to_string(),
                tags: vec!["warframe".to_string()],
                max_rank: None,
                max_charges: Some(3),
                subtypes: None,
                max_amber_stars: None,
                max_cyan_stars: None,
                bulk_tradable: None,
                vaulted: Some(true),
                i18n: ItemI18n {
                    en: Some(ItemI18nEntry {
                        name: "Ash Prime Set".to_string(),
                        icon: None,
                        thumb: None,
                        sub_icon: Some("sub_icons/blueprint_128x128.png".to_string()),
                    }),
                },
            }],
        };

        save_items_cache(dir.path(), &cache).unwrap();
        let loaded = load_items_cache(dir.path()).unwrap().unwrap();
        assert_eq!(loaded.schema_version, crate::wfm::models::ITEMS_CACHE_SCHEMA_VERSION);
        assert_eq!(loaded.fetched_at_unix, cache.fetched_at_unix);
        assert_eq!(loaded.items.len(), 1);
        assert_eq!(loaded.items[0].slug, "ash_prime_set");
        assert_eq!(loaded.items[0].max_charges, Some(3));
        assert_eq!(
            loaded.items[0]
                .i18n
                .en
                .as_ref()
                .and_then(|e| e.sub_icon.as_deref()),
            Some("sub_icons/blueprint_128x128.png")
        );

        assert!(is_cache_fresh(&loaded, 1_700_000_000 + 60));
        assert!(is_cache_fresh(&loaded, 1_700_000_000 + ITEMS_CACHE_TTL_SECS - 1));
        assert!(!is_cache_fresh(&loaded, 1_700_000_000 + ITEMS_CACHE_TTL_SECS));
        assert!(!is_cache_fresh(&loaded, 1_699_999_999));
    }

    #[test]
    fn items_cache_invalidates_legacy_schema_version() {
        let dir = TempDir::new("items_cache_legacy");
        let now = 1_700_000_000_i64;
        let legacy_json = format!(
            r#"{{"fetchedAtUnix":{now},"items":[{{"id":"item-1","slug":"tipedo_prime_blueprint","tags":[],"i18n":{{"en":{{"name":"Tipedo Prime Blueprint"}}}}}}]}}"#
        );
        fs::write(dir.path().join("items_cache.json"), legacy_json).unwrap();

        let loaded = load_items_cache(dir.path()).unwrap().unwrap();
        assert_eq!(loaded.schema_version, 0);
        assert!(!is_cache_fresh(&loaded, now + 60));

        let current = ItemsCache {
            schema_version: crate::wfm::models::ITEMS_CACHE_SCHEMA_VERSION,
            fetched_at_unix: now,
            items: loaded.items,
        };
        assert!(is_cache_fresh(&current, now + 60));
    }

    #[test]
    fn favorites_round_trip() {
        let dir = TempDir::new("favorites");
        assert!(load_favorites(dir.path()).unwrap().is_empty());

        let favs = vec!["ash_prime_set".to_string(), "loki_prime_set".to_string()];
        save_favorites(dir.path(), &favs).unwrap();
        let loaded = load_favorites(dir.path()).unwrap();
        assert_eq!(loaded, favs);
    }

    #[test]
    fn ui_settings_round_trip() {
        let dir = TempDir::new("ui_settings");
        assert!(load_ui_settings(dir.path()).unwrap().is_none());

        let json = r#"{"version":1,"scale":1.2}"#;
        save_ui_settings(dir.path(), json).unwrap();
        assert_eq!(load_ui_settings(dir.path()).unwrap().as_deref(), Some(json));
    }

    #[test]
    fn proxy_settings_round_trip() {
        use crate::wfm::models::ProxyMode;

        let dir = TempDir::new("proxy_settings");
        let default_loaded = load_proxy_settings(dir.path()).unwrap();
        assert_eq!(default_loaded, ProxySettings::default());

        let custom = ProxySettings {
            mode: ProxyMode::Custom,
            url: "http://127.0.0.1:7890".to_string(),
        };
        save_proxy_settings(dir.path(), &custom).unwrap();
        let loaded = load_proxy_settings(dir.path()).unwrap();
        assert_eq!(loaded, custom);
    }

    #[test]
    fn discord_settings_round_trip() {
        let dir = TempDir::new("discord_settings");
        let default_loaded = load_discord_settings(dir.path()).unwrap();
        assert_eq!(default_loaded, DiscordSettings::default());
        assert!(!default_loaded.enabled);
        assert!(default_loaded.notify_trade_closed);
        assert!(default_loaded.notify_auth_expired);
        assert!(default_loaded.notify_ws_disconnect);
        assert!(default_loaded.notify_riven_sniper);
        assert!(default_loaded.mention_user_id.is_none());

        let custom = DiscordSettings {
            enabled: true,
            notify_trade_closed: true,
            notify_auth_expired: false,
            notify_ws_disconnect: true,
            notify_riven_sniper: false,
            mention_user_id: Some("123456789012345678".to_string()),
        };
        save_discord_settings(dir.path(), &custom).unwrap();
        let loaded = load_discord_settings(dir.path()).unwrap();
        assert_eq!(loaded, custom);
    }

    #[test]
    fn riven_catalog_cache_round_trip_and_ttl() {
        use crate::riven::models::{RivenAttributeMeta, RivenWeapon};

        let dir = TempDir::new("riven_catalog");
        assert!(load_riven_catalog_cache(dir.path()).unwrap().is_none());

        let cache = RivenCatalogCache {
            fetched_at_unix: 1_700_000_000,
            weapons: vec![RivenWeapon {
                id: "w1".to_string(),
                slug: "torid".to_string(),
                name: "Torid".to_string(),
                group: Some("primary".to_string()),
                riven_type: Some("rifle".to_string()),
                disposition: Some(1.3),
                req_mastery_rank: Some(4),
                icon: None,
                thumb: Some("items/images/en/thumbs/torid.webp".to_string()),
            }],
            attributes: vec![RivenAttributeMeta {
                id: "a1".to_string(),
                slug: "critical_chance".to_string(),
                name: "Critical Chance".to_string(),
                group: Some("default".to_string()),
                prefix: Some("Crita".to_string()),
                suffix: Some("cron".to_string()),
                unit: Some("percent".to_string()),
                positive_only: false,
                positive_is_negative: false,
                exclusive_to: vec![],
            }],
        };

        save_riven_catalog_cache(dir.path(), &cache).unwrap();
        let loaded = load_riven_catalog_cache(dir.path()).unwrap().unwrap();
        assert_eq!(loaded.fetched_at_unix, cache.fetched_at_unix);
        assert_eq!(loaded.weapons, cache.weapons);
        assert_eq!(loaded.attributes, cache.attributes);

        assert!(is_riven_catalog_fresh(&loaded, 1_700_000_000 + 120));
        assert!(!is_riven_catalog_fresh(
            &loaded,
            1_700_000_000 + ITEMS_CACHE_TTL_SECS
        ));
    }

    #[test]
    fn riven_variants_cache_round_trip_and_ttl() {
        use std::collections::HashMap;
        use crate::riven::models::{
            RivenWeaponCombatProfile, RivenWeaponDetailsCache, RivenWeaponDetailsEntry,
            RivenWeaponVariant,
        };

        let dir = TempDir::new("riven_variants_cache");
        assert!(load_riven_variants_cache(dir.path()).unwrap().is_none());

        let mut weapons = HashMap::new();
        weapons.insert(
            "phantasma".to_string(),
            RivenWeaponDetailsEntry {
                weapon_slug: "phantasma".to_string(),
                variants: vec![
                    RivenWeaponVariant {
                        name: "Phantasma".to_string(),
                        disposition: 1.2,
                        is_base: true,
                    },
                    RivenWeaponVariant {
                        name: "Phantasma Prime".to_string(),
                        disposition: 0.7,
                        is_base: false,
                    },
                ],
                combat_profile: Some(RivenWeaponCombatProfile {
                    critical_chance: Some(0.03),
                    critical_multiplier: Some(1.5),
                    status_chance: Some(0.37),
                    impact_share: Some(0.0),
                    puncture_share: Some(0.0),
                    slash_share: Some(0.0),
                }),
            },
        );

        let cache = RivenWeaponDetailsCache {
            fetched_at_unix: 1_700_000_000,
            weapons,
        };

        save_riven_variants_cache(dir.path(), &cache).unwrap();
        let loaded = load_riven_variants_cache(dir.path()).unwrap().unwrap();
        assert_eq!(loaded, cache);

        assert!(is_riven_variants_fresh(&loaded, 1_700_000_000 + 60));
        assert!(!is_riven_variants_fresh(
            &loaded,
            1_700_000_000 + 25 * 3600
        ));
    }

    #[test]
    fn riven_snipers_round_trip() {
        use crate::riven::models::{RivenSearchFilter, RivenStatFilter};

        let dir = TempDir::new("riven_snipers");
        assert!(load_riven_snipers(dir.path()).unwrap().is_empty());

        let configs = vec![RivenSniperConfig {
            id: "s1".to_string(),
            name: "Torid God Roll".to_string(),
            enabled: true,
            poll_interval_secs: 60,
            filter: RivenSearchFilter {
                weapon_slug: Some("torid".to_string()),
                positive_stats: vec![RivenStatFilter {
                    slug: "critical_chance".to_string(),
                    required: true,
                }],
                max_price: Some(2500),
                ..Default::default()
            },
            notify_discord: true,
            mention_user: true,
            created_at_ms: 1_700_000_000_000,
        }];

        save_riven_snipers(dir.path(), &configs).unwrap();
        let loaded = load_riven_snipers(dir.path()).unwrap();
        assert_eq!(loaded, configs);
    }

    #[test]
    fn image_cache_write_read_stats_and_clear() {
        let dir = TempDir::new("image_cache");
        let asset = "items/images/en/thumbs/test.webp";
        assert!(read_cached_image(dir.path(), asset).unwrap().is_none());

        let initial = get_image_cache_stats(dir.path()).unwrap();
        assert_eq!(initial.file_count, 0);
        assert_eq!(initial.total_bytes, 0);

        let payload = b"fake-webp-bytes".to_vec();
        write_cached_image(dir.path(), asset, &payload).unwrap();
        assert_eq!(read_cached_image(dir.path(), asset).unwrap(), Some(payload.clone()));

        let stats = get_image_cache_stats(dir.path()).unwrap();
        assert_eq!(stats.file_count, 1);
        assert_eq!(stats.total_bytes, payload.len() as u64);

        let cleared = clear_image_cache(dir.path()).unwrap();
        assert_eq!(cleared.file_count, 0);
        assert_eq!(cleared.total_bytes, 0);
        assert!(read_cached_image(dir.path(), asset).unwrap().is_none());
    }

    #[test]
    fn update_settings_round_trip() {
        use crate::wfm::models::UpdateSettings;

        let dir = TempDir::new("update_settings");
        assert!(!dir.path().join("update_settings.json").exists());

        let default_loaded = load_update_settings(dir.path()).unwrap();
        assert_eq!(default_loaded, UpdateSettings::default());
        assert!(default_loaded.auto_check_enabled);
        assert!(!default_loaded.include_dev_builds);

        let custom = UpdateSettings {
            auto_check_enabled: false,
            include_dev_builds: true,
        };
        save_update_settings(dir.path(), &custom).unwrap();
        assert!(dir.path().join("update_settings.json").exists());
        assert!(!dir.path().join("ui_settings.json").exists());

        let loaded = load_update_settings(dir.path()).unwrap();
        assert_eq!(loaded, custom);
    }
}
