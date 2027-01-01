import { describe, expect, it } from "vitest";
import type {
  RivenListing,
  RivenWeapon,
  RivenWeaponDetailsEntry,
  RivenWeaponVariant,
} from "../types/wfm";
import { getRivenRecommendations } from "./rivenRecommendations";
import {
  detectBaselineVariant,
  evaluateOverallRivenGrade,
  evaluateRivenListingGrades,
  evaluateRivenModifiers,
  getRivenDrain,
  scoreAndFilterSimilarRivens,
} from "./rivenDetails";

const PHANTASMA: RivenWeapon = {
  id: "w_phantasma",
  slug: "phantasma",
  name: "Phantasma",
  group: "primary",
  rivenType: "shotgun",
  disposition: 1.2,
  reqMasteryRank: 9,
};

const PHANTASMA_VARIANTS: RivenWeaponVariant[] = [
  { name: "Phantasma", disposition: 1.2, isBase: true },
  { name: "Phantasma Prime", disposition: 0.7, isBase: false },
];

const ACCELTRA: RivenWeapon = {
  id: "w_acceltra",
  slug: "acceltra",
  name: "Acceltra",
  group: "primary",
  rivenType: "rifle",
  disposition: 1.2,
  reqMasteryRank: 8,
};

const ACCELTRA_VARIANTS: RivenWeaponVariant[] = [
  { name: "Acceltra", disposition: 1.2, isBase: true },
  { name: "Acceltra Prime", disposition: 0.65, isBase: false },
];

function makeListing(overrides: Partial<RivenListing>): RivenListing {
  return {
    id: "l1",
    source: "warframe_market",
    weaponSlug: "phantasma",
    weaponName: "Phantasma",
    rivenName: "Hexa-satimna",
    isDirectSell: true,
    masteryLevel: 13,
    modRank: 8,
    rerolls: 58,
    polarity: "madurai",
    attributes: [],
    matchPercent: 100,
    sellerName: "TennoA",
    sellerStatus: "ingame",
    listingUrl: "https://warframe.market/auction/l1",
    whisperMessage: "/w TennoA Hi",
    ...overrides,
  };
}

