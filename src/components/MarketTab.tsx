import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, RefreshCw, Search, Star, X } from "lucide-react";
import type { ItemShort, OrderType, OrderWithUser } from "../types/wfm";
import {
  filterAndSortOrders,
  getItemName,
  hasItemAmberStars,
  hasItemBulk,
  hasItemCharges,
  hasItemCyanStars,
  hasItemRank,
  hasItemSubtypes,
  isBulkOrder,
  searchItemsCached,
  type BulkFilter,
  type OrderSortField,
  type SortDirection,
  type StatusFilter,
} from "../lib/filters";
import {
  getMarketInitialOrderMode,
  type OrderFormInitialDraft,
} from "../lib/orderForm";
import { ItemImage } from "./ItemImage";
import { OrderList } from "./OrderList";

interface MarketTabProps {
  authenticated: boolean;
  items: ItemShort[];
  itemsLoading: boolean;
  favorites: string[];
  selectedItem: ItemShort | null;
  orders: OrderWithUser[];
  ordersLoading: boolean;
  ordersError: string | null;
  ordersFetchedAt: number | null;
  ordersFromCache: boolean;
  onSelectItem: (item: ItemShort) => void;
  onRefreshCatalog: () => void;
  onToggleFavorite: (slug: string) => void;
  onRefreshOrders: (force?: boolean) => void;
  onCreateOrderForItem: (draft: OrderFormInitialDraft) => void;
  onCopyWhisper: (text: string, traderName: string) => Promise<void>;
}

