import { describe, expect, it } from "vitest";
import { getRivenRecommendations } from "./rivenRecommendations";

describe("rivenRecommendations", () => {
  it("returns curated profile for known weapons", () => {
    const phantasma = getRivenRecommendations("phantasma", "shotgun");
    expect(phantasma.source).toBe("curated");
    expect(phantasma.corePositives).toContain("status_damage");
    expect(phantasma.otherPositives).toContain("multishot");
    expect(phantasma.otherPositives).toContain("status_chance");
    expect(phantasma.preferredNegatives).toContain("puncture_damage");

    const acceltra = getRivenRecommendations("acceltra", "rifle");
    expect(acceltra.source).toBe("curated");
    expect(acceltra.otherPositives).toContain("critical_damage");
    expect(acceltra.otherPositives).toContain("multishot");
    expect(acceltra.otherPositives).toContain("critical_chance");
    expect(acceltra.preferredNegatives).toContain("zoom");
  });

  it("returns combat-profile fallback for unknown crit rifle", () => {
    const profile = getRivenRecommendations("unknown_crit_rifle", "rifle", {
      criticalChance: 0.35,
      criticalMultiplier: 2.8,
      statusChance: 0.12,
      impactShare: 0.05,
      punctureShare: 0.25,
      slashShare: 0.7,
    });
    expect(profile.source).toBe("estimated");
    expect(profile.otherPositives).toContain("critical_chance");
    expect(profile.otherPositives).toContain("critical_damage");
    expect(profile.otherPositives).toContain("multishot");
    expect(profile.preferredNegatives).toContain("impact_damage");
    expect(profile.preferredNegatives).toContain("zoom");
  });

  it("returns melee defaults cleanly when combat profile is absent", () => {
    const profile = getRivenRecommendations("unknown_melee_blade", "melee");
    expect(profile.source).toBe("estimated");
    expect(profile.otherPositives.length).toBeGreaterThan(0);
    expect(profile.preferredNegatives).toContain("finisher_damage");
  });
});
