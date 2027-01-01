import type { RivenListing } from "../types/wfm";

export const DEFAULT_SIMILAR_CACHE_TTL_MS = 120_000;

export interface SimilarRivensCacheEntry {
  listings: RivenListing[];
  warnings: string[];
  fetchedAtMs: number;
}

const cache = new Map<string, SimilarRivensCacheEntry>();

function normalizeKey(weaponSlug: string): string {
  return weaponSlug.trim().toLowerCase();
}

export function getCachedSimilarRivens(
  weaponSlug: string,
  ttlMs: number = DEFAULT_SIMILAR_CACHE_TTL_MS,
): SimilarRivensCacheEntry | null {
  const key = normalizeKey(weaponSlug);
  if (!key) return null;
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAtMs > ttlMs) {
    cache.delete(key);
    return null;
  }
  return entry;
}

export function setCachedSimilarRivens(
  weaponSlug: string,
  listings: RivenListing[],
  warnings: string[],
): SimilarRivensCacheEntry {
  const entry: SimilarRivensCacheEntry = {
    listings,
    warnings,
    fetchedAtMs: Date.now(),
  };
  const key = normalizeKey(weaponSlug);
  if (key) {
    cache.set(key, entry);
  }
  return entry;
}

export function clearSimilarRivensCache(weaponSlug?: string): void {
  if (weaponSlug === undefined) {
    cache.clear();
    return;
  }
  cache.delete(normalizeKey(weaponSlug));
}