function formatAge(timestampMs: number, nowMs: number): string {
  const secs = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (secs < 5) return "just now";
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ago`;
}

export function MarketTab({
  authenticated,
  items,
  itemsLoading,
  favorites,
  selectedItem,
  orders,
  ordersLoading,
  ordersError,
  ordersFetchedAt,
  ordersFromCache,
  onSelectItem,
  onRefreshCatalog,
  onToggleFavorite,
  onRefreshOrders,
  onCreateOrderForItem,
  onCopyWhisper,
}: MarketTabProps) {
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>("sell");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ingame");
  const [bulkFilter, setBulkFilter] = useState<BulkFilter>("all");
  const [rankFilter, setRankFilter] = useState<string>("");
  const [chargesFilter, setChargesFilter] = useState<string>("");
  const [subtypeFilter, setSubtypeFilter] = useState<string>("");
  const [amberFilter, setAmberFilter] = useState<string>("");
  const [cyanFilter, setCyanFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState<OrderSortField>("price");
  const [sortDir, setSortDir] = useState<SortDirection>("asc");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const pickerRef = useRef<HTMLDivElement>(null);

  const showRank = hasItemRank(selectedItem);
  const showCharges = hasItemCharges(selectedItem);
  const showSubtypes = hasItemSubtypes(selectedItem);
  const showAmber = hasItemAmberStars(selectedItem);
  const showCyan = hasItemCyanStars(selectedItem);
  const showBulk = hasItemBulk(selectedItem) || orders.some(isBulkOrder);

  useEffect(() => {
    setBulkFilter("all");
    setRankFilter("");
    setChargesFilter("");
    setSubtypeFilter("");
    setAmberFilter("");
    setCyanFilter("");
    if (!hasItemRank(selectedItem) && sortBy === "rank") {
      setSortBy("price");
      setSortDir(orderType === "sell" ? "asc" : "desc");
    }
  }, [selectedItem?.id]);

  useEffect(() => {
    if (!ordersFetchedAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [ordersFetchedAt]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const searchResults = useMemo(
    () => searchItemsCached(items, query, favorites, 30),
    [items, query, favorites],
  );

  const favoriteItems = useMemo(() => {
    const bySlug = new Map(items.map((i) => [i.slug, i]));
    return favorites
      .map((slug) => bySlug.get(slug))
      .filter((i): i is ItemShort => Boolean(i));
  }, [items, favorites]);

  const filteredOrders = useMemo(() => {
    return filterAndSortOrders(orders, {
      orderType,
      statusFilter,
      bulkFilter: showBulk ? bulkFilter : "all",
      rank: showRank && rankFilter !== "" ? Number(rankFilter) : undefined,
      charges: showCharges && chargesFilter !== "" ? Number(chargesFilter) : undefined,
      subtype: showSubtypes && subtypeFilter !== "" ? subtypeFilter : undefined,
      amberStars: showAmber && amberFilter !== "" ? Number(amberFilter) : undefined,
      cyanStars: showCyan && cyanFilter !== "" ? Number(cyanFilter) : undefined,
      sortBy: sortBy === "rank" && !showRank ? "price" : sortBy,
      sortDir,
    });
  }, [
    orders,
    orderType,
    statusFilter,
    bulkFilter,
    showBulk,
    rankFilter,
    chargesFilter,
    subtypeFilter,
    amberFilter,
    cyanFilter,
    showRank,
    showCharges,
    showSubtypes,
    showAmber,
    showCyan,
    sortBy,
    sortDir,
  ]);

  const isSelectedFavorite = selectedItem
    ? favorites.includes(selectedItem.slug)
    : false;

  function chooseItem(item: ItemShort) {
    onSelectItem(item);
    setQuery("");
    setDropdownOpen(false);
  }

  function handleOrderTypeChange(nextType: OrderType) {
    setOrderType(nextType);
    if (sortBy === "price") {
      setSortDir(nextType === "sell" ? "asc" : "desc");
    }
  }

  function handleSortChange(field: OrderSortField) {
    if (sortBy === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      if (field === "price") {
        setSortDir(orderType === "sell" ? "asc" : "desc");
      } else if (field === "status") {
        setSortDir("asc");
      } else {
        setSortDir("desc");
      }
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* Search + Catalog Refresh */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div ref={pickerRef} className="relative min-w-[260px] flex-1">
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-2.5 border border-border bg-surface px-3.5 py-2.5 focus-within:border-cyan"
          >
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder={
                itemsLoading
                  ? "Loading catalog..."
                  : "Search Warframe items (e.g. Rhino Prime Set, Blind Rage)..."
              }
              className="w-full bg-transparent text-sm text-foreground placeholder-muted outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-muted hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {dropdownOpen && (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="absolute right-0 left-0 z-30 mt-1.5 max-h-80 overflow-y-auto border border-border bg-surface shadow-2xl"
            >
              {searchResults.length === 0 ? (
                <div className="px-3.5 py-5 text-center text-sm text-muted">
                  No items match &ldquo;{query}&rdquo;
                </div>
              ) : (
                searchResults.map((item) => {
                  const fav = favorites.includes(item.slug);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => chooseItem(item)}
                      className="flex w-full items-center gap-3 border-b border-border/50 px-3.5 py-2 text-left text-sm transition-colors last:border-b-0 hover:bg-elevated"
                    >
                      <ItemImage item={item} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-foreground">
                          {getItemName(item)}
                        </div>
                        <div className="truncate text-xs text-muted">{item.slug}</div>
                      </div>
                      {fav && (
                        <Star className="h-4 w-4 shrink-0 fill-gold text-gold" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onRefreshCatalog}
          disabled={itemsLoading}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-2 border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
          title="Refresh item catalog from warframe.market"
        >
          <RefreshCw className={`h-4 w-4 ${itemsLoading ? "animate-spin" : ""}`} />
          Refresh Catalog
        </button>
      </div>

      {/* Favorite Chips */}
      {favoriteItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-muted uppercase">
            Favorites:
          </span>
          {favoriteItems.map((fav) => {
            const active = selectedItem?.slug === fav.slug;
            return (
              <button
                key={fav.slug}
                type="button"
                onClick={() => chooseItem(fav)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-gold/70 bg-gold/15 text-gold"
                    : "border-border bg-surface text-foreground/85 hover:border-gold/40 hover:text-foreground"
                }`}
              >
                <Star className="h-3 w-3 fill-gold text-gold" />
                {getItemName(fav)}
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Item Header + Filters */}
      {selectedItem ? (
        <>
          <div
            style={{ borderRadius: "var(--ui-radius)", padding: "var(--ui-card-p)" }}
            className="flex flex-wrap items-center justify-between gap-3 border border-border bg-surface"
          >
            <div className="flex min-w-0 items-center gap-3.5">
              <ItemImage
                item={selectedItem}
                alt={getItemName(selectedItem)}
                size="lg"
                lazy={false}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-semibold text-foreground">
                    {getItemName(selectedItem)}
                  </h2>
                  {selectedItem.vaulted && (
                    <span className="rounded border border-gold/40 bg-gold/10 px-2 py-0.5 text-xs font-medium text-gold">
                      Vaulted
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>{selectedItem.slug}</span>
                  <span>•</span>
                  <span>{filteredOrders.length} orders shown</span>
                  {ordersFetchedAt && (
                    <>
                      <span>•</span>
                      <span
                        className={`rounded border px-1.5 py-0.5 text-xs ${
                          ordersFromCache
                            ? "border-border bg-canvas text-muted"
                            : "border-ingame/40 bg-ingame/10 text-[#86efac]"
                        }`}
                      >
                        {ordersFromCache
                          ? `Cached ${formatAge(ordersFetchedAt, nowMs)}`
                          : `Live ${formatAge(ordersFetchedAt, nowMs)}`}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onCreateOrderForItem({
                    item: selectedItem,
                    mode: getMarketInitialOrderMode(orderType, bulkFilter, showBulk),
                    rank: showRank && rankFilter !== "" ? rankFilter : undefined,
                    charges:
                      showCharges && chargesFilter !== ""
                        ? chargesFilter
                        : undefined,
                    subtype:
                      showSubtypes && subtypeFilter !== ""
                        ? subtypeFilter
                        : undefined,
                    amberStars:
                      showAmber && amberFilter !== "" ? amberFilter : undefined,
                    cyanStars:
                      showCyan && cyanFilter !== "" ? cyanFilter : undefined,
                  })
                }
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors ${
                  authenticated
                    ? "bg-gold font-semibold text-canvas hover:opacity-90"
                    : "border border-border bg-elevated font-medium text-foreground/85 hover:border-gold/60 hover:text-gold"
                }`}
                title={
                  authenticated
                    ? "Create a market order for this item"
                    : "Sign in to create an order"
                }
              >
                <Plus className="h-4 w-4" />
                Create Order
              </button>
              <button
                type="button"
                onClick={() => onToggleFavorite(selectedItem.slug)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isSelectedFavorite
                    ? "border-gold/60 bg-gold/15 text-gold"
                    : "border-border bg-elevated text-foreground/85 hover:text-gold"
                }`}
              >
                <Star
                  className={`h-4 w-4 ${isSelectedFavorite ? "fill-gold" : ""}`}
                />
                {isSelectedFavorite ? "Saved" : "Favorite"}
              </button>
              <button
                type="button"
                onClick={() => onRefreshOrders(true)}
                disabled={ordersLoading}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
                title="Fetch fresh orders bypassing cache"
              >
                <RefreshCw className={`h-4 w-4 ${ordersLoading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Filter & Sort Toolbar */}
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex flex-wrap items-center justify-between gap-2.5 border border-border bg-surface px-3.5 py-2.5"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Order type toggle */}
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex border border-border bg-canvas p-1"
              >
                <button
                  type="button"
                  onClick={() => handleOrderTypeChange("sell")}
                  className={`rounded px-3 py-1 text-xs font-semibold transition-colors ${
                    orderType === "sell"
                      ? "bg-cyan/20 text-cyan"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Sellers
                </button>
                <button
                  type="button"
                  onClick={() => handleOrderTypeChange("buy")}
                  className={`rounded px-3 py-1 text-xs font-semibold transition-colors ${
                    orderType === "buy"
                      ? "bg-ingame/20 text-[#86efac]"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  Buyers
                </button>
              </div>

              {/* Status filter */}
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex border border-border bg-canvas p-1"
              >
                {(
                  [
                    { id: "ingame", label: "In-Game" },
                    { id: "online+", label: "Online+" },
                    { id: "all", label: "All" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStatusFilter(opt.id)}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      statusFilter === opt.id
                        ? "bg-elevated text-foreground"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Dynamic Bulk filter */}
              {showBulk && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  Trade
                  <select
                    value={bulkFilter}
                    onChange={(e) => setBulkFilter(e.target.value as BulkFilter)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    <option value="all">Any</option>
                    <option value="single">Single</option>
                    <option value="bulk">Bulk</option>
                  </select>
                </label>
              )}

              {/* Dynamic Rank filter */}
              {showRank && selectedItem.maxRank != null && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  Rank
                  <select
                    value={rankFilter}
                    onChange={(e) => setRankFilter(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    <option value="">Any</option>
                    {Array.from({ length: selectedItem.maxRank + 1 }).map((_, r) => (
                      <option key={r} value={String(r)}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Dynamic Charges filter */}
              {showCharges && selectedItem.maxCharges != null && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  Charges
                  <select
                    value={chargesFilter}
                    onChange={(e) => setChargesFilter(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    <option value="">Any</option>
                    {Array.from({ length: selectedItem.maxCharges + 1 }).map((_, c) => (
                      <option key={c} value={String(c)}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Dynamic Subtype filter */}
              {showSubtypes && selectedItem.subtypes && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  Subtype
                  <select
                    value={subtypeFilter}
                    onChange={(e) => setSubtypeFilter(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    <option value="">Any</option>
                    {selectedItem.subtypes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {/* Dynamic Amber Stars filter */}
              {showAmber && selectedItem.maxAmberStars != null && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  Amber
                  <select
                    value={amberFilter}
                    onChange={(e) => setAmberFilter(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    <option value="">Any</option>
                    {Array.from({ length: selectedItem.maxAmberStars + 1 }).map(
                      (_, n) => (
                        <option key={n} value={String(n)}>
                          {n}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              )}

              {/* Dynamic Cyan Stars filter */}
              {showCyan && selectedItem.maxCyanStars != null && (
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  Cyan
                  <select
                    value={cyanFilter}
                    onChange={(e) => setCyanFilter(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  >
                    <option value="">Any</option>
                    {Array.from({ length: selectedItem.maxCyanStars + 1 }).map(
                      (_, n) => (
                        <option key={n} value={String(n)}>
                          {n}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              )}
            </div>

            {/* Sort Controls */}
            <div className="flex items-center gap-1.5">
              <label className="flex items-center gap-1.5 text-xs text-muted">
                Sort
                <select
                  value={sortBy === "rank" && !showRank ? "price" : sortBy}
                  onChange={(e) => handleSortChange(e.target.value as OrderSortField)}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="border border-border bg-canvas px-2.5 py-1 text-xs text-foreground outline-none focus:border-cyan"
                >
                  <option value="price">Price</option>
                  <option value="quantity">Quantity</option>
                  <option value="reputation">Reputation</option>
                  <option value="status">Status</option>
                  {showRank && <option value="rank">Rank</option>}
                </select>
              </label>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1 border border-border bg-canvas px-2 py-1 text-xs text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
                title={sortDir === "asc" ? "Ascending" : "Descending"}
                aria-label="Toggle sort direction"
              >
                {sortDir === "asc" ? (
                  <ArrowUp className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {ordersError && (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200"
            >
              {ordersError}
            </div>
          )}

          <OrderList
            orders={filteredOrders}
            itemName={getItemName(selectedItem)}
            loading={ordersLoading}
            onCopyWhisper={onCopyWhisper}
            sortBy={sortBy === "rank" && !showRank ? "price" : sortBy}
            sortDir={sortDir}
            onSortChange={handleSortChange}
            showRankSort={showRank}
            emptyMessage={`No ${orderType === "sell" ? "sellers" : "buyers"} match the current filters.`}
          />
        </>
      ) : (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="border border-dashed border-border bg-surface/50 px-6 py-16 text-center"
        >
          <Search className="mx-auto mb-3 h-7 w-7 text-muted" />
          <p className="text-base font-medium text-foreground">
            Search for an item to browse live orders
          </p>
          <p className="mt-1.5 text-sm text-muted">
            Pick an item above or click a favorite chip to inspect sellers,
            buyers, and copy whispers in one click.
          </p>
        </div>
      )}
    </div>
  );
}
