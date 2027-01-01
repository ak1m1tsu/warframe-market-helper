import type {
  RivenListing,
  RivenListingAttr,
  RivenSortBy,
  RivenWeapon,
  RivenWeaponDetailsEntry,
  RivenWeaponVariant,
} from "../types/wfm";
import {
  filterAndSortRivenListingsClient,
  type RivenSourceTab,
} from "./riven";
import {
  getRivenRecommendations,
  type RivenRecommendationProfile,
} from "./rivenRecommendations";

export type RivenRollLetterGrade =
  | "S"
  | "A+"
  | "A"
  | "A-"
  | "B+"
  | "B"
  | "B-"
  | "C+"
  | "C"
  | "C-"
  | "F";

export type RivenOverallGrade = "Perfect" | "Great" | "Good" | "Decent" | "Bad";

export type ModifierTier =
  | "core"
  | "recommended"
  | "preferred_negative"
  | "neutral"
  | "harmful_negative";

export interface EvaluatedRivenModifier {
  attr: RivenListingAttr;
  scaledValue: number;
  hasRange: boolean;
  minValue?: number;
  maxValue?: number;
  rollPercent?: number;
  rawRollRatio?: number;
  letterGrade?: RivenRollLetterGrade;
  tier: ModifierTier;
}

export interface OverallGradeEvaluation {
  grade: RivenOverallGrade;
  score: number;
  summary: string;
}

export interface RivenListingGradeSummary {
  baselineVariant: RivenWeaponVariant | null;
  recommendations: RivenRecommendationProfile;
  modifiers: EvaluatedRivenModifier[];
  overall: OverallGradeEvaluation;
}

export interface SimilarRivenItem {
  listing: RivenListing;
  matchPercent: number;
  overallGrade: RivenOverallGrade;
  overallGradeSummary: string;
  evaluatedModifiers: EvaluatedRivenModifier[];
}

type RivenClass = "rifle" | "shotgun" | "pistol" | "melee" | "archgun";

const RIVEN_BASE_STATS: Record<RivenClass, Record<string, number>> = {
  rifle: {
    "base_damage_/_melee_damage": 165,
    multishot: 90,
    critical_chance: 150,
    critical_damage: 120,
    impact_damage: 120,
    puncture_damage: 120,
    slash_damage: 120,
    cold_damage: 90,
    electric_damage: 90,
    heat_damage: 90,
    toxin_damage: 90,
    status_chance: 90,
    status_duration: 100,
    status_damage: 90,
    damage_vs_grineer: 45,
    damage_vs_corpus: 45,
    damage_vs_infested: 45,
    "fire_rate_/_attack_speed": 60,
    magazine_capacity: 50,
    ammo_maximum: 50,
    reload_speed: 50,
    projectile_speed: 90,
    punch_through: 2.7,
    zoom: 60,
    recoil: 90,
  },
  shotgun: {
    "base_damage_/_melee_damage": 164.7,
    multishot: 119.7,
    critical_chance: 90,
    critical_damage: 90,
    impact_damage: 180,
    puncture_damage: 180,
    slash_damage: 180,
    cold_damage: 90,
    electric_damage: 90,
    heat_damage: 90,
    toxin_damage: 90,
    status_chance: 90,
    status_duration: 99,
    status_damage: 90,
    damage_vs_grineer: 45,
    damage_vs_corpus: 45,
    damage_vs_infested: 45,
    "fire_rate_/_attack_speed": 90,
    magazine_capacity: 50,
    ammo_maximum: 90,
    reload_speed: 50,
    projectile_speed: 90,
    punch_through: 2.7,
    zoom: 60,
    recoil: 90,
  },
  pistol: {
    "base_damage_/_melee_damage": 219.6,
    multishot: 119.7,
    critical_chance: 150,
    critical_damage: 90,
    impact_damage: 120,
    puncture_damage: 120,
    slash_damage: 120,
    cold_damage: 90,
    electric_damage: 90,
    heat_damage: 90,
    toxin_damage: 90,
    status_chance: 90,
    status_duration: 100,
    status_damage: 90,
    damage_vs_grineer: 45,
    damage_vs_corpus: 45,
    damage_vs_infested: 45,
    "fire_rate_/_attack_speed": 74.7,
    magazine_capacity: 50,
    ammo_maximum: 90,
    reload_speed: 50,
    projectile_speed: 90,
    punch_through: 2.7,
    zoom: 80.1,
    recoil: 90,
  },
  melee: {
    "base_damage_/_melee_damage": 164.7,
    critical_chance: 180,
    critical_damage: 90,
    critical_chance_on_slide_attack: 120,
    impact_damage: 120,
    puncture_damage: 120,
    slash_damage: 120,
    cold_damage: 90,
    electric_damage: 90,
    heat_damage: 90,
    toxin_damage: 90,
    status_chance: 90,
    status_duration: 99,
    status_damage: 90,
    damage_vs_grineer: 45,
    damage_vs_corpus: 45,
    damage_vs_infested: 45,
    "fire_rate_/_attack_speed": 54.9,
    range: 1.94,
    finisher_damage: 119.7,
    combo_duration: 8.1,
    channeling_damage: 24.5,
    channeling_efficiency: 73.2,
    chance_to_gain_extra_combo_count: 104.9,
    chance_to_gain_combo_count: 104.9,
  },
  archgun: {
    "base_damage_/_melee_damage": 99.9,
    multishot: 60,
    critical_chance: 99.9,
    critical_damage: 80.1,
    impact_damage: 90,
    puncture_damage: 90,
    slash_damage: 90,
    cold_damage: 119.7,
    electric_damage: 119.7,
    heat_damage: 119.7,
    toxin_damage: 119.7,
    status_chance: 60,
    status_duration: 99.9,
    status_damage: 90,
    damage_vs_grineer: 45,
    damage_vs_corpus: 45,
    damage_vs_infested: 45,
    "fire_rate_/_attack_speed": 60,
    magazine_capacity: 60,
    ammo_maximum: 99.9,
    reload_speed: 99.9,
    projectile_speed: 60,
    punch_through: 2.7,
    zoom: 60,
    recoil: 90,
  },
};