const PHANTASMA_LISTING = makeListing({
  id: "ph1",
  weaponSlug: "phantasma",
  weaponName: "Phantasma",
  rivenName: "Hexa-satimna",
  modRank: 8,
  attributes: [
    {
      slug: "multishot",
      name: "Multishot",
      value: 140.8,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "status_damage",
      name: "Status Damage",
      value: 104.2,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "status_chance",
      name: "Status Chance",
      value: 108.1,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "puncture_damage",
      name: "Puncture",
      value: -151.4,
      positive: false,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
  ],
});

const ACCELTRA_LISTING = makeListing({
  id: "ac1",
  weaponSlug: "acceltra",
  weaponName: "Acceltra",
  rivenName: "sati-visicron",
  masteryLevel: 8,
  modRank: 8,
  rerolls: 33,
  attributes: [
    {
      slug: "multishot",
      name: "Multishot",
      value: 92.2,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "base_damage_/_melee_damage",
      name: "Damage",
      value: 196.3,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "critical_chance",
      name: "Critical Chance",
      value: 166.9,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "zoom",
      name: "Zoom",
      value: -50.2,
      positive: false,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
  ],
});

describe("rivenDetails", () => {
  it("computes exact min/max bounds & grades for Phantasma & Acceltra 3+1 rolls", () => {
    const phRecs = getRivenRecommendations("phantasma", "shotgun");
    const phMods = evaluateRivenModifiers(
      PHANTASMA_LISTING,
      PHANTASMA,
      PHANTASMA_VARIANTS[0],
      8,
      phRecs,
      PHANTASMA_VARIANTS[0],
    );

    expect(phMods).toHaveLength(4);
    expect(phMods[0].hasRange).toBe(true);
    expect(phMods[0].minValue).toBeCloseTo(121.2, 0.1);
    expect(phMods[0].maxValue).toBeCloseTo(148.1, 0.1);
    expect(phMods[0].letterGrade).toBe("A-");

    expect(phMods[1].minValue).toBeCloseTo(91.1, 0.1);
    expect(phMods[1].maxValue).toBeCloseTo(111.4, 0.1);
    expect(phMods[1].letterGrade).toBe("B+");

    expect(phMods[2].minValue).toBeCloseTo(91.1, 0.1);
    expect(phMods[2].maxValue).toBeCloseTo(111.4, 0.1);
    expect(phMods[2].letterGrade).toBe("A");

    expect(phMods[3].minValue).toBeCloseTo(-178.2, 0.1);
    expect(phMods[3].maxValue).toBeCloseTo(-145.8, 0.1);
    expect(phMods[3].letterGrade).toBe("A");

    const acRecs = getRivenRecommendations("acceltra", "rifle");
    const acMods = evaluateRivenModifiers(
      ACCELTRA_LISTING,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );

    expect(acMods[0].minValue).toBeCloseTo(91.1, 0.1);
    expect(acMods[0].maxValue).toBeCloseTo(111.4, 0.1);
    expect(acMods[0].letterGrade).toBe("C-");

    expect(acMods[1].minValue).toBeCloseTo(167.1, 0.1);
    expect(acMods[1].maxValue).toBeCloseTo(204.2, 0.1);
    expect(acMods[1].letterGrade).toBe("A");

    expect(acMods[2].minValue).toBeCloseTo(151.9, 0.1);
    expect(acMods[2].maxValue).toBeCloseTo(185.6, 0.1);
    expect(acMods[2].letterGrade).toBe("B");

    expect(acMods[3].minValue).toBeCloseTo(-59.4, 0.1);
    expect(acMods[3].maxValue).toBeCloseTo(-48.6, 0.1);
    expect(acMods[3].letterGrade).toBe("A");
  });

  it("scales values & ranges across weapon variants and ranks while preserving roll grade", () => {
    const phRecs = getRivenRecommendations("phantasma", "shotgun");
    const baseR8 = evaluateRivenModifiers(
      PHANTASMA_LISTING,
      PHANTASMA,
      PHANTASMA_VARIANTS[0],
      8,
      phRecs,
      PHANTASMA_VARIANTS[0],
    );
    const primeR8 = evaluateRivenModifiers(
      PHANTASMA_LISTING,
      PHANTASMA,
      PHANTASMA_VARIANTS[1],
      8,
      phRecs,
      PHANTASMA_VARIANTS[0],
    );
    const baseR0 = evaluateRivenModifiers(
      PHANTASMA_LISTING,
      PHANTASMA,
      PHANTASMA_VARIANTS[0],
      0,
      phRecs,
      PHANTASMA_VARIANTS[0],
    );

    const dispoRatio = 0.7 / 1.2;
    expect(primeR8[0].scaledValue).toBeCloseTo(140.8 * dispoRatio, 1);
    expect(primeR8[0].minValue!).toBeCloseTo(baseR8[0].minValue! * dispoRatio, 1);
    expect(primeR8[0].maxValue!).toBeCloseTo(baseR8[0].maxValue! * dispoRatio, 1);
    expect(primeR8[0].letterGrade).toBe(baseR8[0].letterGrade);

    expect(baseR0[0].scaledValue).toBeCloseTo(140.8 / 9, 1);
    expect(baseR0[0].minValue!).toBeCloseTo(baseR8[0].minValue! / 9, 1);
    expect(baseR0[0].maxValue!).toBeCloseTo(baseR8[0].maxValue! / 9, 1);
    expect(baseR0[0].letterGrade).toBe(baseR8[0].letterGrade);

    expect(getRivenDrain(8)).toBe(18);
    expect(getRivenDrain(0)).toBe(10);
  });

  it("handles 2+0, 2+1, 3+0 layouts, unknown weapon disposition, and unknown stats", () => {
    const acRecs = getRivenRecommendations("acceltra", "rifle");

    // 2+0 Rifle (dispo 1.2, mult 0.99): Damage 165 * 1.2 * 0.99 = 196.02
    const twoZero = makeListing({
      weaponSlug: "acceltra",
      weaponName: "Acceltra",
      attributes: [
        {
          slug: "base_damage_/_melee_damage",
          name: "Damage",
          value: 196.0,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "multishot",
          name: "Multishot",
          value: 106.9,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
    });
    const twoZeroMods = evaluateRivenModifiers(
      twoZero,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(twoZeroMods[0].minValue).toBeCloseTo(165 * 1.2 * 0.99 * 0.9, 1);
    expect(twoZeroMods[0].maxValue).toBeCloseTo(165 * 1.2 * 0.99 * 1.1, 1);

    // 2+1 Rifle (pos 1.2375, neg 0.495)
    const twoOne = makeListing({
      weaponSlug: "acceltra",
      weaponName: "Acceltra",
      attributes: [
        {
          slug: "multishot",
          name: "Multishot",
          value: 133.6,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "critical_chance",
          name: "Critical Chance",
          value: 222.8,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "zoom",
          name: "Zoom",
          value: -35.6,
          positive: false,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
    });
    const twoOneMods = evaluateRivenModifiers(
      twoOne,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(twoOneMods[0].minValue).toBeCloseTo(90 * 1.2 * 1.2375 * 0.9, 1);
    expect(twoOneMods[2].minValue).toBeCloseTo(-(60 * 1.2 * 0.495 * 1.1), 1);

    // 3+0 Rifle (pos 0.75)
    const threeZero = makeListing({
      weaponSlug: "acceltra",
      weaponName: "Acceltra",
      attributes: [
        {
          slug: "multishot",
          name: "Multishot",
          value: 81.0,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "critical_chance",
          name: "Critical Chance",
          value: 135.0,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "critical_damage",
          name: "Critical Damage",
          value: 108.0,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
    });
    const threeZeroMods = evaluateRivenModifiers(
      threeZero,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(threeZeroMods[0].minValue).toBeCloseTo(90 * 1.2 * 0.75 * 0.9, 1);

    // Missing disposition -> hasRange false, no NaN
    const noDispoMods = evaluateRivenModifiers(
      threeZero,
      { ...ACCELTRA, disposition: undefined },
      null,
      8,
      acRecs,
      null,
    );
    expect(noDispoMods.every((m) => !m.hasRange)).toBe(true);
    expect(noDispoMods.every((m) => Number.isFinite(m.scaledValue))).toBe(true);

    // Unknown stat slug -> hasRange false
    const unknownStat = makeListing({
      weaponSlug: "acceltra",
      weaponName: "Acceltra",
      attributes: [
        {
          slug: "mystery_stat_xyz",
          name: "Mystery Stat",
          value: 42.0,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "multishot",
          name: "Multishot",
          value: 106.9,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
    });
    const unknownMods = evaluateRivenModifiers(
      unknownStat,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(unknownMods[0].hasRange).toBe(false);
    expect(unknownMods[1].hasRange).toBe(true);
  });

  it("detects when seller entered variant disposition values", () => {
    const primeRatio = 0.7 / 1.2;
    const primeEnteredListing = makeListing({
      ...PHANTASMA_LISTING,
      attributes: PHANTASMA_LISTING.attributes.map((a) => ({
        ...a,
        value: Number((a.value * primeRatio).toFixed(1)),
      })),
    });

    const detected = detectBaselineVariant(
      primeEnteredListing,
      "shotgun",
      PHANTASMA_VARIANTS,
    );
    expect(detected?.name).toBe("Phantasma Prime");
  });

  it("computes overall grade tiers (Perfect, Great, Good, Decent, Bad)", () => {
    const phRecs = getRivenRecommendations("phantasma", "shotgun");
    const phMods = evaluateRivenModifiers(
      PHANTASMA_LISTING,
      PHANTASMA,
      PHANTASMA_VARIANTS[0],
      8,
      phRecs,
      PHANTASMA_VARIANTS[0],
    );
    expect(
      evaluateOverallRivenGrade(PHANTASMA_LISTING, phRecs, phMods).grade,
    ).toBe("Perfect");

    // Strong 2+1 with core positive -> Great or Perfect
    const acRecs = getRivenRecommendations("acceltra", "rifle");
    const strong21 = makeListing({
      weaponSlug: "acceltra",
      weaponName: "Acceltra",
      attributes: [
        {
          slug: "multishot",
          name: "Multishot",
          value: 133,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "critical_chance",
          name: "Critical Chance",
          value: 222,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "magazine_capacity",
          name: "Magazine Capacity",
          value: -29,
          positive: false,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
    });
    const strong21Mods = evaluateRivenModifiers(
      strong21,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(
      evaluateOverallRivenGrade(strong21, acRecs, strong21Mods).grade,
    ).toBe("Great");

    // Harmful negative (-Multishot) downgrades grade
    const harmfulNeg = makeListing({
      weaponSlug: "acceltra",
      weaponName: "Acceltra",
      attributes: [
        {
          slug: "critical_damage",
          name: "Critical Damage",
          value: 180,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "critical_chance",
          name: "Critical Chance",
          value: 222,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        {
          slug: "multishot",
          name: "Multishot",
          value: -55,
          positive: false,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
    });
    const harmfulMods = evaluateRivenModifiers(
      harmfulNeg,
      ACCELTRA,
      ACCELTRA_VARIANTS[0],
      8,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(["Bad", "Decent"]).toContain(
      evaluateOverallRivenGrade(harmfulNeg, acRecs, harmfulMods).grade,
    );

    // Empty attributes handled safely
    const empty = makeListing({ attributes: [] });
    expect(evaluateOverallRivenGrade(empty, acRecs, []).grade).toBe("Bad");
  });

  it("scores & filters similar rivens by exact attribute overlap and sort mode", () => {
    const acRecs = getRivenRecommendations("acceltra", "rifle");
    const c4 = makeListing({
      id: "c4",
      source: "warframe_market",
      price: 2300,
      rerolls: 10,
      attributes: ACCELTRA_LISTING.attributes,
      createdAt: "2026-01-03T00:00:00Z",
    });
    const c3 = makeListing({
      id: "c3",
      source: "riven_market",
      price: 500,
      rerolls: 2,
      attributes: [
        ACCELTRA_LISTING.attributes[0],
        ACCELTRA_LISTING.attributes[1],
        {
          slug: "reload_speed",
          name: "Reload Speed",
          value: 45,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
        ACCELTRA_LISTING.attributes[3],
      ],
      createdAt: "2026-01-05T00:00:00Z",
    });
    const c1 = makeListing({
      id: "c1",
      source: "warframe_market",
      price: 300,
      rerolls: 40,
      attributes: [ACCELTRA_LISTING.attributes[1]],
      createdAt: "2026-01-01T00:00:00Z",
    });
    const c0 = makeListing({
      id: "c0",
      source: "riven_market",
      price: 150,
      rerolls: 0,
      attributes: [
        {
          slug: "ammo_maximum",
          name: "Ammo Maximum",
          value: 50,
          positive: true,
          unit: "percent",
          positiveIsNegative: false,
          matched: false,
        },
      ],
      createdAt: "2026-01-02T00:00:00Z",
    });

    const candidates = [ACCELTRA_LISTING, c4, c3, c1, c0];
    const allBest = scoreAndFilterSimilarRivens(
      ACCELTRA_LISTING,
      candidates,
      "all",
      "best_match",
      ACCELTRA,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(allBest.map((x) => x.listing.id)).toEqual(["c4", "c3", "c1", "c0"]);
    expect(allBest.map((x) => x.matchPercent)).toEqual([100, 75, 25, 0]);

    const onlyRm = scoreAndFilterSimilarRivens(
      ACCELTRA_LISTING,
      candidates,
      "riven_market",
      "price_asc",
      ACCELTRA,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(onlyRm.map((x) => x.listing.id)).toEqual(["c0", "c3"]);

    const priceDesc = scoreAndFilterSimilarRivens(
      ACCELTRA_LISTING,
      candidates,
      "all",
      "price_desc",
      ACCELTRA,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(priceDesc.map((x) => x.listing.id)).toEqual(["c4", "c3", "c1", "c0"]);

    const rerollsAsc = scoreAndFilterSimilarRivens(
      ACCELTRA_LISTING,
      candidates,
      "all",
      "rerolls_asc",
      ACCELTRA,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(rerollsAsc[0].listing.id).toBe("c0");

    const newest = scoreAndFilterSimilarRivens(
      ACCELTRA_LISTING,
      candidates,
      "all",
      "newest",
      ACCELTRA,
      acRecs,
      ACCELTRA_VARIANTS[0],
    );
    expect(newest[0].listing.id).toBe("c3");
  });

  it("evaluateRivenListingGrades computes identical overall & modifier grades to Details", () => {
    const detailsEntry: RivenWeaponDetailsEntry = {
      weaponSlug: "phantasma",
      variants: PHANTASMA_VARIANTS,
    };
    const result = evaluateRivenListingGrades(
      PHANTASMA_LISTING,
      PHANTASMA,
      detailsEntry,
    );

    expect(result.overall.grade).toBe("Perfect");
    expect(result.baselineVariant?.name).toBe("Phantasma");
    expect(result.modifiers.map((m) => m.letterGrade)).toEqual([
      "A-",
      "B+",
      "A",
      "A",
    ]);
  });

  it("evaluateRivenListingGrades handles variant-entered values, missing weapon/details, and empty attributes gracefully", () => {
    const detailsEntry: RivenWeaponDetailsEntry = {
      weaponSlug: "phantasma",
      variants: PHANTASMA_VARIANTS,
    };
    const primeRatio = 0.7 / 1.2;
    const primeEnteredListing = makeListing({
      ...PHANTASMA_LISTING,
      attributes: PHANTASMA_LISTING.attributes.map((a) => ({
        ...a,
        value: Number((a.value * primeRatio).toFixed(1)),
      })),
    });

    const primeResult = evaluateRivenListingGrades(
      primeEnteredListing,
      PHANTASMA,
      detailsEntry,
    );
    expect(primeResult.baselineVariant?.name).toBe("Phantasma Prime");
    expect(primeResult.modifiers.map((m) => m.letterGrade)).toEqual([
      "A-",
      "B+",
      "A",
      "A",
    ]);
    expect(primeResult.overall.grade).toBe("Perfect");

    const noWeaponResult = evaluateRivenListingGrades(
      PHANTASMA_LISTING,
      null,
      null,
    );
    expect(noWeaponResult.modifiers.every((m) => !m.hasRange)).toBe(true);
    expect(noWeaponResult.overall.grade).toBeDefined();

    const emptyResult = evaluateRivenListingGrades(
      makeListing({ attributes: [] }),
      PHANTASMA,
      null,
    );
    expect(emptyResult.overall.grade).toBe("Bad");
    expect(emptyResult.modifiers).toEqual([]);
  });

  it("scoreAndFilterSimilarRivens returns evaluatedModifiers, overallGradeSummary, and per-candidate variant detection", () => {
    const phRecs = getRivenRecommendations("phantasma", "shotgun");
    const primeRatio = 0.7 / 1.2;
    const primeCandidate = makeListing({
      ...PHANTASMA_LISTING,
      id: "ph_prime_sim",
      attributes: PHANTASMA_LISTING.attributes.map((a) => ({
        ...a,
        value: Number((a.value * primeRatio).toFixed(1)),
      })),
    });

    const results = scoreAndFilterSimilarRivens(
      PHANTASMA_LISTING,
      [PHANTASMA_LISTING, primeCandidate],
      "all",
      "best_match",
      PHANTASMA,
      phRecs,
      PHANTASMA_VARIANTS[0],
      PHANTASMA_VARIANTS,
    );

    expect(results).toHaveLength(1);
    expect(results[0].overallGrade).toBe("Perfect");
    expect(results[0].overallGradeSummary.length).toBeGreaterThan(0);
    expect(results[0].evaluatedModifiers).toHaveLength(4);
    expect(results[0].evaluatedModifiers.every((m) => m.hasRange)).toBe(true);
    expect(results[0].evaluatedModifiers.map((m) => m.letterGrade)).toEqual([
      "A-",
      "B+",
      "A",
      "A",
    ]);
  });
});
