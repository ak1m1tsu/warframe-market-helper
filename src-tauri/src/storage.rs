use std::fs;
use std::path::Path;

use uuid::Uuid;

use crate::error::AppError;
use crate::wfm::models::ItemsCache;

const KEYRING_SERVICE: &str = "warframe-market-helper";
const KEYRING_USERNAME: &str = "wfm-jwt";

const DEVICE_ID_FILE: &str = "device_id.txt";
const ITEMS_CACHE_FILE: &str = "items_cache.json";
const FAVORITES_FILE: &str = "favorites.json";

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

pub fn is_cache_fresh(cache: &ItemsCache, now_unix: i64) -> bool {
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
            fetched_at_unix: 1_700_000_000,
            items: vec![ItemShort {
                id: "item-1".to_string(),
                slug: "ash_prime_set".to_string(),
                tags: vec!["warframe".to_string()],
                max_rank: None,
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
                    }),
                },
            }],
        };

        save_items_cache(dir.path(), &cache).unwrap();
        let loaded = load_items_cache(dir.path()).unwrap().unwrap();
        assert_eq!(loaded.fetched_at_unix, cache.fetched_at_unix);
        assert_eq!(loaded.items.len(), 1);
        assert_eq!(loaded.items[0].slug, "ash_prime_set");

        assert!(is_cache_fresh(&loaded, 1_700_000_000 + 60));
        assert!(is_cache_fresh(&loaded, 1_700_000_000 + ITEMS_CACHE_TTL_SECS - 1));
        assert!(!is_cache_fresh(&loaded, 1_700_000_000 + ITEMS_CACHE_TTL_SECS));
        assert!(!is_cache_fresh(&loaded, 1_699_999_999));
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
}