const SLUG_ALIASES: Record<string, string> = {
  damage: "base_damage_/_melee_damage",
  melee_damage: "base_damage_/_melee_damage",
  fire_rate: "fire_rate_/_attack_speed",
  attack_speed: "fire_rate_/_attack_speed",
  initial_combo: "channeling_damage",
  heavy_attack_efficiency: "channeling_efficiency",
};

const HARMFUL_NEGATIVES = new Set<string>([
  "base_damage_/_melee_damage",
  "multishot",
  "critical_chance",
  "critical_damage",
  "fire_rate_/_attack_speed",
  "status_chance",
  "status_damage",
  "range",
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeSlug(slug: string): string {
  const lower = slug.trim().toLowerCase();
  return SLUG_ALIASES[lower] ?? lower;
}

function normalizeRivenClass(rivenType?: string): RivenClass {
  const lower = (rivenType ?? "rifle").trim().toLowerCase();
  if (lower === "shotgun") return "shotgun";
  if (lower === "pistol" || lower === "kitgun") return "pistol";
  if (lower === "melee" || lower === "zaw") return "melee";
  if (lower === "archgun" || lower === "arch-gun") return "archgun";
  return "rifle";
}

function getLayoutMultipliers(
  posCount: number,
  negCount: number,
): { pos: number; neg: number } | null {
  if (posCount === 2 && negCount === 0) return { pos: 0.99, neg: 0 };
  if (posCount === 2 && negCount === 1) return { pos: 1.2375, neg: 0.495 };
  if (posCount === 3 && negCount === 0) return { pos: 0.75, neg: 0 };
  if (posCount === 3 && negCount === 1) return { pos: 0.9375, neg: 0.75 };
  return null;
}

function getEffectiveMagnitude(value: number, unit?: string): number {
  if (unit === "multiply") {
    return Math.abs(value - 1) * 100;
  }
  return Math.abs(value);
}

export function getRivenDrain(modRank?: number): number {
  const rank =
    typeof modRank === "number" && Number.isFinite(modRank)
      ? clamp(Math.round(modRank), 0, 8)
      : 0;
  return 10 + rank;
}

export function getRollLetterGrade(rollPercent: number): RivenRollLetterGrade {
  if (rollPercent >= 97.5) return "S";
  if (rollPercent >= 87.5) return "A+";
  if (rollPercent >= 77.5) return "A";
  if (rollPercent >= 67.5) return "A-";
  if (rollPercent >= 57.5) return "B+";
  if (rollPercent >= 42.5) return "B";
  if (rollPercent >= 32.5) return "B-";
  if (rollPercent >= 22.5) return "C+";
  if (rollPercent >= 12.5) return "C";
  if (rollPercent >= 2.5) return "C-";
  return "F";
}

export function getRivenBaseStatValue(
  rivenType: string | undefined,
  slug: string,
): number | null {
  const cls = normalizeRivenClass(rivenType);
  const key = normalizeSlug(slug);
  const table = RIVEN_BASE_STATS[cls];
  if (Object.prototype.hasOwnProperty.call(table, key)) {
    return table[key];
  }
  return null;
}

export function resolveWeaponVariants(
  weapon: RivenWeapon | null | undefined,
  detailsEntry?: RivenWeaponDetailsEntry | null,
): RivenWeaponVariant[] {
  const variants = detailsEntry?.variants ? [...detailsEntry.variants] : [];
  if (variants.length > 0) {
    if (
      weapon &&
      typeof weapon.disposition === "number" &&
      weapon.disposition > 0 &&
      !variants.some(
        (v) => v.name.toLowerCase() === weapon.name.toLowerCase(),
      )
    ) {
      variants.unshift({
        name: weapon.name,
        disposition: weapon.disposition,
        isBase: true,
      });
    }
    return variants;
  }

  if (
    weapon &&
    typeof weapon.disposition === "number" &&
    weapon.disposition > 0
  ) {
    return [
      {
        name: weapon.name,
        disposition: weapon.disposition,
        isBase: true,
      },
    ];
  }

  return [];
}

function variantFitError(
  listing: RivenListing,
  rivenType: string | undefined,
  variant: RivenWeaponVariant,
): { matchedStats: number; outOfRangeError: number; midpointError: number } {
  const posCount = listing.attributes.filter((a) => a.positive).length;
  const negCount = listing.attributes.filter((a) => !a.positive).length;
  const layout = getLayoutMultipliers(posCount, negCount);
  if (!layout || variant.disposition <= 0) {
    return {
      matchedStats: 0,
      outOfRangeError: Number.POSITIVE_INFINITY,
      midpointError: Number.POSITIVE_INFINITY,
    };
  }

  const listingRank =
    typeof listing.modRank === "number" && Number.isFinite(listing.modRank)
      ? clamp(Math.round(listing.modRank), 0, 8)
      : 8;
  const rankFactor = (listingRank + 1) / 9;

  let matchedStats = 0;
  let outOfRangeSum = 0;
  let midpointSum = 0;

  for (const attr of listing.attributes) {
    const base = getRivenBaseStatValue(rivenType, attr.slug);
    if (base === null) continue;
    const mult = attr.positive ? layout.pos : layout.neg;
    const expectedMid = base * variant.disposition * mult * rankFactor;
    if (expectedMid <= 0) continue;

    const absVal = getEffectiveMagnitude(attr.value, attr.unit);
    const ratio = absVal / expectedMid;
    if (ratio < 0.88) {
      outOfRangeSum += 0.88 - ratio;
    } else if (ratio > 1.12) {
      outOfRangeSum += ratio - 1.12;
    }
    midpointSum += Math.abs(ratio - 1.0);
    matchedStats++;
  }

  if (matchedStats === 0) {
    return {
      matchedStats: 0,
      outOfRangeError: Number.POSITIVE_INFINITY,
      midpointError: Number.POSITIVE_INFINITY,
    };
  }

  return {
    matchedStats,
    outOfRangeError: outOfRangeSum / matchedStats,
    midpointError: midpointSum / matchedStats,
  };
}

export function detectBaselineVariant(
  listing: RivenListing,
  rivenType: string | undefined,
  variants: RivenWeaponVariant[],
): RivenWeaponVariant | null {
  if (variants.length === 0) return null;
  if (variants.length === 1) return variants[0];

  const baseVariant = variants.find((v) => v.isBase) ?? variants[0];
  const baseFit = variantFitError(listing, rivenType, baseVariant);
  if (baseFit.matchedStats > 0 && baseFit.outOfRangeError === 0) {
    return baseVariant;
  }

  let best = baseVariant;
  let bestFit = baseFit;
  for (const variant of variants) {
    const fit = variantFitError(listing, rivenType, variant);
    if (fit.matchedStats === 0) continue;
    if (
      fit.outOfRangeError < bestFit.outOfRangeError - 1e-6 ||
      (Math.abs(fit.outOfRangeError - bestFit.outOfRangeError) <= 1e-6 &&
        fit.midpointError < bestFit.midpointError)
    ) {
      best = variant;
      bestFit = fit;
    }
  }

  return best;
}

function getModifierTier(
  attr: RivenListingAttr,
  recommendations: RivenRecommendationProfile,
): ModifierTier {
  const norm = normalizeSlug(attr.slug);
  if (attr.positive) {
    if (recommendations.corePositives.some((s) => normalizeSlug(s) === norm)) {
      return "core";
    }
    if (recommendations.otherPositives.some((s) => normalizeSlug(s) === norm)) {
      return "recommended";
    }
    return "neutral";
  }

  if (
    recommendations.preferredNegatives.some((s) => normalizeSlug(s) === norm)
  ) {
    return "preferred_negative";
  }
  if (HARMFUL_NEGATIVES.has(norm)) {
    return "harmful_negative";
  }
  return "neutral";
}

export function evaluateRivenModifiers(
  listing: RivenListing,
  weapon: RivenWeapon | null | undefined,
  selectedVariant: RivenWeaponVariant | null,
  selectedRank: number,
  recommendations: RivenRecommendationProfile,
  baselineVariant?: RivenWeaponVariant | null,
): EvaluatedRivenModifier[] {
  const listingRank =
    typeof listing.modRank === "number" && Number.isFinite(listing.modRank)
      ? clamp(Math.round(listing.modRank), 0, 8)
      : 8;
  const targetRank = clamp(Math.round(selectedRank), 0, 8);
  const rankRatio = (targetRank + 1) / (listingRank + 1);

  const effectiveBaseline = baselineVariant ?? selectedVariant;
  const dispoRatio =
    selectedVariant &&
    effectiveBaseline &&
    selectedVariant.disposition > 0 &&
    effectiveBaseline.disposition > 0
      ? selectedVariant.disposition / effectiveBaseline.disposition
      : 1;

  const posCount = listing.attributes.filter((a) => a.positive).length;
  const negCount = listing.attributes.filter((a) => !a.positive).length;
  const layout = getLayoutMultipliers(posCount, negCount);
  const rivenType = weapon?.rivenType;

  return listing.attributes.map((attr) => {
    const clonedAttr: RivenListingAttr = { ...attr };
    const scaledValue =
      clonedAttr.unit === "multiply"
        ? 1 + (clonedAttr.value - 1) * dispoRatio * rankRatio
        : clonedAttr.value * dispoRatio * rankRatio;

    const tier = getModifierTier(clonedAttr, recommendations);
    const baseStat = getRivenBaseStatValue(rivenType, clonedAttr.slug);
    const dispo = selectedVariant?.disposition ?? 0;

    if (!layout || baseStat === null || dispo <= 0) {
      return {
        attr: clonedAttr,
        scaledValue,
        hasRange: false,
        tier,
      };
    }

    const mult = clonedAttr.positive ? layout.pos : layout.neg;
    const midpoint = baseStat * dispo * mult * ((targetRank + 1) / 9);
    const lowAbs = midpoint * 0.9;
    const highAbs = midpoint * 1.1;
    const span = highAbs - lowAbs;
    const absVal = getEffectiveMagnitude(scaledValue, clonedAttr.unit);

    if (span <= 0 || !Number.isFinite(absVal)) {
      return {
        attr: clonedAttr,
        scaledValue,
        hasRange: false,
        tier,
      };
    }

    const rawRollRatio = absVal / midpoint;
    let rawPct: number;
    let minValue: number;
    let maxValue: number;

    if (clonedAttr.positive) {
      rawPct = ((absVal - lowAbs) / span) * 100;
      minValue = clonedAttr.positiveIsNegative ? -lowAbs : lowAbs;
      maxValue = clonedAttr.positiveIsNegative ? -highAbs : highAbs;
    } else {
      // Negative curses: smaller magnitude is better (left = worst, right = best)
      rawPct = ((highAbs - absVal) / span) * 100;
      minValue = clonedAttr.positiveIsNegative ? highAbs : -highAbs;
      maxValue = clonedAttr.positiveIsNegative ? lowAbs : -lowAbs;
    }

    const rollPercent = clamp(rawPct, 0, 100);
    const letterGrade = getRollLetterGrade(rollPercent);

    return {
      attr: clonedAttr,
      scaledValue,
      hasRange: true,
      minValue,
      maxValue,
      rollPercent,
      rawRollRatio,
      letterGrade,
      tier,
    };
  });
}

export function evaluateOverallRivenGrade(
  listing: RivenListing,
  recommendations: RivenRecommendationProfile,
  modifiers: EvaluatedRivenModifier[],
): OverallGradeEvaluation {
  if (listing.attributes.length === 0 || modifiers.length === 0) {
    return { grade: "Bad", score: 0, summary: "No attributes" };
  }

  const posMods = modifiers.filter((m) => m.attr.positive);
  const negMod = modifiers.find((m) => !m.attr.positive);

  const coreMatched =
    recommendations.corePositives.length === 0 ||
    recommendations.corePositives.every((coreSlug) =>
      posMods.some(
        (m) => normalizeSlug(m.attr.slug) === normalizeSlug(coreSlug),
      ),
    );
  const goodPosCount = posMods.filter(
    (m) => m.tier === "core" || m.tier === "recommended",
  ).length;
  const hasHarmfulNeg = negMod?.tier === "harmful_negative";
  const hasPreferredNeg = negMod?.tier === "preferred_negative";

  const avgRoll = (() => {
    const ranged = modifiers.filter(
      (m) => m.hasRange && typeof m.rollPercent === "number",
    );
    if (ranged.length === 0) return 50;
    return (
      ranged.reduce((sum, m) => sum + (m.rollPercent ?? 50), 0) / ranged.length
    );
  })();

  if (hasHarmfulNeg) {
    if (goodPosCount >= 3) {
      return {
        grade: "Decent",
        score: Math.round(35 + avgRoll * 0.1),
        summary: "Strong positives held back by harmful negative",
      };
    }
    return {
      grade: "Bad",
      score: Math.round(10 + avgRoll * 0.1),
      summary: "Harmful negative stat",
    };
  }

  if (
    coreMatched &&
    posMods.length >= 2 &&
    goodPosCount === posMods.length &&
    (hasPreferredNeg || (!negMod && posMods.length === 3))
  ) {
    return {
      grade: "Perfect",
      score: Math.round(90 + avgRoll * 0.1),
      summary: "All positives recommended with ideal curse",
    };
  }

  if (
    coreMatched &&
    goodPosCount >= 2 &&
    (hasPreferredNeg || !negMod || (goodPosCount === posMods.length && !hasHarmfulNeg))
  ) {
    return {
      grade: "Great",
      score: Math.round(75 + avgRoll * 0.1),
      summary: "Strong recommended stat synergy",
    };
  }

  if (goodPosCount >= 2 || (coreMatched && goodPosCount === 1 && hasPreferredNeg)) {
    return {
      grade: "Good",
      score: Math.round(58 + avgRoll * 0.1),
      summary: "Solid usable roll",
    };
  }

  if (goodPosCount >= 1) {
    return {
      grade: "Decent",
      score: Math.round(40 + avgRoll * 0.1),
      summary: "Partial recommended stats",
    };
  }

  return {
    grade: "Bad",
    score: Math.round(15 + avgRoll * 0.1),
    summary: "Off-meta attribute combination",
  };
}

export function evaluateRivenListingGrades(
  listing: RivenListing,
  weapon: RivenWeapon | null | undefined,
  weaponDetails?: RivenWeaponDetailsEntry | null,
): RivenListingGradeSummary {
  const variants = resolveWeaponVariants(weapon, weaponDetails);
  const baselineVariant = detectBaselineVariant(
    listing,
    weapon?.rivenType,
    variants,
  );
  const recommendations = getRivenRecommendations(
    listing.weaponSlug,
    weapon?.rivenType,
    weaponDetails?.combatProfile ?? null,
  );
  const listingRank =
    typeof listing.modRank === "number" && Number.isFinite(listing.modRank)
      ? clamp(Math.round(listing.modRank), 0, 8)
      : 8;
  const modifiers = evaluateRivenModifiers(
    listing,
    weapon,
    baselineVariant,
    listingRank,
    recommendations,
    baselineVariant,
  );
  const overall = evaluateOverallRivenGrade(
    listing,
    recommendations,
    modifiers,
  );
  return {
    baselineVariant,
    recommendations,
    modifiers,
    overall,
  };
}

export function scoreAndFilterSimilarRivens(
  targetListing: RivenListing,
  candidates: RivenListing[],
  sourceTab: RivenSourceTab,
  sortBy: RivenSortBy,
  weapon: RivenWeapon | null | undefined,
  recommendations: RivenRecommendationProfile,
  baselineVariant: RivenWeaponVariant | null,
  variants?: RivenWeaponVariant[],
): SimilarRivenItem[] {
  const targetKeys = new Set(
    targetListing.attributes.map(
      (a) => `${normalizeSlug(a.slug)}:${a.positive ? "+" : "-"}`,
    ),
  );
  const targetCount = targetListing.attributes.length;

  const scoredListings: RivenListing[] = [];
  const gradeByKey = new Map<
    string,
    {
      overallGrade: RivenOverallGrade;
      overallGradeSummary: string;
      evaluatedModifiers: EvaluatedRivenModifier[];
    }
  >();

  for (const candidate of candidates) {
    if (
      candidate.source === targetListing.source &&
      candidate.id === targetListing.id
    ) {
      continue;
    }

    let shared = 0;
    const matchedAttrs = candidate.attributes.map((attr) => {
      const key = `${normalizeSlug(attr.slug)}:${attr.positive ? "+" : "-"}`;
      const isMatch = targetKeys.has(key);
      if (isMatch) shared++;
      return { ...attr, matched: isMatch };
    });

    const matchPercent =
      targetCount > 0 ? Math.round((shared / targetCount) * 100) : 0;

    const clonedListing: RivenListing = {
      ...candidate,
      attributes: matchedAttrs,
      matchPercent,
    };

    const candidateVariant =
      variants && variants.length > 0
        ? detectBaselineVariant(clonedListing, weapon?.rivenType, variants)
        : baselineVariant;

    const mods = evaluateRivenModifiers(
      clonedListing,
      weapon,
      candidateVariant,
      typeof clonedListing.modRank === "number" ? clonedListing.modRank : 8,
      recommendations,
      candidateVariant,
    );
    const overall = evaluateOverallRivenGrade(
      clonedListing,
      recommendations,
      mods,
    );

    gradeByKey.set(`${clonedListing.source}:${clonedListing.id}`, {
      overallGrade: overall.grade,
      overallGradeSummary: overall.summary,
      evaluatedModifiers: mods,
    });
    scoredListings.push(clonedListing);
  }

  const ordered = filterAndSortRivenListingsClient(
    scoredListings,
    sourceTab,
    sortBy,
  );

  return ordered.map((listing) => {
    const info = gradeByKey.get(`${listing.source}:${listing.id}`);
    return {
      listing,
      matchPercent: listing.matchPercent,
      overallGrade: info?.overallGrade ?? "Decent",
      overallGradeSummary: info?.overallGradeSummary ?? "",
      evaluatedModifiers: info?.evaluatedModifiers ?? [],
    };
  });
}
