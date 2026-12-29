import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, Search, X } from "lucide-react";
import type { CreateOrderRequest, ItemShort } from "../types/wfm";
import {
  getItemName,
  hasItemAmberStars,
  hasItemBulk,
  hasItemCyanStars,
  hasItemRank,
  hasItemSubtypes,
  searchItemsCached,
} from "../lib/filters";
import {
  getBulkPreview,
  getOrderSubmitLabel,
  getOrderTypeFromMode,
  isBulkOrderMode,
  parseWholeNumber,
  validateAndBuildCreateOrderRequest,
  type OrderFormMode,
} from "../lib/orderForm";
import { ItemImage } from "./ItemImage";

interface OrderFormModalProps {
  open: boolean;
  items: ItemShort[];
  favorites: string[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (req: CreateOrderRequest) => Promise<void>;
}

export function OrderFormModal({
  open,
  items,
  favorites,
  busy,
  error,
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
  const [subtype, setSubtype] = useState("");
  const [amberStars, setAmberStars] = useState("0");
  const [cyanStars, setCyanStars] = useState("0");
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedItem(null);
    setMode("sell");
    setPlatinum("10");
    setQuantity("1");
    setPerTrade("2");
    setVisible(true);
    setRank("0");
    setSubtype("");
    setAmberStars("0");
    setCyanStars("0");
    setValidationError(null);
  }, [open]);

  const matches = useMemo(
    () => searchItemsCached(items, query, favorites, 12),
    [items, query, favorites],
  );

  if (!open) return null;

  const displayError = validationError ?? error;
  const showRank = hasItemRank(selectedItem);
  const showSubtypes = hasItemSubtypes(selectedItem);
  const showAmber = hasItemAmberStars(selectedItem);
  const showCyan = hasItemCyanStars(selectedItem);
  const isBulk = isBulkOrderMode(mode);
  const showBulkWarning = isBulk && selectedItem !== null && !hasItemBulk(selectedItem);
  const parsedPerTrade = parseWholeNumber(perTrade);
  const validPerTrade = parsedPerTrade !== null && parsedPerTrade >= 2 ? parsedPerTrade : 2;
  const bulkPreview = isBulk ? getBulkPreview(platinum, quantity, perTrade) : null;
  const orderTypeLabel = getOrderTypeFromMode(mode) === "sell" ? "Sell" : "Buy";

  function handleModeChange(nextMode: OrderFormMode) {
    setMode(nextMode);
    setValidationError(null);

    if (isBulkOrderMode(nextMode) && !isBulkOrderMode(mode)) {
      const currentPer = parseWholeNumber(perTrade);
      const nextPerNum = currentPer !== null && currentPer >= 2 ? currentPer : 2;
      if (currentPer === null || currentPer < 2) {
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
    setRank("0");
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
        className="w-full max-w-md border border-border bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-foreground">
            New Market Order
          </h2>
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

        <form onSubmit={handleFormSubmit} noValidate className="space-y-3.5 p-4">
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
                aria-pressed={mode === "bulk_sell"}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === "bulk_sell"
                    ? "border-gold/70 bg-cyan/15 text-cyan"
                    : "border-border bg-canvas text-muted hover:text-foreground"
                }`}
              >
                <span>Bulk Sell</span>
                <span className="rounded bg-gold/20 px-1 py-0.5 text-[10px] font-bold uppercase text-gold">
                  Bulk
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("bulk_buy")}
                aria-pressed={mode === "bulk_buy"}
                style={{ borderRadius: "var(--ui-radius)" }}
                className={`flex items-center justify-center gap-1.5 border px-3 py-2 text-xs font-semibold transition-colors ${
                  mode === "bulk_buy"
                    ? "border-gold/70 bg-ingame/15 text-[#86efac]"
                    : "border-border bg-canvas text-muted hover:text-foreground"
                }`}
              >
                <span>Bulk Buy</span>
                <span className="rounded bg-gold/20 px-1 py-0.5 text-[10px] font-bold uppercase text-gold">
                  Bulk
                </span>
              </button>
            </div>
          </div>

          {showBulkWarning && (
            <div
              role="note"
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-start gap-2 border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
              <span>
                This item is not marked as bulk-tradable in the catalog.
                Warframe.market may reject this bulk order.
              </span>
            </div>
          )}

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
          {selectedItem && (showRank || showSubtypes || showAmber || showCyan) && (
            <div className="grid grid-cols-2 gap-3">
              {showRank && selectedItem.maxRank != null && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Rank (0–{selectedItem.maxRank})
                  </label>
                  <select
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

              {showSubtypes && selectedItem.subtypes && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Subtype
                  </label>
                  <select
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
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Amber Stars (0–{selectedItem.maxAmberStars})
                  </label>
                  <input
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
                  <label className="mb-1 block text-xs font-medium text-muted">
                    Cyan Stars (0–{selectedItem.maxCyanStars})
                  </label>
                  <input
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
      </div>
    </div>
  );
}
