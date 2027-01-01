import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Crosshair,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import type {
  DiscordConfigView,
  RivenAttributeMeta,
  RivenListing,
  RivenSearchFilter,
  RivenSniperConfig,
  RivenSniperSnapshot,
  RivenSortBy,
  RivenWeapon,
  RivenWeaponDetailsEntry,
} from "../types/wfm";
import * as ipc from "../lib/ipc";
import {
  DEFAULT_RIVEN_FILTER,
  filterAndSortRivenListingsClient,
  type RivenSourceTab,
} from "../lib/riven";
import {
  evaluateRivenListingGrades,
  type RivenListingGradeSummary,
} from "../lib/rivenDetails";
import { RivenFilterPanel } from "./RivenFilterPanel";
import { RivenCard } from "./RivenCard";
import { RivenSniperPanel } from "./RivenSniperPanel";
import { RivenSniperModal } from "./RivenSniperModal";
import { RivenDetailsModal } from "./RivenDetailsModal";

interface RivensTabProps {
  weapons: RivenWeapon[];
  attributes: RivenAttributeMeta[];
  catalogLoading: boolean;
  onRefreshCatalog: () => Promise<void> | void;
  sniperSnapshot: RivenSniperSnapshot;
  onSniperSnapshotChange: (snapshot: RivenSniperSnapshot) => void;
  discordConfig: DiscordConfigView;
  onOpenDiscordSettings: () => void;
  onCopyWhisper: (message: string, sellerName: string) => Promise<void> | void;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

type RivenSubTab = "search" | "sniper";

export function RivensTab({
  weapons,
  attributes,
  catalogLoading,
  onRefreshCatalog,
  sniperSnapshot,
  onSniperSnapshotChange,
  discordConfig,
  onOpenDiscordSettings,
  onCopyWhisper,
  onNotify,
}: RivensTabProps) {
  const [subTab, setSubTab] = useState<RivenSubTab>("search");
  const [filter, setFilter] = useState<RivenSearchFilter>(DEFAULT_RIVEN_FILTER);
  const [sourceTab, setSourceTab] = useState<RivenSourceTab>("all");
  const [sortBy, setSortBy] = useState<RivenSortBy>("best_match");

  const [listings, setListings] = useState<RivenListing[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [totalFetched, setTotalFetched] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Sniper modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<RivenSniperConfig | null>(
    null,
  );
  const [modalSeedFilter, setModalSeedFilter] = useState<
    RivenSearchFilter | undefined
  >(undefined);
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [sniperBusyId, setSniperBusyId] = useState<string | null>(null);

  // Details modal navigation stack & lazy WFCD weapon details cache
  const [detailsStack, setDetailsStack] = useState<RivenListing[]>([]);
  const [weaponDetailsMap, setWeaponDetailsMap] = useState<Record<
    string,
    RivenWeaponDetailsEntry
  > | null>(null);
  const [weaponDetailsLoading, setWeaponDetailsLoading] = useState(false);

  const activeDetailsListing =
    detailsStack.length > 0 ? detailsStack[detailsStack.length - 1] : null;
  const activeDetailsWeapon = useMemo(() => {
    if (!activeDetailsListing) return null;
    const slug = activeDetailsListing.weaponSlug.toLowerCase();
    return (
      weapons.find((w) => w.slug.toLowerCase() === slug) ??
      weapons.find(
        (w) => w.name.toLowerCase() === activeDetailsListing.weaponName.toLowerCase(),
      ) ??
      null
    );
  }, [activeDetailsListing, weapons]);
  const activeWeaponDetails = useMemo(() => {
    if (!activeDetailsListing || !weaponDetailsMap) return null;
    return (
      weaponDetailsMap[activeDetailsListing.weaponSlug.toLowerCase()] ?? null
    );
  }, [activeDetailsListing, weaponDetailsMap]);

  async function ensureWeaponDetailsLoaded(forceRefresh = false) {
    if (weaponDetailsLoading) return;
    if (!forceRefresh && weaponDetailsMap !== null) return;
    setWeaponDetailsLoading(true);
    try {
      const res = await ipc.getRivenWeaponDetails(forceRefresh);
      setWeaponDetailsMap(res.weapons);
      if (res.warning) {
        onNotify(res.warning, "info");
      }
    } catch {
      // Non-fatal: modal falls back to WFM catalog disposition and estimated recs.
    } finally {
      setWeaponDetailsLoading(false);
    }
  }

  function handleOpenDetails(listing: RivenListing) {
    setDetailsStack([listing]);
    void ensureWeaponDetailsLoaded(false);
  }

  function handleSelectSimilar(listing: RivenListing) {
    setDetailsStack((prev) => [...prev, listing]);
  }

  function handleDetailsBack() {
    setDetailsStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }

  function handleCloseDetails() {
    setDetailsStack([]);
  }

  async function handleRefreshCatalogAll() {
    await onRefreshCatalog();
    void ensureWeaponDetailsLoaded(true);
  }

  const activeSniperCount = useMemo(
    () => sniperSnapshot.configs.filter((c) => c.enabled).length,
    [sniperSnapshot.configs],
  );

  const visibleListings = useMemo(
    () => filterAndSortRivenListingsClient(listings, sourceTab, sortBy),
    [listings, sourceTab, sortBy],
  );

  const weaponBySlug = useMemo(() => {
    const map = new Map<string, RivenWeapon>();
    for (const w of weapons) {
      map.set(w.slug.toLowerCase(), w);
    }
    return map;
  }, [weapons]);

  const weaponByName = useMemo(() => {
    const map = new Map<string, RivenWeapon>();
    for (const w of weapons) {
      map.set(w.name.toLowerCase(), w);
    }
    return map;
  }, [weapons]);

  const listingGradesByKey = useMemo(() => {
    const map = new Map<string, RivenListingGradeSummary>();
    for (const listing of visibleListings) {
      const slug = listing.weaponSlug.toLowerCase();
      const weapon =
        weaponBySlug.get(slug) ??
        weaponByName.get(listing.weaponName.toLowerCase()) ??
        null;
      const details = weaponDetailsMap?.[slug] ?? null;
      map.set(
        `${listing.source}-${listing.id}`,
        evaluateRivenListingGrades(listing, weapon, details),
      );
    }
    return map;
  }, [visibleListings, weaponBySlug, weaponByName, weaponDetailsMap]);

  const sourceCounts = useMemo(() => {
    let wfm = 0;
    let rm = 0;
    for (const item of listings) {
      if (item.source === "warframe_market") wfm++;
      else if (item.source === "riven_market") rm++;
    }
    return { all: listings.length, wfm, rm };
  }, [listings]);

  async function handleSearch() {
    setSearching(true);
    setSearchError(null);
    void ensureWeaponDetailsLoaded(false);
    try {
      const res = await ipc.searchRivens({ ...filter, sortBy });
      setListings(res.listings);
      setWarnings(res.warnings);
      setTotalFetched(res.totalFetched);
      setHasSearched(true);
    } catch (err) {
      setSearchError(ipc.formatIpcError(err));
    } finally {
      setSearching(false);
    }
  }

  function handleReset() {
    setFilter({
      ...DEFAULT_RIVEN_FILTER,
      positiveStats: [],
      sources: ["warframe_market", "riven_market"],
    });
    setSourceTab("all");
    setSortBy("best_match");
  }

  function openCreateSniperFromSearch() {
    setEditingConfig(null);
    setModalSeedFilter({ ...filter, sortBy });
    setModalError(null);
    setModalOpen(true);
  }

  function openCreateSniperBlank() {
    setEditingConfig(null);
    setModalSeedFilter(undefined);
    setModalError(null);
    setModalOpen(true);
  }

  function openEditSniper(config: RivenSniperConfig) {
    setEditingConfig(config);
    setModalSeedFilter(undefined);
    setModalError(null);
    setModalOpen(true);
  }

  async function handleSaveSniper(config: RivenSniperConfig) {
    setModalBusy(true);
    setModalError(null);
    try {
      const updated = await ipc.saveRivenSniper(config);
      onSniperSnapshotChange(updated);
      setModalOpen(false);
      setSubTab("sniper");
      onNotify(`Saved sniper "${config.name}".`, "success");
    } catch (err) {
      setModalError(ipc.formatIpcError(err));
    } finally {
      setModalBusy(false);
    }
  }

  async function handleToggleSniper(id: string, enabled: boolean) {
    setSniperBusyId(id);
    try {
      const updated = await ipc.toggleRivenSniper(id, enabled);
      onSniperSnapshotChange(updated);
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    } finally {
      setSniperBusyId(null);
    }
  }

  async function handleScanNow(id: string) {
    setSniperBusyId(id);
    try {
      const updated = await ipc.scanRivenSniperNow(id);
      onSniperSnapshotChange(updated);
      onNotify("Sniper scan triggered.", "info");
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    } finally {
      setSniperBusyId(null);
    }
  }

  async function handleDeleteSniper(id: string) {
    setSniperBusyId(id);
    try {
      const updated = await ipc.deleteRivenSniper(id);
      onSniperSnapshotChange(updated);
      onNotify("Sniper deleted.", "info");
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    } finally {
      setSniperBusyId(null);
    }
  }

  async function handleClearHits() {
    try {
      const updated = await ipc.clearRivenSniperHits();
      onSniperSnapshotChange(updated);
      onNotify("Cleared sniper hits history.", "info");
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    }
  }

  return (
    <div className="space-y-4">
      {/* Sub-tab header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="inline-flex items-center gap-1 border border-border bg-surface p-1"
        >
          <button
            type="button"
            onClick={() => setSubTab("search")}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === "search"
                ? "bg-elevated text-gold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Search
          </button>
          <button
            type="button"
            onClick={() => setSubTab("sniper")}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === "sniper"
                ? "bg-elevated text-gold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            Sniper
            {activeSniperCount > 0 && (
              <span className="rounded-full bg-ingame/20 px-1.5 py-0 font-mono text-[10px] font-semibold text-[#86efac]">
                {activeSniperCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          disabled={catalogLoading}
          onClick={handleRefreshCatalogAll}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1.5 border border-border bg-surface px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:border-cyan/60 hover:text-foreground disabled:opacity-50"
          title="Refresh Riven weapon & attribute catalog"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${catalogLoading ? "animate-spin" : ""}`}
          />
          {catalogLoading
            ? "Loading catalog..."
            : `Catalog (${weapons.length} weapons)`}
        </button>
      </div>

      {subTab === "sniper" ? (
        <RivenSniperPanel
          snapshot={sniperSnapshot}
          weapons={weapons}
          attributes={attributes}
          discordConfig={discordConfig}
          busyId={sniperBusyId}
          onCreateClick={openCreateSniperBlank}
          onEditClick={openEditSniper}
          onToggleEnabled={handleToggleSniper}
          onScanNow={handleScanNow}
          onDelete={handleDeleteSniper}
          onClearHits={handleClearHits}
          onOpenDiscordSettings={onOpenDiscordSettings}
          onCopyWhisper={onCopyWhisper}
          onOpenDetails={handleOpenDetails}
          onNotify={onNotify}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[300px_1fr]">
          {/* Left Filter Sidebar */}
          <aside
            style={{ borderRadius: "var(--ui-radius)" }}
            className="h-fit border border-border bg-surface p-3.5"
          >
            <RivenFilterPanel
              filter={filter}
              weapons={weapons}
              attributes={attributes}
              onChange={setFilter}
              onSearch={handleSearch}
              onReset={handleReset}
              searching={searching}
              showActions
            />
          </aside>

          {/* Right Results Panel */}
          <section className="min-w-0 space-y-3">
            {/* Toolbar */}
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex flex-wrap items-center justify-between gap-2.5 border border-border bg-surface px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-muted">
                  {hasSearched
                    ? `${visibleListings.length} shown (${totalFetched} fetched)`
                    : "Set filters & search"}
                </span>

                <div
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="inline-flex items-center gap-0.5 border border-border bg-canvas p-0.5 text-[11px]"
                >
                  {(
                    [
                      { id: "all", label: `All (${sourceCounts.all})` },
                      {
                        id: "warframe_market",
                        label: `warframe.market (${sourceCounts.wfm})`,
                      },
                      {
                        id: "riven_market",
                        label: `riven.market (${sourceCounts.rm})`,
                      },
                    ] as Array<{ id: RivenSourceTab; label: string }>
                  ).map((pill) => (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setSourceTab(pill.id)}
                      className={`rounded px-2 py-1 font-medium transition-colors ${
                        sourceTab === pill.id
                          ? "bg-elevated text-gold"
                          : "text-muted hover:text-foreground"
                      }`}
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as RivenSortBy)}
                  aria-label="Sort results"
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="border border-border bg-canvas px-2 py-1 text-xs text-foreground outline-none focus:border-cyan"
                >
                  <option value="best_match" className="bg-surface">
                    Best Match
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

                <button
                  type="button"
                  onClick={openCreateSniperFromSearch}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="flex items-center gap-1.5 border border-gold/50 bg-gold/15 px-2.5 py-1 text-xs font-medium text-gold transition-colors hover:bg-gold/25"
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Save as Sniper
                </button>
              </div>
            </div>

            {/* Warnings */}
            {warnings.length > 0 && (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="space-y-1 border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              >
                {warnings.map((w, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Error */}
            {searchError && (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
              >
                {searchError}
              </div>
            )}

            {/* Listings Grid */}
            {searching ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="h-48 animate-pulse border border-border bg-surface/60"
                  />
                ))}
              </div>
            ) : visibleListings.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {visibleListings.map((listing) => {
                  const key = `${listing.source}-${listing.id}`;
                  const grade = listingGradesByKey.get(key);
                  return (
                    <RivenCard
                      key={key}
                      listing={listing}
                      overallGrade={grade?.overall.grade}
                      overallGradeSummary={grade?.overall.summary}
                      evaluatedModifiers={grade?.modifiers}
                      onCopyWhisper={onCopyWhisper}
                      onOpenDetails={handleOpenDetails}
                      onError={(msg) => onNotify(msg, "error")}
                    />
                  );
                })}
              </div>
            ) : hasSearched ? (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex flex-col items-center justify-center gap-2 border border-dashed border-border bg-surface px-6 py-12 text-center"
              >
                <Sparkles className="h-7 w-7 text-muted" />
                <p className="text-sm font-medium text-foreground">
                  No matching Riven listings found
                </p>
                <p className="max-w-sm text-xs text-muted">
                  Try relaxing required stats, lowering Min. Match %, or
                  expanding your price and reroll range.
                </p>
              </div>
            ) : (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex flex-col items-center justify-center gap-2 border border-dashed border-border bg-surface px-6 py-12 text-center"
              >
                <Search className="h-7 w-7 text-muted" />
                <p className="text-sm font-medium text-foreground">
                  Search warframe.market &amp; riven.market
                </p>
                <p className="max-w-sm text-xs text-muted">
                  Pick a weapon and desired stats on the left, then click Search
                  to compare listings from both platforms side by side.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      <RivenSniperModal
        open={modalOpen}
        initialConfig={editingConfig}
        initialFilter={modalSeedFilter}
        weapons={weapons}
        attributes={attributes}
        busy={modalBusy}
        error={modalError}
        onClose={() => !modalBusy && setModalOpen(false)}
        onSave={handleSaveSniper}
      />

      <RivenDetailsModal
        open={activeDetailsListing !== null}
        listing={activeDetailsListing}
        weapon={activeDetailsWeapon}
        weaponDetails={activeWeaponDetails}
        attributes={attributes}
        canGoBack={detailsStack.length > 1}
        onBack={handleDetailsBack}
        onSelectSimilar={handleSelectSimilar}
        onClose={handleCloseDetails}
        onCopyWhisper={onCopyWhisper}
        onError={(msg) => onNotify(msg, "error")}
      />
    </div>
  );
}
