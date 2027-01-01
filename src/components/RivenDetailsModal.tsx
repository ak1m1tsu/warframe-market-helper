import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Info,
  RefreshCw,
  RotateCcw,
  Star,
  X,
} from "lucide-react";
import type {
  ItemShort,
  RivenAttributeMeta,
  RivenListing,
  RivenSellerStatus,
  RivenSortBy,
  RivenWeapon,
  RivenWeaponDetailsEntry,
} from "../types/wfm";
import * as ipc from "../lib/ipc";
import { formatRivenAttrValue, type RivenSourceTab } from "../lib/riven";
import {
  detectBaselineVariant,
  evaluateOverallRivenGrade,
  evaluateRivenModifiers,
  getRivenDrain,
  resolveWeaponVariants,
  scoreAndFilterSimilarRivens,
  type ModifierTier,
  type RivenOverallGrade,
  type RivenRollLetterGrade,
} from "../lib/rivenDetails";
import { getRivenRecommendations } from "../lib/rivenRecommendations";
import {
  getCachedSimilarRivens,
  setCachedSimilarRivens,
} from "../lib/rivenSimilarCache";
import { ItemImage } from "./ItemImage";

export interface RivenDetailsModalProps {
  open: boolean;
  listing: RivenListing | null;
  weapon?: RivenWeapon | null;
  weaponDetails?: RivenWeaponDetailsEntry | null;
  attributes: RivenAttributeMeta[];
  canGoBack: boolean;
  onBack: () => void;
  onSelectSimilar: (listing: RivenListing) => void;
  onClose: () => void;
  onCopyWhisper: (message: string, sellerName: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

function getGradeBadgeStyle(grade: RivenOverallGrade): {
  bg: string;
  border: string;
  text: string;
  iconBg: string;
} {
  switch (grade) {
    case "Perfect":
      return {
        bg: "bg-purple-500/15",
        border: "border-purple-400/50",
        text: "text-purple-200",
        iconBg: "bg-amber-500/20 text-amber-300 border-amber-400/50",
      };
    case "Great":
      return {
        bg: "bg-cyan/15",
        border: "border-cyan/50",
        text: "text-cyan",
        iconBg: "bg-cyan/20 text-cyan border-cyan/50",
      };
    case "Good":
      return {
        bg: "bg-ingame/15",
        border: "border-ingame/50",
        text: "text-[#86efac]",
        iconBg: "bg-ingame/20 text-[#86efac] border-ingame/50",
      };
    case "Decent":
      return {
        bg: "bg-amber-500/15",
        border: "border-amber-400/40",
        text: "text-amber-200",
        iconBg: "bg-amber-500/20 text-amber-300 border-amber-400/40",
      };
    default:
      return {
        bg: "bg-rose-500/15",
        border: "border-rose-400/40",
        text: "text-rose-200",
        iconBg: "bg-rose-500/20 text-rose-300 border-rose-400/40",
      };
  }
}

function getLetterBadgeClass(grade?: RivenRollLetterGrade): string {
  if (!grade) return "border-border bg-elevated text-muted";
  if (grade === "S" || grade === "A+" || grade === "A" || grade === "A-") {
    return "border-cyan/40 bg-cyan/10 text-cyan";
  }
  if (grade === "B+" || grade === "B" || grade === "B-") {
    return "border-purple-400/40 bg-purple-500/15 text-purple-200";
  }
  return "border-amber-500/40 bg-amber-500/10 text-amber-200";
}

function getTierIconClass(tier: ModifierTier): string {
  switch (tier) {
    case "core":
      return "border-amber-400/60 bg-amber-500/20 text-amber-300";
    case "recommended":
    case "preferred_negative":
      return "border-ingame/60 bg-ingame/20 text-[#86efac]";
    case "harmful_negative":
      return "border-rose-400/60 bg-rose-500/20 text-rose-300";
    default:
      return "border-border bg-elevated text-muted";
  }
}

function getSellerStatusBadge(status: RivenSellerStatus) {
  switch (status) {
    case "ingame":
      return { label: "In-Game", dot: "bg-ingame", text: "text-[#86efac]" };
    case "online":
      return { label: "Online", dot: "bg-online", text: "text-[#fcd34d]" };
    case "offline":
      return { label: "Offline", dot: "bg-invisible", text: "text-muted" };
    default:
      return { label: "Unknown", dot: "bg-invisible/60", text: "text-muted" };
  }
}

function getSourceBadge(source: RivenListing["source"]) {
  if (source === "warframe_market") {
    return {
      label: "warframe.market",
      className: "border-cyan/40 bg-cyan/10 text-cyan",
    };
  }
  return {
    label: "riven.market",
    className: "border-purple-400/40 bg-purple-500/15 text-purple-300",
  };
}

function formatPrice(value?: number): string {
  if (typeof value !== "number") return "Offer";
  return `${value.toLocaleString()}p`;
}

function getAttributeLabel(slug: string, attributes: RivenAttributeMeta[]): string {
  const meta = attributes.find(
    (a) => a.slug.toLowerCase() === slug.toLowerCase(),
  );
  if (meta) return meta.name;
  return slug
    .replace(/_\/_/g, " / ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function RivenDetailsModal({
  open,
  listing,
  weapon,
  weaponDetails,
  attributes,
  canGoBack,
  onBack,
  onSelectSimilar,
  onClose,
  onCopyWhisper,
  onError,
}: RivenDetailsModalProps) {
  const listingRank =
    listing && typeof listing.modRank === "number"
      ? Math.min(8, Math.max(0, Math.round(listing.modRank)))
      : 8;

  const variants = useMemo(
    () => resolveWeaponVariants(weapon, weaponDetails),
    [weapon, weaponDetails],
  );

  const baselineVariant = useMemo(() => {
    if (!listing) return null;
    return detectBaselineVariant(listing, weapon?.rivenType, variants);
  }, [listing, weapon?.rivenType, variants]);

  const [selectedVariantName, setSelectedVariantName] = useState<string>("");
  const [selectedRank, setSelectedRank] = useState<number>(listingRank);
  const [copied, setCopied] = useState(false);

  // Similar rivens state
  const [similarCandidates, setSimilarCandidates] = useState<RivenListing[]>([]);
  const [similarWarnings, setSimilarWarnings] = useState<string[]>([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [similarError, setSimilarError] = useState<string | null>(null);
  const [similarSourceTab, setSimilarSourceTab] = useState<RivenSourceTab>("all");
  const [similarSortBy, setSimilarSortBy] = useState<RivenSortBy>("best_match");
  const [reloadNonce, setReloadNonce] = useState(0);

  // Sync variant & rank when listing or variants change
  useEffect(() => {
    if (!listing) return;
    setSelectedRank(
      typeof listing.modRank === "number"
        ? Math.min(8, Math.max(0, Math.round(listing.modRank)))
        : 8,
    );
    setCopied(false);
  }, [listing?.source, listing?.id, listing?.modRank]);

  useEffect(() => {
    if (baselineVariant) {
      setSelectedVariantName(baselineVariant.name);
    } else if (variants[0]) {
      setSelectedVariantName(variants[0].name);
    } else {
      setSelectedVariantName("");
    }
  }, [listing?.source, listing?.id, baselineVariant?.name, variants.length]);

  // Escape key close
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  // Fetch similar rivens (cached per weaponSlug)
  const weaponSlug = listing?.weaponSlug ?? "";
  useEffect(() => {
    if (!open || !listing || !weaponSlug) return;

    const cached = reloadNonce === 0 ? getCachedSimilarRivens(weaponSlug) : null;
    if (cached) {
      setSimilarCandidates(cached.listings);
      setSimilarWarnings(cached.warnings);
      setSimilarError(null);
      setSimilarLoading(false);
      return;
    }

    let cancelled = false;
    setSimilarLoading(true);
    setSimilarError(null);

    ipc
      .searchRivens({
        weaponSlug,
        positiveStats: [],
        mustHaveNegative: false,
        sources: ["warframe_market", "riven_market"],
        sellerStatus: "all",
        sortBy: "best_match",
      })
      .then((res) => {
        if (cancelled) return;
        setCachedSimilarRivens(weaponSlug, res.listings, res.warnings);
        setSimilarCandidates(res.listings);
        setSimilarWarnings(res.warnings);
      })
      .catch((err) => {
        if (cancelled) return;
        setSimilarError(ipc.formatIpcError(err));
      })
      .finally(() => {
        if (cancelled) return;
        setSimilarLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, weaponSlug, reloadNonce]);

  const selectedVariant = useMemo(() => {
    if (variants.length === 0) return null;
    return (
      variants.find((v) => v.name === selectedVariantName) ??
      baselineVariant ??
      variants[0]
    );
  }, [variants, selectedVariantName, baselineVariant]);

  const recommendations = useMemo(() => {
    if (!listing) {
      return {
        source: "estimated" as const,
        corePositives: [],
        otherPositives: [],
        preferredNegatives: [],
      };
    }
    return getRivenRecommendations(
      listing.weaponSlug,
      weapon?.rivenType,
      weaponDetails?.combatProfile ?? null,
    );
  }, [listing, weapon?.rivenType, weaponDetails?.combatProfile]);

  const evaluatedModifiers = useMemo(() => {
    if (!listing) return [];
    return evaluateRivenModifiers(
      listing,
      weapon,
      selectedVariant,
      selectedRank,
      recommendations,
      baselineVariant,
    );
  }, [
    listing,
    weapon,
    selectedVariant,
    selectedRank,
    recommendations,
    baselineVariant,
  ]);

  const overallEvaluation = useMemo(() => {
    if (!listing) {
      return { grade: "Bad" as const, score: 0, summary: "" };
    }
    return evaluateOverallRivenGrade(
      listing,
      recommendations,
      evaluatedModifiers,
    );
  }, [listing, recommendations, evaluatedModifiers]);

  const allSimilarScored = useMemo(() => {
    if (!listing) return [];
    return scoreAndFilterSimilarRivens(
      listing,
      similarCandidates,
      "all",
      similarSortBy,
      weapon,
      recommendations,
      baselineVariant,
    );
  }, [
    listing,
    similarCandidates,
    similarSortBy,
    weapon,
    recommendations,
    baselineVariant,
  ]);

  const visibleSimilar = useMemo(() => {
    if (!listing) return [];
    return scoreAndFilterSimilarRivens(
      listing,
      similarCandidates,
      similarSourceTab,
      similarSortBy,
      weapon,
      recommendations,
      baselineVariant,
    );
  }, [
    listing,
    similarCandidates,
    similarSourceTab,
    similarSortBy,
    weapon,
    recommendations,
    baselineVariant,
  ]);

  const similarCounts = useMemo(() => {
    let wfm = 0;
    let rm = 0;
    for (const item of allSimilarScored) {
      if (item.listing.source === "warframe_market") wfm++;
      else if (item.listing.source === "riven_market") rm++;
    }
    return { all: allSimilarScored.length, wfm, rm };
  }, [allSimilarScored]);

  if (!open || !listing) return null;

  const gradeStyle = getGradeBadgeStyle(overallEvaluation.grade);
  const statusBadge = getSellerStatusBadge(listing.sellerStatus);
  const sourceBadge = getSourceBadge(listing.source);
  const drain = getRivenDrain(selectedRank);

  const imageItem: ItemShort = {
    id: listing.weaponSlug,
    slug: listing.weaponSlug,
    tags: [],
    i18n: {
      en: {
        name: listing.weaponName,
        thumb: listing.weaponThumb ?? weapon?.thumb,
        icon: weapon?.icon,
      },
    },
  };

  const posAttrSet = new Set(
    listing.attributes.filter((a) => a.positive).map((a) => a.slug.toLowerCase()),
  );
  const negAttrSet = new Set(
    listing.attributes
      .filter((a) => !a.positive)
      .map((a) => a.slug.toLowerCase()),
  );

  async function handleCopyWhisper() {
    if (!listing) return;
    await onCopyWhisper(listing.whisperMessage, listing.sellerName);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function handleOpenUrl(url: string) {
    try {
      await ipc.openExternalUrl(url);
    } catch (err) {
      onError?.(ipc.formatIpcError(err));
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${listing.weaponName} ${listing.rivenName} details`}
    >
      {/* Blurred dark backdrop */}
      <div
        data-testid="riven-details-backdrop"
        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Centered modal panel */}
      <aside
        style={{ borderRadius: "calc(var(--ui-radius) + 3px)" }}
        className="relative z-10 flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden border border-border bg-surface text-foreground shadow-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-canvas/50 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            {canGoBack && (
              <button
                type="button"
                onClick={onBack}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex shrink-0 items-center gap-1 border border-border bg-elevated px-2 py-1 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
                aria-label="Back to previous riven"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            <ItemImage
              item={imageItem}
              alt={listing.weaponName}
              size="sm"
              lazy={false}
            />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <span>{listing.weaponName}</span>
                {selectedVariant && (
                  <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                    Dispo {selectedVariant.disposition.toFixed(2)}
                  </span>
                )}
              </div>
              <h2 className="truncate text-lg font-bold text-foreground">
                {listing.rivenName}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Compact numeric metadata */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-right font-mono text-xs text-muted">
              <span>
                {typeof listing.masteryLevel === "number"
                  ? `MR ${listing.masteryLevel}`
                  : "MR —"}
              </span>
              <span className="inline-flex items-center justify-end gap-1 text-foreground">
                <RotateCcw className="h-3 w-3 text-muted" />
                {typeof listing.rerolls === "number" ? listing.rerolls : "—"}
              </span>
              <span>{`Rank ${selectedRank}/8`}</span>
              <span className="text-foreground">
                {drain} {listing.polarity ? listing.polarity.toUpperCase() : ""}
              </span>
            </div>

            {/* Current Grade Pill */}
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className={`flex items-center gap-2.5 border px-3 py-1.5 ${gradeStyle.bg} ${gradeStyle.border}`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full border ${gradeStyle.iconBg}`}
              >
                <Star className="h-3.5 w-3.5 fill-current" />
              </span>
              <div className="leading-tight">
                <div className="text-[10px] text-muted">Current grade</div>
                <div className={`text-sm font-bold ${gradeStyle.text}`}>
                  {overallEvaluation.grade}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="shrink-0 p-1.5 text-muted transition-colors hover:bg-elevated hover:text-foreground"
              aria-label="Close riven details"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {/* Listing Action Strip */}
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex flex-wrap items-center justify-between gap-3 border border-border bg-canvas/40 px-3.5 py-2.5"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span
                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${sourceBadge.className}`}
              >
                {sourceBadge.label}
              </span>
              <span className="font-mono text-base font-bold text-gold">
                {formatPrice(listing.price)}
              </span>
              {!listing.isDirectSell &&
                (typeof listing.topBid === "number" ||
                  typeof listing.startingPrice === "number" ||
                  typeof listing.buyoutPrice === "number") && (
                  <span className="font-mono text-[11px] text-muted">
                    {typeof listing.topBid === "number"
                      ? `Bid ${listing.topBid}p`
                      : typeof listing.startingPrice === "number"
                        ? `Start ${listing.startingPrice}p`
                        : ""}
                    {typeof listing.buyoutPrice === "number"
                      ? ` · B/O ${listing.buyoutPrice}p`
                      : ""}
                  </span>
                )}
              <span className="text-border">|</span>
              <span className="font-medium text-foreground">
                {listing.sellerName}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-medium ${statusBadge.text}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
                {statusBadge.label}
              </span>
              {typeof listing.sellerReputation === "number" && (
                <span className="font-mono text-[11px] text-muted">
                  ({listing.sellerReputation} rep)
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyWhisper}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  copied
                    ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                    : "border-border bg-elevated text-foreground hover:border-cyan/60 hover:text-cyan"
                }`}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Whisper
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => handleOpenUrl(listing.listingUrl)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-gold/60 hover:text-gold"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Website
              </button>
            </div>

            {listing.note && (
              <div className="w-full border-t border-border/60 pt-2 text-[11px] text-muted">
                {listing.note}
              </div>
            )}
          </div>

          {/* Top Grid: Modifiers + Recommended Attributes */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
            {/* Modifiers Card */}
            <section
              style={{ borderRadius: "var(--ui-radius)" }}
              className="space-y-4 border border-border bg-canvas/35 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Modifiers
                </h3>
                <span
                  className="text-muted"
                  title="Stat ranges use Warframe's exact base value × disposition × layout × rank formula (±10% roll variance). Negative curses grade higher when smaller."
                >
                  <Info className="h-4 w-4" />
                </span>
              </div>

              {/* Variant & Rank selectors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
                <label className="space-y-1">
                  <span className="text-[11px] text-muted">Weapon variant</span>
                  <select
                    aria-label="Weapon variant"
                    value={selectedVariant?.name ?? ""}
                    onChange={(e) => setSelectedVariantName(e.target.value)}
                    disabled={variants.length === 0}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-cyan disabled:opacity-60"
                  >
                    {variants.length === 0 ? (
                      <option value="">{listing.weaponName}</option>
                    ) : (
                      variants.map((v) => (
                        <option key={v.name} value={v.name} className="bg-surface">
                          {v.name} ({v.disposition.toFixed(2)})
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-muted">Rank</span>
                  <select
                    aria-label="Rank"
                    value={selectedRank}
                    onChange={(e) => setSelectedRank(Number(e.target.value))}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((r) => (
                      <option key={r} value={r} className="bg-surface">
                        {r === listingRank ? `${r}, Current` : String(r)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Modifier rows */}
              <div className="space-y-3.5 pt-1">
                {evaluatedModifiers.map((mod, idx) => {
                  const formatted = formatRivenAttrValue({
                    value: mod.scaledValue,
                    unit: mod.attr.unit,
                    positive: mod.attr.positive,
                  });
                  const valueColor = mod.attr.positive
                    ? "text-foreground"
                    : "text-rose-300";
                  const barColor = mod.attr.positive
                    ? "bg-purple-400"
                    : "bg-rose-400";

                  return (
                    <div
                      key={`${mod.attr.slug}-${idx}`}
                      className="space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${getTierIconClass(mod.tier)}`}
                          >
                            <Star className="h-2.5 w-2.5 fill-current" />
                          </span>
                          <span className={`truncate text-xs font-semibold ${valueColor}`}>
                            <span className="font-mono">{formatted}</span>{" "}
                            {mod.attr.name}
                          </span>
                        </div>

                        {mod.hasRange && mod.letterGrade && (
                          <span
                            className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${getLetterBadgeClass(mod.letterGrade)}`}
                          >
                            {mod.letterGrade}
                          </span>
                        )}
                      </div>

                      {mod.hasRange &&
                        typeof mod.minValue === "number" &&
                        typeof mod.maxValue === "number" &&
                        typeof mod.rollPercent === "number" && (
                          <div className="flex items-center gap-2 pl-7">
                            <span className="w-12 font-mono text-[10px] text-muted">
                              {mod.minValue.toFixed(1)}
                            </span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-elevated">
                              <div
                                className={`h-full rounded-full transition-all ${barColor}`}
                                style={{
                                  width: `${Math.max(2, mod.rollPercent)}%`,
                                }}
                              />
                            </div>
                            <span className="w-12 text-right font-mono text-[10px] text-muted">
                              {mod.maxValue.toFixed(1)}
                            </span>
                          </div>
                        )}
                    </div>
                  );
                })}

                {evaluatedModifiers.length === 0 && (
                  <p className="text-xs text-muted">No attributes listed</p>
                )}
              </div>
            </section>

            {/* Recommended Attributes Card */}
            <section
              style={{ borderRadius: "var(--ui-radius)" }}
              className="space-y-4 border border-border bg-canvas/35 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Recommended attributes
                </h3>
                <span className="rounded border border-border bg-elevated px-1.5 py-0.5 text-[10px] font-medium text-muted">
                  {recommendations.source === "curated"
                    ? "Curated"
                    : "Estimated"}
                </span>
              </div>

              {recommendations.corePositives.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-muted">
                    Core positives
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recommendations.corePositives.map((slug) => {
                      const matched = posAttrSet.has(slug.toLowerCase());
                      return (
                        <span
                          key={`core-${slug}`}
                          style={{ borderRadius: "var(--ui-radius)" }}
                          className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium ${
                            matched
                              ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                              : "border-border bg-surface text-foreground/85"
                          }`}
                        >
                          {matched && <Check className="h-3 w-3" />}
                          {getAttributeLabel(slug, attributes)}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted">
                  {recommendations.corePositives.length > 0
                    ? "Other positives"
                    : "Recommended positives"}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recommendations.otherPositives.map((slug) => {
                    const matched = posAttrSet.has(slug.toLowerCase());
                    return (
                      <span
                        key={`pos-${slug}`}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium ${
                          matched
                            ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                            : "border-border bg-surface text-foreground/85"
                        }`}
                      >
                        {matched && <Check className="h-3 w-3" />}
                        {getAttributeLabel(slug, attributes)}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-medium text-muted">
                  Preferred negatives
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recommendations.preferredNegatives.map((slug) => {
                    const matched = negAttrSet.has(slug.toLowerCase());
                    return (
                      <span
                        key={`neg-${slug}`}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium ${
                          matched
                            ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                            : "border-border bg-surface text-muted"
                        }`}
                      >
                        {matched && <Check className="h-3 w-3" />}
                        - {getAttributeLabel(slug, attributes)}
                      </span>
                    );
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Similar Rivens Section */}
          <section
            data-testid="similar-rivens-section"
            style={{ borderRadius: "var(--ui-radius)" }}
            className="space-y-3 border border-border bg-canvas/35 p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Similar rivens
                </h3>
                <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-muted">
                  {similarCounts.all}
                </span>
              </div>
              <span className="text-xs text-muted">
                Compare attributes and asking prices
              </span>
            </div>

            {/* Source filter pills + Order dropdown */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="inline-flex items-center gap-0.5 border border-border bg-surface p-0.5 text-[11px]"
              >
                {(
                  [
                    { id: "all", label: `All (${similarCounts.all})` },
                    {
                      id: "warframe_market",
                      label: `warframe.market (${similarCounts.wfm})`,
                    },
                    {
                      id: "riven_market",
                      label: `riven.market (${similarCounts.rm})`,
                    },
                  ] as Array<{ id: RivenSourceTab; label: string }>
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSimilarSourceTab(pill.id)}
                    className={`rounded px-2 py-1 font-medium transition-colors ${
                      similarSourceTab === pill.id
                        ? "bg-elevated text-gold"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-muted">
                <span>Order</span>
                <select
                  aria-label="Order similar rivens"
                  value={similarSortBy}
                  onChange={(e) =>
                    setSimilarSortBy(e.target.value as RivenSortBy)
                  }
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="border border-border bg-surface px-2 py-1 text-xs text-foreground outline-none focus:border-cyan"
                >
                  <option value="best_match" className="bg-surface">
                    Best match
                  </option>
                  <option value="price_asc" className="bg-surface">
                    Price: Low → High
                  </option>
                  <option value="price_desc" className="bg-surface">
                    Price: High → Low
                  </option>
                  <option value="newest" className="bg-surface">
                    Newest
                  </option>
                  <option value="rerolls_asc" className="bg-surface">
                    Fewest Rerolls
                  </option>
                </select>
              </label>
            </div>

            {/* Warnings */}
            {similarWarnings.length > 0 && (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="space-y-1 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200"
              >
                {similarWarnings.map((w, idx) => (
                  <div key={idx} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Error + Retry */}
            {similarError ? (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex flex-wrap items-center justify-between gap-2 border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-xs text-red-200"
              >
                <span>{similarError}</span>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="flex items-center gap-1 border border-red-400/50 bg-red-500/20 px-2.5 py-1 text-xs font-medium text-red-100 hover:bg-red-500/30"
                >
                  <RefreshCw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            ) : similarLoading ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((n) => (
                  <div
                    key={n}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="h-36 animate-pulse border border-border bg-surface/60"
                  />
                ))}
              </div>
            ) : visibleSimilar.length === 0 ? (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-dashed border-border bg-surface px-4 py-6 text-center text-xs text-muted"
              >
                No similar rivens found for this weapon.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {visibleSimilar.map((item) => {
                  const sim = item.listing;
                  const simSource = getSourceBadge(sim.source);
                  const simGradeStyle = getGradeBadgeStyle(item.overallGrade);
                  return (
                    <article
                      key={`${sim.source}-${sim.id}`}
                      data-testid="similar-riven-card"
                      style={{ borderRadius: "var(--ui-radius)" }}
                      className="flex flex-col gap-2 border border-border bg-surface p-2.5 transition-colors hover:border-cyan/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${simSource.className}`}
                        >
                          {simSource.label}
                        </span>
                        <span className="font-mono text-sm font-bold text-gold">
                          {formatPrice(sim.price)}
                        </span>
                      </div>

                      <ul className="space-y-0.5 text-[11px]">
                        {sim.attributes.map((attr, idx) => (
                          <li
                            key={`${attr.slug}-${idx}`}
                            className={`truncate ${
                              attr.positive
                                ? attr.matched
                                  ? "font-semibold text-cyan"
                                  : "text-foreground/75"
                                : attr.matched
                                  ? "font-semibold text-rose-300"
                                  : "text-rose-400/75"
                            }`}
                          >
                            {attr.positive ? "+" : "-"}
                            {attr.name}
                          </li>
                        ))}
                      </ul>

                      <div className="flex items-center justify-between gap-1 text-[10px]">
                        <span className="font-mono text-muted">
                          {item.matchPercent}% match
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-medium ${simGradeStyle.bg} ${simGradeStyle.border} ${simGradeStyle.text}`}
                        >
                          {item.overallGrade}
                        </span>
                      </div>

                      <div className="mt-auto flex items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => onSelectSimilar(sim)}
                          style={{ borderRadius: "var(--ui-radius)" }}
                          className="flex flex-1 items-center justify-center gap-0.5 border border-border bg-elevated px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
                        >
                          Details
                          <ChevronRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenUrl(sim.listingUrl)}
                          style={{ borderRadius: "var(--ui-radius)" }}
                          className="flex items-center justify-center gap-1 border border-border bg-elevated px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-gold/60 hover:text-gold"
                        >
                          Website
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
