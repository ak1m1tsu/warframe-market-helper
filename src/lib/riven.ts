import type {
  RivenAttributeMeta,
  RivenListing,
  RivenListingAttr,
  RivenSearchFilter,
  RivenSortBy,
  RivenSource,
  RivenWeapon,
} from "../types/wfm";

export const DEFAULT_RIVEN_FILTER: RivenSearchFilter = {
  positiveStats: [],
  mustHaveNegative: false,
  sources: ["warframe_market", "riven_market"],
  sellerStatus: "all",
  sortBy: "best_match",
};

export type RivenSourceTab = "all" | RivenSource;

export interface RivenFilterChip {
  label: string;
  kind: "weapon" | "positive" | "negative" | "meta";
  required?: boolean;
}

function isAttrAllowedForWeapon(
  attr: RivenAttributeMeta,
  selectedWeapon: RivenWeapon | null | undefined,
): boolean {
  if (!selectedWeapon?.rivenType) return true;
  if (!attr.exclusiveTo || attr.exclusiveTo.length === 0) return true;
  const target = selectedWeapon.rivenType.toLowerCase();
  return attr.exclusiveTo.some((item) => item.toLowerCase() === target);
}

export function getValidPositiveAttributes(
  attributes: RivenAttributeMeta[],
  selectedWeapon: RivenWeapon | null | undefined,
): RivenAttributeMeta[] {
  return attributes
    .filter((attr) => isAttrAllowedForWeapon(attr, selectedWeapon))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getValidNegativeAttributes(
  attributes: RivenAttributeMeta[],
  selectedWeapon: RivenWeapon | null | undefined,
): RivenAttributeMeta[] {
  return attributes
    .filter(
      (attr) =>
        !attr.positiveOnly && isAttrAllowedForWeapon(attr, selectedWeapon),
    )
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function formatRivenAttrValue(
  attr: Pick<RivenListingAttr, "value" | "unit" | "positive">,
): string {
  const { value, unit, positive } = attr;
  if (unit === "multiply") {
    return `x${value.toFixed(2)}`;
  }

  const sign =
    value < 0 || (value === 0 && !positive) ? "-" : "+";
  const abs = Math.abs(value).toFixed(1);

  if (unit === "percent") {
    return `${sign}${abs}%`;
  }
  if (unit === "seconds") {
    return `${sign}${abs}s`;
  }
  return `${sign}${abs}`;
}

function getListingTimestampMs(listing: RivenListing): number {
  const raw = listing.updatedAt ?? listing.createdAt;
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function compareOptionalNumberAsc(
  a: number | undefined,
  b: number | undefined,
): number {
  const aValid = typeof a === "number" && Number.isFinite(a);
  const bValid = typeof b === "number" && Number.isFinite(b);
  if (aValid && bValid) return a - b;
  if (aValid) return -1;
  if (bValid) return 1;
  return 0;
}

function compareOptionalNumberDesc(
  a: number | undefined,
  b: number | undefined,
): number {
  const aValid = typeof a === "number" && Number.isFinite(a);
  const bValid = typeof b === "number" && Number.isFinite(b);
  if (aValid && bValid) return b - a;
  if (aValid) return -1;
  if (bValid) return 1;
  return 0;
}

export function filterAndSortRivenListingsClient(
  listings: RivenListing[],
  sourceTab: RivenSourceTab,
  sortBy: RivenSortBy,
): RivenListing[] {
  const filtered =
    sourceTab === "all"
      ? listings.slice()
      : listings.filter((item) => item.source === sourceTab);

  filtered.sort((a, b) => {
    switch (sortBy) {
      case "price_asc": {
        const p = compareOptionalNumberAsc(a.price, b.price);
        if (p !== 0) return p;
        return b.matchPercent - a.matchPercent;
      }
      case "price_desc": {
        const p = compareOptionalNumberDesc(a.price, b.price);
        if (p !== 0) return p;
        return b.matchPercent - a.matchPercent;
      }
      case "newest": {
        const t = getListingTimestampMs(b) - getListingTimestampMs(a);
        if (t !== 0) return t;
        return b.matchPercent - a.matchPercent;
      }
      case "rerolls_asc": {
        const r = compareOptionalNumberAsc(a.rerolls, b.rerolls);
        if (r !== 0) return r;
        return b.matchPercent - a.matchPercent;
      }
      case "best_match":
      default: {
        if (b.matchPercent !== a.matchPercent) {
          return b.matchPercent - a.matchPercent;
        }
        const p = compareOptionalNumberAsc(a.price, b.price);
        if (p !== 0) return p;
        return compareOptionalNumberAsc(a.rerolls, b.rerolls);
      }
    }
  });

  return filtered;
}

export function summarizeRivenFilter(
  filter: RivenSearchFilter,
  weapons: RivenWeapon[],
  attributes: RivenAttributeMeta[],
): RivenFilterChip[] {
  const chips: RivenFilterChip[] = [];

  if (filter.weaponSlug) {
    const weapon = weapons.find((w) => w.slug === filter.weaponSlug);
    chips.push({
      label: weapon ? weapon.name : filter.weaponSlug,
      kind: "weapon",
    });
  } else {
    chips.push({ label: "Any Weapon", kind: "weapon" });
  }

  for (const stat of filter.positiveStats) {
    const meta = attributes.find((a) => a.slug === stat.slug);
    chips.push({
      label: `+${meta ? meta.name : stat.slug}`,
      kind: "positive",
      required: stat.required,
    });
  }

  if (filter.negativeStat) {
    const meta = attributes.find((a) => a.slug === filter.negativeStat?.slug);
    chips.push({
      label: `-${meta ? meta.name : filter.negativeStat.slug}`,
      kind: "negative",
      required: filter.negativeStat.required,
    });
  } else if (filter.mustHaveNegative) {
    chips.push({ label: "Has Negative", kind: "negative" });
  }

  if (typeof filter.minPrice === "number" && typeof filter.maxPrice === "number") {
    chips.push({
      label: `${filter.minPrice}–${filter.maxPrice}p`,
      kind: "meta",
    });
  } else if (typeof filter.minPrice === "number") {
    chips.push({ label: `≥${filter.minPrice}p`, kind: "meta" });
  } else if (typeof filter.maxPrice === "number") {
    chips.push({ label: `≤${filter.maxPrice}p`, kind: "meta" });
  }

  if (
    typeof filter.minRerolls === "number" &&
    typeof filter.maxRerolls === "number"
  ) {
    chips.push({
      label: `${filter.minRerolls}–${filter.maxRerolls} rolls`,
      kind: "meta",
    });
  } else if (typeof filter.minRerolls === "number") {
    chips.push({ label: `≥${filter.minRerolls} rolls`, kind: "meta" });
  } else if (typeof filter.maxRerolls === "number") {
    chips.push({ label: `≤${filter.maxRerolls} rolls`, kind: "meta" });
  }

  if (typeof filter.minMatchPercent === "number" && filter.minMatchPercent > 0) {
    chips.push({ label: `≥${filter.minMatchPercent}% match`, kind: "meta" });
  }

  if (filter.sellerStatus === "ingame_only") {
    chips.push({ label: "In-Game only", kind: "meta" });
  } else if (filter.sellerStatus === "online_or_ingame") {
    chips.push({ label: "Online / In-Game", kind: "meta" });
  }

  return chips;
}
