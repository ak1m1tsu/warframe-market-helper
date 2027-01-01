import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RivenListing } from "../types/wfm";
import {
  clearSimilarRivensCache,
  DEFAULT_SIMILAR_CACHE_TTL_MS,
  getCachedSimilarRivens,
  setCachedSimilarRivens,
} from "./rivenSimilarCache";

const SAMPLE_LISTING: RivenListing = {
  id: "s1",
  source: "warframe_market",
  weaponSlug: "acceltra",
  weaponName: "Acceltra",
  rivenName: "sati-visicron",
  price: 2300,
  isDirectSell: true,
  attributes: [],
  matchPercent: 100,
  sellerName: "TennoA",
  sellerStatus: "ingame",
  listingUrl: "https://warframe.market/auction/s1",
  whisperMessage: "/w TennoA Hi",
};

describe("rivenSimilarCache", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    clearSimilarRivensCache();
  });

  afterEach(() => {
    clearSimilarRivensCache();
    vi.useRealTimers();
  });

  it("stores, returns fresh entries case-insensitively, expires stale entries, and clears", () => {
    expect(getCachedSimilarRivens("acceltra")).toBeNull();

    setCachedSimilarRivens("Acceltra", [SAMPLE_LISTING], ["warn1"]);
    const hit = getCachedSimilarRivens("acceltra");
    expect(hit).not.toBeNull();
    expect(hit?.listings).toEqual([SAMPLE_LISTING]);
    expect(hit?.warnings).toEqual(["warn1"]);

    vi.advanceTimersByTime(DEFAULT_SIMILAR_CACHE_TTL_MS + 1000);
    expect(getCachedSimilarRivens("acceltra")).toBeNull();

    setCachedSimilarRivens("acceltra", [SAMPLE_LISTING], []);
    clearSimilarRivensCache();
    expect(getCachedSimilarRivens("acceltra")).toBeNull();
  });
});
