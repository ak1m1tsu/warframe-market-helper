import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Search, X } from "lucide-react";
import type {
  RivenAttributeMeta,
  RivenSearchFilter,
  RivenSellerStatusFilter,
  RivenStatFilter,
  RivenWeapon,
} from "../types/wfm";
import {
  getValidNegativeAttributes,
  getValidPositiveAttributes,
} from "../lib/riven";

interface RivenFilterPanelProps {
  filter: RivenSearchFilter;
  weapons: RivenWeapon[];
  attributes: RivenAttributeMeta[];
  onChange: (next: RivenSearchFilter) => void;
  onSearch?: () => void;
  onReset?: () => void;
  searching?: boolean;
  showActions?: boolean;
  compact?: boolean;
}

function parseOptionalInt(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.floor(num);
}

export function RivenFilterPanel({
  filter,
  weapons,
  attributes,
  onChange,
  onSearch,
  onReset,
  searching = false,
  showActions = true,
  compact = false,
}: RivenFilterPanelProps) {
  const [weaponQuery, setWeaponQuery] = useState("");
  const [weaponMenuOpen, setWeaponMenuOpen] = useState(false);
  const weaponBoxRef = useRef<HTMLDivElement | null>(null);

  const selectedWeapon = useMemo(
    () =>
      filter.weaponSlug
        ? weapons.find((w) => w.slug === filter.weaponSlug) ?? null
        : null,
    [filter.weaponSlug, weapons],
  );

  const validPositiveAttrs = useMemo(
    () => getValidPositiveAttributes(attributes, selectedWeapon),
    [attributes, selectedWeapon],
  );

  const validNegativeAttrs = useMemo(
    () => getValidNegativeAttributes(attributes, selectedWeapon),
    [attributes, selectedWeapon],
  );

  const sortedWeapons = useMemo(() => {
    const q = weaponQuery.trim().toLowerCase();
    const list = q
      ? weapons.filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            w.slug.toLowerCase().includes(q) ||
            (w.rivenType ?? "").toLowerCase().includes(q),
        )
      : weapons;
    return list.slice().sort((a, b) => a.name.localeCompare(b.name)).slice(0, 80);
  }, [weapons, weaponQuery]);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        weaponBoxRef.current &&
        !weaponBoxRef.current.contains(event.target as Node)
      ) {
        setWeaponMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Normalize 3 positive slots for UI editing
  const positiveSlots: Array<RivenStatFilter | undefined> = [
    filter.positiveStats[0],
    filter.positiveStats[1],
    filter.positiveStats[2],
  ];

  function handleSelectWeapon(weapon: RivenWeapon | null) {
    setWeaponMenuOpen(false);
    setWeaponQuery("");

    const nextValidPos = new Set(
      getValidPositiveAttributes(attributes, weapon).map((a) => a.slug),
    );
    const nextValidNeg = new Set(
      getValidNegativeAttributes(attributes, weapon).map((a) => a.slug),
    );

    const nextPositive = filter.positiveStats.filter((s) =>
      nextValidPos.has(s.slug),
    );
    const nextNegative =
      filter.negativeStat && nextValidNeg.has(filter.negativeStat.slug)
        ? filter.negativeStat
        : undefined;

    onChange({
      ...filter,
      weaponSlug: weapon ? weapon.slug : undefined,
      positiveStats: nextPositive,
      negativeStat: nextNegative,
    });
  }

  function updatePositiveSlot(slotIndex: number, nextSlug: string) {
    const slots: Array<RivenStatFilter | undefined> = [
      positiveSlots[0],
      positiveSlots[1],
      positiveSlots[2],
    ];
    if (!nextSlug) {
      slots[slotIndex] = undefined;
    } else {
      const prev = slots[slotIndex];
      slots[slotIndex] = {
        slug: nextSlug,
        required: prev && prev.slug === nextSlug ? prev.required : false,
      };
    }
    onChange({
      ...filter,
      positiveStats: slots.filter((s): s is RivenStatFilter => Boolean(s)),
    });
  }

  function togglePositiveRequired(slotIndex: number, required: boolean) {
    const current = positiveSlots[slotIndex];
    if (!current) return;
    const slots: Array<RivenStatFilter | undefined> = [
      positiveSlots[0],
      positiveSlots[1],
      positiveSlots[2],
    ];
    slots[slotIndex] = { ...current, required };
    onChange({
      ...filter,
      positiveStats: slots.filter((s): s is RivenStatFilter => Boolean(s)),
    });
  }

  function updateNegativeSlug(nextSlug: string) {
    if (!nextSlug) {
      onChange({ ...filter, negativeStat: undefined });
      return;
    }
    onChange({
      ...filter,
      negativeStat: {
        slug: nextSlug,
        required:
          filter.negativeStat?.slug === nextSlug
            ? filter.negativeStat.required
            : false,
      },
    });
  }

  function toggleNegativeRequired(required: boolean) {
    if (!filter.negativeStat) return;
    onChange({
      ...filter,
      negativeStat: { ...filter.negativeStat, required },
    });
  }

  function isSlugUsedElsewhere(slug: string, currentSlot: number | "neg"): boolean {
    for (let i = 0; i < 3; i++) {
      if (currentSlot !== i && positiveSlots[i]?.slug === slug) return true;
    }
    if (currentSlot !== "neg" && filter.negativeStat?.slug === slug) return true;
    return false;
  }

  const gapClass = compact ? "space-y-2.5" : "space-y-3.5";

  return (
    <div className={gapClass}>
      {/* Weapon Selector */}
      <div className="space-y-1" ref={weaponBoxRef}>
        <label className="block text-xs font-semibold tracking-wider text-muted uppercase">
          Weapon
        </label>
        <div className="relative">
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center border border-border bg-canvas focus-within:border-cyan"
          >
            <Search className="ml-2.5 h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              type="text"
              value={
                weaponMenuOpen
                  ? weaponQuery
                  : selectedWeapon
                    ? selectedWeapon.name
                    : ""
              }
              onFocus={() => {
                setWeaponMenuOpen(true);
                setWeaponQuery("");
              }}
              onChange={(e) => {
                setWeaponMenuOpen(true);
                setWeaponQuery(e.target.value);
              }}
              placeholder="Any weapon..."
              className="w-full bg-transparent px-2 py-1.5 text-xs text-foreground placeholder-muted outline-none"
            />
            {selectedWeapon && (
              <button
                type="button"
                onClick={() => handleSelectWeapon(null)}
                className="mr-1.5 rounded p-0.5 text-muted hover:bg-elevated hover:text-foreground"
                title="Clear weapon"
                aria-label="Clear weapon"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {selectedWeapon && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
              {selectedWeapon.rivenType && (
                <span className="rounded bg-elevated px-1.5 py-0.5 uppercase">
                  {selectedWeapon.rivenType}
                </span>
              )}
              {typeof selectedWeapon.disposition === "number" && (
                <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-gold">
                  Dispo {selectedWeapon.disposition.toFixed(2)}
                </span>
              )}
            </div>
          )}

          {weaponMenuOpen && (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto border border-border bg-elevated p-1 shadow-xl"
            >
              <button
                type="button"
                onClick={() => handleSelectWeapon(null)}
                className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface ${
                  !filter.weaponSlug
                    ? "font-semibold text-gold"
                    : "text-foreground"
                }`}
              >
                <span>Any weapon</span>
              </button>
              {sortedWeapons.map((weapon) => (
                <button
                  key={weapon.slug}
                  type="button"
                  onClick={() => handleSelectWeapon(weapon)}
                  className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface ${
                    filter.weaponSlug === weapon.slug
                      ? "bg-surface font-semibold text-gold"
                      : "text-foreground"
                  }`}
                >
                  <span className="truncate">{weapon.name}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-[10px] text-muted">
                    {weapon.rivenType && (
                      <span className="uppercase">{weapon.rivenType}</span>
                    )}
                    {typeof weapon.disposition === "number" && (
                      <span className="font-mono text-gold/80">
                        {weapon.disposition.toFixed(2)}
                      </span>
                    )}
                  </span>
                </button>
              ))}
              {sortedWeapons.length === 0 && (
                <div className="px-2 py-2 text-xs text-muted">
                  No matching weapons.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Positive Stats */}
      <div className="space-y-2">
        <div className="text-xs font-semibold tracking-wider text-muted uppercase">
          Positive Stats
        </div>
        {[0, 1, 2].map((idx) => {
          const slot = positiveSlots[idx];
          return (
            <div
              key={idx}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-2 border border-border bg-canvas px-2 py-1.5"
            >
              <span className="w-12 shrink-0 text-[11px] font-medium text-cyan">
                Pos {idx + 1}
              </span>
              <select
                value={slot?.slug ?? ""}
                onChange={(e) => updatePositiveSlot(idx, e.target.value)}
                aria-label={`Positive ${idx + 1}`}
                className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none"
              >
                <option value="" className="bg-surface text-muted">
                  Any / None
                </option>
                {validPositiveAttrs.map((attr) => {
                  const disabled = isSlugUsedElsewhere(attr.slug, idx);
                  return (
                    <option
                      key={attr.slug}
                      value={attr.slug}
                      disabled={disabled}
                      className="bg-surface text-foreground"
                    >
                      {attr.name}
                    </option>
                  );
                })}
              </select>
              <label
                className={`flex shrink-0 items-center gap-1 text-[11px] ${
                  slot ? "cursor-pointer text-foreground" : "text-muted opacity-50"
                }`}
                title="Require this stat on every matching listing"
              >
                <input
                  type="checkbox"
                  disabled={!slot}
                  checked={Boolean(slot?.required)}
                  onChange={(e) => togglePositiveRequired(idx, e.target.checked)}
                  className="h-3.5 w-3.5 accent-cyan"
                />
                Req
              </label>
            </div>
          );
        })}
      </div>

      {/* Negative Stat */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold tracking-wider text-muted uppercase">
          Negative Stat
        </div>
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-2 border border-border bg-canvas px-2 py-1.5"
        >
          <span className="w-12 shrink-0 text-[11px] font-medium text-rose-400">
            Neg
          </span>
          <select
            value={filter.negativeStat?.slug ?? ""}
            onChange={(e) => updateNegativeSlug(e.target.value)}
            aria-label="Negative stat"
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none"
          >
            <option value="" className="bg-surface text-muted">
              Any / None
            </option>
            {validNegativeAttrs.map((attr) => {
              const disabled = isSlugUsedElsewhere(attr.slug, "neg");
              return (
                <option
                  key={attr.slug}
                  value={attr.slug}
                  disabled={disabled}
                  className="bg-surface text-foreground"
                >
                  {attr.name}
                </option>
              );
            })}
          </select>
          <label
            className={`flex shrink-0 items-center gap-1 text-[11px] ${
              filter.negativeStat
                ? "cursor-pointer text-foreground"
                : "text-muted opacity-50"
            }`}
            title="Require this negative stat"
          >
            <input
              type="checkbox"
              disabled={!filter.negativeStat}
              checked={Boolean(filter.negativeStat?.required)}
              onChange={(e) => toggleNegativeRequired(e.target.checked)}
              className="h-3.5 w-3.5 accent-rose-400"
            />
            Req
          </label>
        </div>
        <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-xs text-foreground">
          <input
            type="checkbox"
            checked={filter.mustHaveNegative}
            onChange={(e) =>
              onChange({ ...filter, mustHaveNegative: e.target.checked })
            }
            className="h-3.5 w-3.5 accent-gold"
          />
          Must have a negative
        </label>
      </div>

      {/* Numeric Filters */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
            Price (p)
          </label>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              placeholder="Min"
              value={typeof filter.minPrice === "number" ? filter.minPrice : ""}
              onChange={(e) =>
                onChange({ ...filter, minPrice: parseOptionalInt(e.target.value) })
              }
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas px-2 py-1 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
            />
            <span className="text-xs text-muted">–</span>
            <input
              type="number"
              min={0}
              placeholder="Max"
              value={typeof filter.maxPrice === "number" ? filter.maxPrice : ""}
              onChange={(e) =>
                onChange({ ...filter, maxPrice: parseOptionalInt(e.target.value) })
              }
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas px-2 py-1 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
            Rerolls
          </label>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              placeholder="Min"
              value={
                typeof filter.minRerolls === "number" ? filter.minRerolls : ""
              }
              onChange={(e) =>
                onChange({
                  ...filter,
                  minRerolls: parseOptionalInt(e.target.value),
                })
              }
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas px-2 py-1 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
            />
            <span className="text-xs text-muted">–</span>
            <input
              type="number"
              min={0}
              placeholder="Max"
              value={
                typeof filter.maxRerolls === "number" ? filter.maxRerolls : ""
              }
              onChange={(e) =>
                onChange({
                  ...filter,
                  maxRerolls: parseOptionalInt(e.target.value),
                })
              }
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas px-2 py-1 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
            Min. Match %
          </label>
          <input
            type="number"
            min={0}
            max={100}
            placeholder="0"
            value={
              typeof filter.minMatchPercent === "number"
                ? filter.minMatchPercent
                : ""
            }
            onChange={(e) => {
              const val = parseOptionalInt(e.target.value);
              onChange({
                ...filter,
                minMatchPercent:
                  typeof val === "number" ? Math.min(100, val) : undefined,
              });
            }}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="w-full border border-border bg-canvas px-2 py-1 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
            Seller Status
          </label>
          <select
            value={filter.sellerStatus}
            onChange={(e) =>
              onChange({
                ...filter,
                sellerStatus: e.target.value as RivenSellerStatusFilter,
              })
            }
            style={{ borderRadius: "var(--ui-radius)" }}
            className="w-full border border-border bg-canvas px-2 py-1 text-xs text-foreground outline-none focus:border-cyan"
          >
            <option value="all" className="bg-surface">
              All
            </option>
            <option value="online_or_ingame" className="bg-surface">
              Online / In-Game
            </option>
            <option value="ingame_only" className="bg-surface">
              In-Game only
            </option>
          </select>
        </div>
      </div>

      {showActions && (
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={searching}
            onClick={onSearch}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex flex-1 items-center justify-center gap-1.5 bg-gold px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <Search className={`h-3.5 w-3.5 ${searching ? "animate-pulse" : ""}`} />
            {searching ? "Searching..." : "Search"}
          </button>
          <button
            type="button"
            onClick={onReset}
            disabled={searching}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      )}
    </div>
  );
}
