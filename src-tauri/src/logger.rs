use std::collections::VecDeque;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

use chrono::Utc;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

pub const MAX_LOG_ENTRIES: usize = 500;
pub const APP_LOG_EVENT: &str = "wfm:app-log";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LogLevel {
    Debug,
    Info,
    Warn,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogEntry {
    pub id: u64,
    pub timestamp_ms: i64,
    pub level: LogLevel,
    pub source: String,
    pub message: String,
}

struct AppLoggerInner {
    app: Option<AppHandle>,
    next_id: AtomicU64,
    entries: Mutex<VecDeque<LogEntry>>,
}

#[derive(Clone)]
pub struct AppLogger {
    inner: Arc<AppLoggerInner>,
}

impl AppLogger {
    pub fn new(app: AppHandle) -> Self {
        Self {
            inner: Arc::new(AppLoggerInner {
                app: Some(app),
                next_id: AtomicU64::new(1),
                entries: Mutex::new(VecDeque::with_capacity(MAX_LOG_ENTRIES)),
            }),
        }
    }

    pub fn new_noop() -> Self {
        Self {
            inner: Arc::new(AppLoggerInner {
                app: None,
                next_id: AtomicU64::new(1),
                entries: Mutex::new(VecDeque::with_capacity(MAX_LOG_ENTRIES)),
            }),
        }
    }

    pub fn log(&self, level: LogLevel, source: impl Into<String>, message: impl Into<String>) {
        let entry = LogEntry {
            id: self.inner.next_id.fetch_add(1, Ordering::Relaxed),
            timestamp_ms: Utc::now().timestamp_millis(),
            level,
            source: source.into(),
            message: message.into(),
        };

        {
            let mut entries = match self.inner.entries.lock() {
                Ok(guard) => guard,
                Err(poisoned) => poisoned.into_inner(),
            };
            while entries.len() >= MAX_LOG_ENTRIES {
                entries.pop_front();
            }
            entries.push_back(entry.clone());
        }

        if let Some(app) = &self.inner.app {
            let _ = app.emit(APP_LOG_EVENT, &entry);
        }
    }

    pub fn debug(&self, source: impl Into<String>, message: impl Into<String>) {
        self.log(LogLevel::Debug, source, message);
    }

    pub fn info(&self, source: impl Into<String>, message: impl Into<String>) {
        self.log(LogLevel::Info, source, message);
    }

    pub fn warn(&self, source: impl Into<String>, message: impl Into<String>) {
        self.log(LogLevel::Warn, source, message);
    }

    pub fn error(&self, source: impl Into<String>, message: impl Into<String>) {
        self.log(LogLevel::Error, source, message);
    }

    pub fn list(&self) -> Vec<LogEntry> {
        let entries = match self.inner.entries.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        entries.iter().cloned().collect()
    }

    pub fn clear(&self) {
        let mut entries = match self.inner.entries.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        entries.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ring_buffer_evicts_oldest_and_keeps_monotonic_ids() {
        let logger = AppLogger::new_noop();
        for i in 0..(MAX_LOG_ENTRIES + 25) {
            logger.info("test", format!("msg-{i}"));
        }

        let entries = logger.list();
        assert_eq!(entries.len(), MAX_LOG_ENTRIES);
        assert_eq!(entries.first().unwrap().id, 26);
        assert_eq!(entries.first().unwrap().message, "msg-25");
        assert_eq!(
            entries.last().unwrap().id,
            (MAX_LOG_ENTRIES + 25) as u64
        );
        assert_eq!(
            entries.last().unwrap().message,
            format!("msg-{}", MAX_LOG_ENTRIES + 24)
        );
    }

    #[test]
    fn clear_empties_buffer() {
        let logger = AppLogger::new_noop();
        logger.debug("a", "one");
        logger.warn("b", "two");
        logger.error("c", "three");
        assert_eq!(logger.list().len(), 3);

        logger.clear();
        assert!(logger.list().is_empty());

        logger.info("d", "four");
        let after = logger.list();
        assert_eq!(after.len(), 1);
        assert_eq!(after[0].id, 4);
    }
}
