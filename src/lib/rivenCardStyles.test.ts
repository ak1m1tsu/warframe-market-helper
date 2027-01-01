import { describe, expect, it } from "vitest";
import type {
  ModifierTier,
  RivenOverallGrade,
  RivenRollLetterGrade,
} from "./rivenDetails";
import {
  formatRivenPrice,
  getGradeBadgeStyle,
  getLetterBadgeClass,
  getSellerStatusBadge,
  getSourceBadge,
  getTierIconClass,
} from "./rivenCardStyles";

describe("rivenCardStyles", () => {
  it("formats prices with thousands separators and handles 0, undefined, and NaN", () => {
    expect(formatRivenPrice(1800)).toBe("1,800p");
    expect(formatRivenPrice(0)).toBe("0p");
    expect(formatRivenPrice(undefined)).toBe("Offer");
    expect(formatRivenPrice(Number.NaN)).toBe("Offer");
  });

  it("returns non-empty distinct badge styles for every overall grade", () => {
    const grades: RivenOverallGrade[] = [
      "Perfect",
      "Great",
      "Good",
      "Decent",
      "Bad",
    ];
    const styles = grades.map((g) => getGradeBadgeStyle(g));
    for (const style of styles) {
      expect(style.bg.length).toBeGreaterThan(0);
      expect(style.border.length).toBeGreaterThan(0);
      expect(style.text.length).toBeGreaterThan(0);
      expect(style.iconBg.length).toBeGreaterThan(0);
    }
    expect(new Set(styles.map((s) => s.text)).size).toBe(grades.length);
  });

  it("returns distinct letter badge classes for S/A, B, C/F, and undefined", () => {
    const tiers: Array<RivenRollLetterGrade | undefined> = [
      "S",
      "B+",
      "C-",
      undefined,
    ];
    const classes = tiers.map((t) => getLetterBadgeClass(t));
    for (const cls of classes) {
      expect(cls.length).toBeGreaterThan(0);
    }
    expect(new Set(classes).size).toBe(4);
  });

  it("returns expected labels and classes for source, seller status, and modifier tiers", () => {
    expect(getSourceBadge("warframe_market").label).toBe("warframe.market");
    expect(getSourceBadge("riven_market").label).toBe("riven.market");

    expect(getSellerStatusBadge("ingame").label).toBe("In-Game");
    expect(getSellerStatusBadge("online").label).toBe("Online");
    expect(getSellerStatusBadge("offline").label).toBe("Offline");
    expect(getSellerStatusBadge("unknown").label).toBe("Unknown");

    const modTiers: ModifierTier[] = [
      "core",
      "recommended",
      "preferred_negative",
      "harmful_negative",
      "neutral",
    ];
    for (const tier of modTiers) {
      expect(getTierIconClass(tier).length).toBeGreaterThan(0);
    }
  });
});
