import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Loader2, Search, SearchCheck, X } from "lucide-react";
import type { CreateOrderRequest, ItemShort, OrderWithUser } from "../types/wfm";
import { formatIpcError } from "../lib/ipc";
import {
  getItemName,
  hasItemAmberStars,
  hasItemBulk,
  hasItemCharges,
  hasItemCyanStars,
  hasItemRank,
  hasItemSubtypes,
  searchItemsCached,
} from "../lib/filters";
import {
  buildInitialOrderFormState,
  getBulkPreview,
  getOrderSubmitLabel,
  getOrderTypeFromMode,
  isBulkOrderMode,
  ORDER_MAX_PER_TRADE,
  ORDER_MAX_PLATINUM,
  ORDER_MAX_QUANTITY,
  parseWholeNumber,
  validateAndBuildCreateOrderRequest,
  type OrderFormInitialDraft,
  type OrderFormMode,
} from "../lib/orderForm";
import { ItemImage } from "./ItemImage";
import { MarketComparePanel, type CompareTarget } from "./MarketComparePanel";

export interface LoadedItemOrders {
  orders: OrderWithUser[];
  fetchedAt: number;
  fromCache: boolean;
}

interface OrderFormModalProps {
  open: boolean;
  items: ItemShort[];
  favorites: string[];
  busy: boolean;
  error: string | null;
  initialDraft?: OrderFormInitialDraft | null;
  currentUserId?: string | null;
  onLoadItemOrders?: (
    slug: string,
    forceRefresh?: boolean,
  ) => Promise<LoadedItemOrders>;
  onCopyWhisper?: (text: string, traderName: string) => Promise<void>;
  onClose: () => void;
  onSubmit: (req: CreateOrderRequest) => Promise<void>;
}

