import { describe, expect, it } from "vitest";
import type {
  RivenAttributeMeta,
  RivenListing,
  RivenSearchFilter,
  RivenWeapon,
} from "../types/wfm";
import {
  DEFAULT_RIVEN_FILTER,
  filterAndSortRivenListingsClient,
  formatRivenAttrValue,
  getValidNegativeAttributes,
  getValidPositiveAttributes,
  summarizeRivenFilter,
} from "./riven";

const SAMPLE_WEAPONS: RivenWeapon[] = [
  {
    id: "w1",
    slug: "torid",
    name: "Torid",
    rivenType: "rifle",
    disposition: 1.3,
  },
  {
    id: "w2",
    slug: "glaive",
    name: "Glaive",
    rivenType: "melee",
    disposition: 1.0,
  },
];

const SAMPLE_ATTRS: RivenAttributeMeta[] = [
  {
    id: "a1",
    slug: "critical_chance",
    name: "Critical Chance",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a2",
    slug: "multishot",
    name: "Multishot",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: ["rifle", "pistol", "shotgun"],
  },
  {
    id: "a3",
    slug: "attack_speed",
    name: "Attack Speed",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: ["melee"],
  },
  {
    id: "a4",
    slug: "toxin_damage",
    name: "Toxin",
    positiveOnly: true,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a5",
    slug: "recoil",
    name: "Weapon Recoil",
    positiveOnly: false,
    positiveIsNegative: true,
    exclusiveTo: ["rifle", "pistol"],
  },
];

function makeListing(overrides: Partial<RivenListing>): RivenListing {
  return {
    id: "l1",
    source: "warframe_market",
    weaponSlug: "torid",
    weaponName: "Torid",
    rivenName: "Torid Sati-visidex",
    isDirectSell: true,
    attributes: [],
    matchPercent: 100,
    sellerName: "TennoA",
    sellerStatus: "ingame",
    listingUrl: "https://warframe.market/auction/l1",
    whisperMessage: "/w TennoA Hi",
    ...overrides,
  };
}

describe("getValidPositiveAttributes & getValidNegativeAttributes", () => {
  it("returns all attributes sorted alphabetically when no weapon is selected", () => {
    const pos = getValidPositiveAttributes(SAMPLE_ATTRS, null);
    expect(pos.map((a) => a.name)).toEqual([
      "Attack Speed",
      "Critical Chance",
      "Multishot",
      "Toxin",
      "Weapon Recoil",
    ]);
  });

  it("filters positive attributes by selected weapon rivenType", () => {
    const pos = getValidPositiveAttributes(SAMPLE_ATTRS, SAMPLE_WEAPONS[0]);
    expect(pos.map((a) => a.slug)).toEqual([
      "critical_chance",
      "multishot",
      "toxin_damage",
      "recoil",
    ]);
  });

  it("filters negative attributes by rivenType and excludes positiveOnly", () => {
    const neg = getValidNegativeAttributes(SAMPLE_ATTRS, SAMPLE_WEAPONS[0]);
    expect(neg.map((a) => a.slug)).toEqual([
      "critical_chance",
      "multishot",
      "recoil",
    ]);

    const meleeNeg = getValidNegativeAttributes(SAMPLE_ATTRS, SAMPLE_WEAPONS[1]);
    expect(meleeNeg.map((a) => a.slug)).toEqual([
      "attack_speed",
      "critical_chance",
    ]);
  });
});

describe("formatRivenAttrValue", () => {
  it("formats multiply unit as xN.NN", () => {
    expect(
      formatRivenAttrValue({ value: 1.45, positive: true, unit: "multiply" }),
    ).toBe("x1.45");
    expect(
      formatRivenAttrValue({ value: 0.72, positive: false, unit: "multiply" }),
    ).toBe("x0.72");
  });

  it("formats percent unit with sign and 1 decimal", () => {
    expect(
      formatRivenAttrValue({ value: 120.54, positive: true, unit: "percent" }),
    ).toBe("+120.5%");
    expect(
      formatRivenAttrValue({ value: -45.2, positive: false, unit: "percent" }),
    ).toBe("-45.2%");
    expect(
      formatRivenAttrValue({ value: 0, positive: true, unit: "percent" }),
    ).toBe("+0.0%");
    expect(
      formatRivenAttrValue({ value: 0, positive: false, unit: "percent" }),
    ).toBe("-0.0%");
  });

  it("preserves sign for positiveIsNegative stats like recoil", () => {
    // Negative value recoil is beneficial (positive: true)
    expect(
      formatRivenAttrValue({ value: -68.4, positive: true, unit: "percent" }),
    ).toBe("-68.4%");
    // Positive value recoil is harmful (positive: false)
    expect(
      formatRivenAttrValue({ value: 52.1, positive: false, unit: "percent" }),
    ).toBe("+52.1%");
  });

  it("formats seconds unit and default unit", () => {
    expect(
      formatRivenAttrValue({ value: 4.5, positive: true, unit: "seconds" }),
    ).toBe("+4.5s");
    expect(
      formatRivenAttrValue({ value: -1.2, positive: false, unit: "seconds" }),
    ).toBe("-1.2s");
    expect(formatRivenAttrValue({ value: 2.7, positive: true })).toBe("+2.7");
    expect(formatRivenAttrValue({ value: -0.9, positive: false })).toBe("-0.9");
  });
});

