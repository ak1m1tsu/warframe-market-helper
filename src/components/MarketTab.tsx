import { useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search, Star, X } from "lucide-react";
import type { ItemShort, OrderType, OrderWithUser } from "../types/wfm";
import {
  filterAndSortOrders,
  getItemName,
  getItemThumbUrl,
  searchItems,
  type StatusFilter,
} from "../lib/filters";
import { OrderList } from "./OrderList";

interface MarketTabProps {
  items: ItemShort[];
  itemsLoading: boolean;
  favorites: string[];
  selectedItem: ItemShort | null;
  orders: OrderWithUser[];
  ordersLoading: boolean;
  ordersError: string | null;
  onSelectItem: (item: ItemShort) => void;
  onRefreshCatalog: () => void;
  onToggleFavorite: (slug: string) => void;
  onRefreshOrders: () => void;
  onCopyWhisper: (text: string, traderName: string) => Promise<void>;
}

export function MarketTab({
  items,
  itemsLoading,
  favorites,
  selectedItem,
  orders,
  ordersLoading,
  ordersError,
  onSelectItem,
  onRefreshCatalog,
  onToggleFavorite,
  onRefreshOrders,
  onCopyWhisper,
}: MarketTabProps) {
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>("sell");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ingame");
  const [rankFilter, setRankFilter] = useState<string>("");
  const [subtypeFilter, setSubtypeFilter] = useState<string>("");
  const [amberFilter, setAmberFilter] = useState<string>("");
  const [cyanFilter, setCyanFilter] = useState<string>("");
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRankFilter("");
    setSubtypeFilter("");
    setAmberFilter("");
    setCyanFilter("");
  }, [selectedItem?.id]);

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
    () => searchItems(items, query, favorites, 30),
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
      rank: rankFilter !== "" ? Number(rankFilter) : undefined,
      subtype: subtypeFilter !== "" ? subtypeFilter : undefined,
      amberStars: amberFilter !== "" ? Number(amberFilter) : undefined,
      cyanStars: cyanFilter !== "" ? Number(cyanFilter) : undefined,
    });
  }, [orders, orderType, statusFilter, rankFilter, subtypeFilter, amberFilter, cyanFilter]);

  const isSelectedFavorite = selectedItem
    ? favorites.includes(selectedItem.slug)
    : false;
  const selectedThumb = getItemThumbUrl(selectedItem ?? undefined);

  function chooseItem(item: ItemShort) {
    onSelectItem(item);
    setQuery("");
    setDropdownOpen(false);
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Search + Catalog Refresh */}
      <div className="flex flex-wrap items-center gap-2">
        <div ref={pickerRef} className="relative min-w-[260px] flex-1">
          <div className="flex items-center gap-2 rounded-lg border border-[#263147] bg-[#121826] px-3 py-2 focus-within:border-[#38bdf8]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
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
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-slate-400 hover:text-slate-200"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {dropdownOpen && (
            <div className="absolute right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-[#263147] bg-[#121826] shadow-2xl">
              {searchResults.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-400">
                  No items match &ldquo;{query}&rdquo;
                </div>
              ) : (
                searchResults.map((item) => {
                  const thumb = getItemThumbUrl(item);
                  const fav = favorites.includes(item.slug);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => chooseItem(item)}
                      className="flex w-full items-center gap-2.5 border-b border-[#263147]/50 px-3 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-[#1a2335]"
                    >
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded border border-[#263147] bg-[#0b0f17]">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt=""
                            loading="lazy"
                            className="h-6 w-6 object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-slate-500">?</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-slate-100">
                          {getItemName(item)}
                        </div>
                        <div className="truncate text-[10px] text-slate-500">
                          {item.slug}
                        </div>
                      </div>
                      {fav && (
                        <Star className="h-3.5 w-3.5 shrink-0 fill-[#d4af37] text-[#d4af37]" />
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
          className="flex items-center gap-1.5 rounded-lg border border-[#263147] bg-[#121826] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-[#38bdf8]/50 hover:text-[#38bdf8] disabled:opacity-50"
          title="Refresh item catalog from warframe.market"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${itemsLoading ? "animate-spin" : ""}`} />
          Refresh Catalog
        </button>
      </div>

      {/* Favorite Chips */}
      {favoriteItems.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            Favorites:
          </span>
          {favoriteItems.map((fav) => {
            const active = selectedItem?.slug === fav.slug;
            return (
              <button
                key={fav.slug}
                type="button"
                onClick={() => chooseItem(fav)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-[#d4af37]/70 bg-[#d4af37]/15 text-[#d4af37]"
                    : "border-[#263147] bg-[#121826] text-slate-300 hover:border-[#d4af37]/40 hover:text-slate-100"
                }`}
              >
                <Star className="h-2.5 w-2.5 fill-[#d4af37] text-[#d4af37]" />
                {getItemName(fav)}
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Item Header + Filters */}
      {selectedItem ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#263147] bg-[#121826] px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#263147] bg-[#0b0f17]">
                {selectedThumb ? (
                  <img
                    src={selectedThumb}
                    alt={getItemName(selectedItem)}
                    className="h-10 w-10 object-contain"
                  />
                ) : (
                  <span className="text-xs text-slate-500">N/A</span>
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-semibold text-slate-100">
                    {getItemName(selectedItem)}
                  </h2>
                  {selectedItem.vaulted && (
                    <span className="rounded border border-[#d4af37]/40 bg-[#d4af37]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#d4af37]">
                      Vaulted
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                  <span>{selectedItem.slug}</span>
                  <span>•</span>
                  <span>{filteredOrders.length} orders shown</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleFavorite(selectedItem.slug)}
                className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isSelectedFavorite
                    ? "border-[#d4af37]/60 bg-[#d4af37]/15 text-[#d4af37]"
                    : "border-[#263147] bg-[#1a2335] text-slate-300 hover:text-[#d4af37]"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${isSelectedFavorite ? "fill-[#d4af37]" : ""}`}
                />
                {isSelectedFavorite ? "Saved" : "Favorite"}
              </button>
              <button
                type="button"
                onClick={onRefreshOrders}
                disabled={ordersLoading}
                className="flex items-center gap-1 rounded-md border border-[#263147] bg-[#1a2335] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#38bdf8]/50 hover:text-[#38bdf8] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${ordersLoading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* Filter Toolbar */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#263147] bg-[#121826] px-3 py-2">
            {/* Order type toggle */}
            <div className="flex rounded-md border border-[#263147] bg-[#0b0f17] p-0.5">
              <button
                type="button"
                onClick={() => setOrderType("sell")}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  orderType === "sell"
                    ? "bg-[#38bdf8]/20 text-[#38bdf8]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Sellers
              </button>
              <button
                type="button"
                onClick={() => setOrderType("buy")}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  orderType === "buy"
                    ? "bg-[#22c55e]/20 text-[#86efac]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Buyers
              </button>
            </div>

            {/* Status filter */}
            <div className="flex rounded-md border border-[#263147] bg-[#0b0f17] p-0.5">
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
                  className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                    statusFilter === opt.id
                      ? "bg-[#1a2335] text-slate-100"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Dynamic Rank filter */}
            {selectedItem.maxRank !== undefined && (
              <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                Rank
                <select
                  value={rankFilter}
                  onChange={(e) => setRankFilter(e.target.value)}
                  className="rounded border border-[#263147] bg-[#0b0f17] px-2 py-1 text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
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

            {/* Dynamic Subtype filter */}
            {selectedItem.subtypes && selectedItem.subtypes.length > 0 && (
              <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                Subtype
                <select
                  value={subtypeFilter}
                  onChange={(e) => setSubtypeFilter(e.target.value)}
                  className="rounded border border-[#263147] bg-[#0b0f17] px-2 py-1 text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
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
            {selectedItem.maxAmberStars !== undefined &&
              selectedItem.maxAmberStars > 0 && (
                <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  Amber
                  <select
                    value={amberFilter}
                    onChange={(e) => setAmberFilter(e.target.value)}
                    className="rounded border border-[#263147] bg-[#0b0f17] px-2 py-1 text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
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
            {selectedItem.maxCyanStars !== undefined &&
              selectedItem.maxCyanStars > 0 && (
                <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  Cyan
                  <select
                    value={cyanFilter}
                    onChange={(e) => setCyanFilter(e.target.value)}
                    className="rounded border border-[#263147] bg-[#0b0f17] px-2 py-1 text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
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

          {ordersError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {ordersError}
            </div>
          )}

          <OrderList
            orders={filteredOrders}
            itemName={getItemName(selectedItem)}
            loading={ordersLoading}
            onCopyWhisper={onCopyWhisper}
            emptyMessage={`No ${orderType === "sell" ? "sellers" : "buyers"} match the current filters.`}
          />
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-[#263147] bg-[#121826]/50 px-6 py-16 text-center">
          <Search className="mx-auto mb-2 h-6 w-6 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">
            Search for an item to browse live orders
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Pick an item above or click a favorite chip to inspect sellers,
            buyers, and copy whispers in one click.
          </p>
        </div>
      )}
    </div>
  );
}