export function OrderFormModal({
  open,
  items,
  favorites,
  busy,
  error,
  initialDraft,
  currentUserId = null,
  onLoadItemOrders,
  onCopyWhisper,
  onClose,
  onSubmit,
}: OrderFormModalProps) {
  const [query, setQuery] = useState("");
  const [selectedItem, setSelectedItem] = useState<ItemShort | null>(null);
  const [mode, setMode] = useState<OrderFormMode>("sell");
  const [platinum, setPlatinum] = useState("10");
  const [quantity, setQuantity] = useState("1");
  const [perTrade, setPerTrade] = useState("2");
  const [visible, setVisible] = useState(true);
  const [rank, setRank] = useState("0");
  const [charges, setCharges] = useState("0");
  const [subtype, setSubtype] = useState("");
  const [amberStars, setAmberStars] = useState("0");
  const [cyanStars, setCyanStars] = useState("0");
  const [validationError, setValidationError] = useState<string | null>(null);

  const [showPrices, setShowPrices] = useState(true);
  const [compareOrders, setCompareOrders] = useState<OrderWithUser[]>([]);
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareFetchedAt, setCompareFetchedAt] = useState<number | null>(null);
  const [compareFromCache, setCompareFromCache] = useState(false);
  const fetchSeqRef = useRef(0);

  const loadPrices = useCallback(
    async (slug: string, forceRefresh: boolean) => {
      if (!onLoadItemOrders) return;
      const seq = ++fetchSeqRef.current;
      setCompareLoading(true);
      setCompareError(null);
      try {
        const res = await onLoadItemOrders(slug, forceRefresh);
        if (seq !== fetchSeqRef.current) return;
        setCompareOrders(res.orders);
        setCompareFetchedAt(res.fetchedAt);
        setCompareFromCache(res.fromCache);
      } catch (err) {
        if (seq !== fetchSeqRef.current) return;
        const msg = formatIpcError(err);
        setCompareError(msg || (err instanceof Error ? err.message : String(err)));
        setCompareOrders([]);
        setCompareFetchedAt(null);
        setCompareFromCache(false);
      } finally {
        if (seq === fetchSeqRef.current) {
          setCompareLoading(false);
        }
      }
    },
    [onLoadItemOrders],
  );

  useEffect(() => {
    if (!open) return;
    const defaults = buildInitialOrderFormState(initialDraft);
    setQuery("");
    setSelectedItem(defaults.selectedItem);
    setMode(defaults.mode);
    setPlatinum(defaults.platinum);
    setQuantity(defaults.quantity);
    setPerTrade(defaults.perTrade);
    setVisible(defaults.visible);
    setRank(defaults.rank);
    setCharges(defaults.charges);
    setSubtype(defaults.subtype);
    setAmberStars(defaults.amberStars);
    setCyanStars(defaults.cyanStars);
    setValidationError(null);
    setShowPrices(true);
    fetchSeqRef.current += 1;
    setCompareOrders([]);
    setCompareLoading(false);
    setCompareError(null);
    setCompareFetchedAt(null);
    setCompareFromCache(false);
  }, [open, initialDraft]);

  useEffect(() => {
    if (!open || !selectedItem || !onLoadItemOrders) {
      fetchSeqRef.current += 1;
      setCompareOrders([]);
      setCompareLoading(false);
      setCompareError(null);
      setCompareFetchedAt(null);
      setCompareFromCache(false);
      return;
    }
    if (showPrices) {
      void loadPrices(selectedItem.slug, false);
    }
  }, [open, selectedItem?.slug, showPrices, onLoadItemOrders, loadPrices]);

  const matches = useMemo(
    () => searchItemsCached(items, query, favorites, 12),
    [items, query, favorites],
  );

  if (!open) return null;

  const displayError = validationError ?? error;
  const showRank = hasItemRank(selectedItem);
  const showCharges = hasItemCharges(selectedItem);
  const showSubtypes = hasItemSubtypes(selectedItem);
  const showAmber = hasItemAmberStars(selectedItem);
  const showCyan = hasItemCyanStars(selectedItem);
  const bulkSupported = !selectedItem || hasItemBulk(selectedItem);
  const isBulk = isBulkOrderMode(mode);
  const parsedPlat = parseWholeNumber(platinum);
  const parsedPerTrade = parseWholeNumber(perTrade);
  const validPerTrade =
    parsedPerTrade !== null && parsedPerTrade >= 2 && parsedPerTrade <= ORDER_MAX_PER_TRADE
      ? parsedPerTrade
      : 2;
  const bulkPreview = isBulk ? getBulkPreview(platinum, quantity, perTrade) : null;
  const orderType = getOrderTypeFromMode(mode);
  const orderTypeLabel = orderType === "sell" ? "Sell" : "Buy";
  const canTogglePrices = Boolean(selectedItem && onLoadItemOrders);
  const isPricesPaneOpen = Boolean(canTogglePrices && showPrices);

  const compareTarget: CompareTarget = {
    orderType,
    platinum: parsedPlat !== null && parsedPlat >= 1 ? parsedPlat : null,
    perTrade: isBulk ? validPerTrade : 1,
    rank: showRank ? (parseWholeNumber(rank) ?? undefined) : undefined,
    charges: showCharges ? (parseWholeNumber(charges) ?? undefined) : undefined,
    subtype:
      showSubtypes && subtype.trim().length > 0 ? subtype.trim() : undefined,
    amberStars: showAmber ? (parseWholeNumber(amberStars) ?? undefined) : undefined,
    cyanStars: showCyan ? (parseWholeNumber(cyanStars) ?? undefined) : undefined,
  };

  function handleModeChange(nextMode: OrderFormMode) {
    if (isBulkOrderMode(nextMode) && !bulkSupported) {
      return;
    }
    setMode(nextMode);
    setValidationError(null);

    if (isBulkOrderMode(nextMode) && !isBulkOrderMode(mode)) {
      const currentPer = parseWholeNumber(perTrade);
      const nextPerNum =
        currentPer !== null && currentPer >= 2 && currentPer <= ORDER_MAX_PER_TRADE
          ? currentPer
          : 2;
      if (currentPer === null || currentPer < 2 || currentPer > ORDER_MAX_PER_TRADE) {
        setPerTrade(String(nextPerNum));
      }
      const currentQty = parseWholeNumber(quantity);
      if (currentQty === null || currentQty < nextPerNum) {
        setQuantity(String(nextPerNum));
      }
    }
  }

  function handleSelectItem(item: ItemShort) {
    setSelectedItem(item);
    setQuery("");
    if (!hasItemBulk(item) && isBulkOrderMode(mode)) {
      setMode(getOrderTypeFromMode(mode));
    }
    setRank("0");
    setCharges("0");
    setSubtype(item.subtypes?.[0] ?? "");
    setAmberStars("0");
    setCyanStars("0");
    setValidationError(null);
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setValidationError(null);

    const result = validateAndBuildCreateOrderRequest({
      selectedItem,
      mode,
      platinum,
      quantity,
      perTrade,
      visible,
      rank,
      charges,
      subtype,
      amberStars,
      cyanStars,
    });

    if (!result.ok) {
      setValidationError(result.error);
      return;
    }

    await onSubmit(result.request);
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Create new order"
    >
      <div
        style={{ borderRadius: "var(--ui-radius)" }}
        className={`flex max-h-[90vh] w-full flex-col border border-border bg-surface shadow-2xl ${
          isPricesPaneOpen ? "max-w-4xl" : "max-w-md"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-foreground">
            New Market Order
          </h2>
          <div className="flex items-center gap-2">
            {canTogglePrices && (
              <button
                type="button"
                onClick={() => setShowPrices((v) => !v)}
                aria-pressed={showPrices}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                  showPrices
                    ? "border-cyan/50 bg-cyan/15 text-cyan"
                    : "border-border bg-canvas text-muted hover:border-cyan/40 hover:text-foreground"
                }`}
              >
                <SearchCheck className="h-3.5 w-3.5" />
                {showPrices ? "Hide Prices" : "Market Prices"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-foreground"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          className={
            isPricesPaneOpen
              ? "grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_minmax(0,420px)] md:overflow-hidden"
              : "overflow-y-auto"
          }
        >
          <form
            onSubmit={handleFormSubmit}
            noValidate
            className={`space-y-3.5 p-4 ${isPricesPaneOpen ? "md:overflow-y-auto" : ""}`}
          >
          {/* Item Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted">
              Item
            </label>
            {selectedItem ? (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center justify-between gap-2.5 border border-border bg-canvas px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <ItemImage item={selectedItem} size="sm" lazy={false} />
                  <span className="truncate text-sm font-medium text-foreground">
                    {getItemName(selectedItem)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="text-xs text-cyan hover:underline"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="flex items-center gap-2 border border-border bg-canvas px-3 py-2 focus-within:border-cyan"
                >
                  <Search className="h-4 w-4 text-muted" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search item..."
                    className="w-full bg-transparent text-sm text-foreground placeholder-muted outline-none"
                  />
                </div>
                <div
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="max-h-48 overflow-y-auto border border-border bg-canvas"
                >
                  {matches.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-muted">
                      No items found
                    </div>
                  ) : (
                    matches.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className="flex w-full items-center gap-2.5 border-b border-border/50 px-3 py-2 text-left text-sm text-foreground last:border-b-0 hover:bg-elevated"
                      >
                        <ItemImage item={item} size="sm" />
                        <span className="truncate">{getItemName(item)}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Order Mode: Sell / Buy / Bulk Sell / Bulk Buy */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">
              Order Mode
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleModeChange("sell")}
                aria-pressed={mode === "sell"}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`border px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === "sell"
                    ? "border-cyan/60 bg-cyan/15 text-cyan"
                    : "border-border bg-canvas text-muted hover:text-foreground"
                }`}
              >
                Sell
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("buy")}
                aria-pressed={mode === "buy"}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`border px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === "buy"
                    ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                    : "border-border bg-canvas text-muted hover:text-foreground"
                }`}
              >
                Buy
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("bulk_sell")}
                disabled={!bulkSupported}
                title={
                  bulkSupported
                    ? undefined
                    : "Bulk trading is only supported for bulk-tradable items"
                }
                aria-pressed={mode === "bulk_sell"}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "bulk_sell"
                    ? "border-gold/70 bg-cyan/15 text-cyan"
                    : "border-border bg-canvas text-muted hover:text-foreground"
                }`}
              >
                Bulk Sell
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("bulk_buy")}
                disabled={!bulkSupported}
                title={
                  bulkSupported
                    ? undefined
                    : "Bulk trading is only supported for bulk-tradable items"
                }
                aria-pressed={mode === "bulk_buy"}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === "bulk_buy"
                    ? "border-gold/70 bg-ingame/15 text-[#86efac]"
                    : "border-border bg-canvas text-muted hover:text-foreground"
                }`}
              >
                Bulk Buy
              </button>
            </div>
          </div>

          {/* Platinum + (Per Trade + Total Qty for bulk) or (Quantity for single) */}
          <div className={`grid gap-3 ${isBulk ? "grid-cols-3" : "grid-cols-2"}`}>
            <div>
              <label
                htmlFor="order-platinum"
                className="mb-1 block text-xs font-medium text-muted"
              >
                {isBulk ? "Platinum (each)" : "Platinum"}
              </label>
              <input
                id="order-platinum"
                type="number"
                min={1}
                max={ORDER_MAX_PLATINUM}
                step={1}
                value={platinum}
                onChange={(e) => setPlatinum(e.target.value)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-canvas px-3 py-2 font-mono text-sm text-gold outline-none focus:border-cyan"
              />
            </div>
            {isBulk && (
              <div>
                <label
                  htmlFor="order-per-trade"
                  className="mb-1 block text-xs font-medium text-muted"
                >
                  Per Trade
                </label>
                <input
                  id="order-per-trade"
                  type="number"
                  min={2}
                  max={ORDER_MAX_PER_TRADE}
                  step={1}
                  value={perTrade}
                  onChange={(e) => setPerTrade(e.target.value)}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="w-full border border-border bg-canvas px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-cyan"
                />
              </div>
            )}
            <div>
              <label
                htmlFor="order-quantity"
                className="mb-1 block text-xs font-medium text-muted"
              >
                {isBulk ? "Total Qty" : "Quantity"}
              </label>
              <input
                id="order-quantity"
                type="number"
                min={isBulk ? validPerTrade : 1}
                max={ORDER_MAX_QUANTITY}
                step={isBulk ? validPerTrade : 1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-canvas px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-cyan"
              />
            </div>
          </div>

          {bulkPreview && (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="space-y-1.5 border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-gold"
            >
              <div>
                Bulk {orderTypeLabel}:{" "}
                <span className="font-mono font-semibold">
                  {bulkPreview.perTrade} × {bulkPreview.unitPrice}p ={" "}
                  {bulkPreview.tradeTotal}p
                </span>{" "}
                per trade
                {bulkPreview.isMultiple && (
                  <span className="text-foreground/80">
                    {" "}
                    • {bulkPreview.fullTrades} trade(s) ({bulkPreview.totalQty}{" "}
                    total)
                  </span>
                )}
              </div>
              {!bulkPreview.isMultiple && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-amber-200">
                  <span>
                    Total Qty must be a multiple of {bulkPreview.perTrade}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity(String(bulkPreview.suggestedQty));
                      setValidationError(null);
                    }}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-gold/50 bg-gold/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-gold transition-colors hover:bg-gold/30"
                  >
                    Set {bulkPreview.suggestedQty}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Dynamic Attributes */}
          {selectedItem && (showRank || showCharges || showSubtypes || showAmber || showCyan) && (
            <div className="grid grid-cols-2 gap-3">
              {showRank && selectedItem.maxRank != null && (
                <div>
                  <label
                    htmlFor="order-rank"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Rank (0–{selectedItem.maxRank})
                  </label>
                  <select
                    id="order-rank"
                    value={rank}
                    onChange={(e) => setRank(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-canvas px-3 py-2 text-sm text-foreground outline-none focus:border-cyan"
                  >
                    {Array.from({ length: selectedItem.maxRank + 1 }).map((_, r) => (
                      <option key={r} value={String(r)}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showCharges && selectedItem.maxCharges != null && (
                <div>
                  <label
                    htmlFor="order-charges"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Charges (0–{selectedItem.maxCharges})
                  </label>
                  <select
                    id="order-charges"
                    value={charges}
                    onChange={(e) => setCharges(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-canvas px-3 py-2 text-sm text-foreground outline-none focus:border-cyan"
                  >
                    {Array.from({ length: selectedItem.maxCharges + 1 }).map((_, c) => (
                      <option key={c} value={String(c)}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showSubtypes && selectedItem.subtypes && (
                <div>
                  <label
                    htmlFor="order-subtype"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Subtype
                  </label>
                  <select
                    id="order-subtype"
                    value={subtype}
                    onChange={(e) => setSubtype(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-canvas px-3 py-2 text-sm text-foreground outline-none focus:border-cyan"
                  >
                    {selectedItem.subtypes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {showAmber && selectedItem.maxAmberStars != null && (
                <div>
                  <label
                    htmlFor="order-amber-stars"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Amber Stars (0–{selectedItem.maxAmberStars})
                  </label>
                  <input
                    id="order-amber-stars"
                    type="number"
                    min={0}
                    max={selectedItem.maxAmberStars}
                    step={1}
                    value={amberStars}
                    onChange={(e) => setAmberStars(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-canvas px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-cyan"
                  />
                </div>
              )}

              {showCyan && selectedItem.maxCyanStars != null && (
                <div>
                  <label
                    htmlFor="order-cyan-stars"
                    className="mb-1 block text-xs font-medium text-muted"
                  >
                    Cyan Stars (0–{selectedItem.maxCyanStars})
                  </label>
                  <input
                    id="order-cyan-stars"
                    type="number"
                    min={0}
                    max={selectedItem.maxCyanStars}
                    step={1}
                    value={cyanStars}
                    onChange={(e) => setCyanStars(e.target.value)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="w-full border border-border bg-canvas px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-cyan"
                  />
                </div>
              )}
            </div>
          )}

          {/* Visible Toggle */}
          <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground/90">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
              className="h-4 w-4 accent-gold"
            />
            Visible on warframe.market
          </label>

          {displayError && (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {displayError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-border px-3.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-elevated hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 bg-gold px-4 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {getOrderSubmitLabel(mode)}
            </button>
          </div>
          </form>

          {isPricesPaneOpen && selectedItem && (
            <MarketComparePanel
              resetKey={selectedItem.id}
              target={compareTarget}
              item={selectedItem}
              itemName={getItemName(selectedItem)}
              currentUserId={currentUserId}
              orders={compareOrders}
              loading={compareLoading}
              error={compareError}
              fetchedAt={compareFetchedAt}
              fromCache={compareFromCache}
              title="Market Prices"
              quickFillHint="Quick-fill only updates the price input; submit manually."
              listMaxHeightClass="max-h-[340px]"
              className="border-t border-border md:min-h-0 md:overflow-y-auto md:border-t-0 md:border-l"
              onClose={() => setShowPrices(false)}
              onRefresh={(force) => {
                void loadPrices(selectedItem.slug, force);
              }}
              onApplyPrice={(price) => {
                setPlatinum(String(price));
                setValidationError(null);
              }}
              onCopyWhisper={onCopyWhisper}
            />
          )}
        </div>
      </div>
    </div>
  );
}