describe("filterAndSortRivenListingsClient", () => {
  const listings: RivenListing[] = [
    makeListing({
      id: "a",
      source: "warframe_market",
      price: 500,
      matchPercent: 80,
      rerolls: 10,
      updatedAt: "2026-12-01T10:00:00Z",
    }),
    makeListing({
      id: "b",
      source: "riven_market",
      price: 300,
      matchPercent: 100,
      rerolls: 0,
      updatedAt: "2026-12-05T10:00:00Z",
    }),
    makeListing({
      id: "c",
      source: "warframe_market",
      price: undefined,
      matchPercent: 100,
      rerolls: 4,
      updatedAt: "2026-12-03T10:00:00Z",
    }),
  ];

  it("filters by source tab", () => {
    expect(
      filterAndSortRivenListingsClient(listings, "warframe_market", "best_match").map(
        (x) => x.id,
      ),
    ).toEqual(["c", "a"]);
    expect(
      filterAndSortRivenListingsClient(listings, "riven_market", "best_match").map(
        (x) => x.id,
      ),
    ).toEqual(["b"]);
  });

  it("sorts by best_match, price_asc, price_desc, newest, rerolls_asc", () => {
    expect(
      filterAndSortRivenListingsClient(listings, "all", "best_match").map((x) => x.id),
    ).toEqual(["b", "c", "a"]);
    expect(
      filterAndSortRivenListingsClient(listings, "all", "price_asc").map((x) => x.id),
    ).toEqual(["b", "a", "c"]);
    expect(
      filterAndSortRivenListingsClient(listings, "all", "price_desc").map((x) => x.id),
    ).toEqual(["a", "b", "c"]);
    expect(
      filterAndSortRivenListingsClient(listings, "all", "newest").map((x) => x.id),
    ).toEqual(["b", "c", "a"]);
    expect(
      filterAndSortRivenListingsClient(listings, "all", "rerolls_asc").map((x) => x.id),
    ).toEqual(["b", "c", "a"]);
  });
});

describe("summarizeRivenFilter", () => {
  it("produces compact chips including weapon, stats, price, rerolls including 0, and seller status", () => {
    const filter: RivenSearchFilter = {
      ...DEFAULT_RIVEN_FILTER,
      weaponSlug: "torid",
      positiveStats: [
        { slug: "multishot", required: true },
        { slug: "critical_chance", required: false },
      ],
      negativeStat: { slug: "recoil", required: true },
      minPrice: 0,
      maxPrice: 800,
      minRerolls: 0,
      maxRerolls: 10,
      minMatchPercent: 75,
      sellerStatus: "ingame_only",
    };

    const chips = summarizeRivenFilter(filter, SAMPLE_WEAPONS, SAMPLE_ATTRS);
    expect(chips).toEqual([
      { label: "Torid", kind: "weapon" },
      { label: "+Multishot", kind: "positive", required: true },
      { label: "+Critical Chance", kind: "positive", required: false },
      { label: "-Weapon Recoil", kind: "negative", required: true },
      { label: "0–800p", kind: "meta" },
      { label: "0–10 rolls", kind: "meta" },
      { label: "≥75% match", kind: "meta" },
      { label: "In-Game only", kind: "meta" },
    ]);
  });

  it("uses Any Weapon and Has Negative when applicable", () => {
    const chips = summarizeRivenFilter(
      { ...DEFAULT_RIVEN_FILTER, mustHaveNegative: true },
      SAMPLE_WEAPONS,
      SAMPLE_ATTRS,
    );
    expect(chips).toEqual([
      { label: "Any Weapon", kind: "weapon" },
      { label: "Has Negative", kind: "negative" },
    ]);
  });
});
