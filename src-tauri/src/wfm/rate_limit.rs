use std::time::Duration;
use tokio::sync::Mutex;
use tokio::time::{sleep_until, Instant};

/// Default minimum spacing between WFM API requests (~2.94 req/s, <= 3 req/s).
pub const DEFAULT_MIN_INTERVAL: Duration = Duration::from_millis(340);

/// Async rate limiter that enforces a minimum spacing between sequential `acquire` calls.
#[derive(Debug)]
pub struct RateLimiter {
    min_interval: Duration,
    last_call: Mutex<Option<Instant>>,
}

impl RateLimiter {
    pub fn new(min_interval: Duration) -> Self {
        Self {
            min_interval,
            last_call: Mutex::new(None),
        }
    }

    pub async fn acquire(&self) {
        let mut last = self.last_call.lock().await;
        if let Some(prev) = *last {
            let next_allowed = prev + self.min_interval;
            let now = Instant::now();
            if next_allowed > now {
                sleep_until(next_allowed).await;
            }
        }
        *last = Some(Instant::now());
    }
}

impl Default for RateLimiter {
    fn default() -> Self {
        Self::new(DEFAULT_MIN_INTERVAL)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn enforces_minimum_spacing_across_three_calls() {
        let interval = Duration::from_millis(40);
        let limiter = RateLimiter::new(interval);

        let t0 = Instant::now();
        limiter.acquire().await;
        let t1 = Instant::now();
        limiter.acquire().await;
        let t2 = Instant::now();
        limiter.acquire().await;
        let t3 = Instant::now();

        // Allow small timer jitter margin (5ms) on Windows.
        let min_gap = Duration::from_millis(35);
        assert!(
            t2.duration_since(t1) >= min_gap,
            "second gap too short: {:?}",
            t2.duration_since(t1)
        );
        assert!(
            t3.duration_since(t2) >= min_gap,
            "third gap too short: {:?}",
            t3.duration_since(t2)
        );
        assert!(
            t3.duration_since(t0) >= Duration::from_millis(70),
            "total elapsed too short: {:?}",
            t3.duration_since(t0)
        );
    }
}
