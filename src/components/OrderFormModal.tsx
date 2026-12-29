import { useMemo, useState, type FormEvent } from "react";
import { Loader2, Search, X } from "lucide-react";
import type { CreateOrderRequest, ItemShort, OrderType } from "../types/wfm";
import { getItemName, getItemThumbUrl, searchItems } from "../lib/filters";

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
  const [type, setType] = useState<OrderType>("sell");
  const [platinum, setPlatinum] = useState("10");
  const [quantity, setQuantity] = useState("1");
  const [visible, setVisible] = useState(true);
  const [rank, setRank] = useState("0");
  const [subtype, setSubtype] = useState("");
  const [amberStars, setAmberStars] = useState("0");
  const [cyanStars, setCyanStars] = useState("0");
  const [validationError, setValidationError] = useState<string | null>(null);

  const matches = useMemo(
    () => searchItems(items, query, favorites, 12),
    [items, query, favorites],
  );

  if (!open) return null;

  const displayError = validationError ?? error;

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

    if (!selectedItem) {
      setValidationError("Please select an item.");
      return;
    }

    const platNum = Number(platinum);
    const qtyNum = Number(quantity);
    if (!Number.isInteger(platNum) || platNum < 1) {
      setValidationError("Platinum must be a whole number of at least 1.");
      return;
    }
    if (!Number.isInteger(qtyNum) || qtyNum < 1) {
      setValidationError("Quantity must be a whole number of at least 1.");
      return;
    }

    const req: CreateOrderRequest = {
      itemId: selectedItem.id,
      type,
      platinum: platNum,
      quantity: qtyNum,
      visible,
    };

    if (selectedItem.maxRank !== undefined) {
      req.rank = Number(rank);
    }
    if (selectedItem.subtypes && selectedItem.subtypes.length > 0 && subtype) {
      req.subtype = subtype;
    }
    if (selectedItem.maxAmberStars !== undefined && selectedItem.maxAmberStars > 0) {
      req.amberStars = Number(amberStars);
    }
    if (selectedItem.maxCyanStars !== undefined && selectedItem.maxCyanStars > 0) {
      req.cyanStars = Number(cyanStars);
    }

    await onSubmit(req);
  }

  const thumb = getItemThumbUrl(selectedItem ?? undefined);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Create new order"
    >
      <div className="w-full max-w-md rounded-xl border border-[#263147] bg-[#121826] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#263147] px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-100">
            New Market Order
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-[#1a2335] hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-3 p-4">
          {/* Item Selector */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-300">
              Item
            </label>
            {selectedItem ? (
              <div className="flex items-center justify-between gap-2 rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  {thumb && (
                    <img
                      src={thumb}
                      alt=""
                      className="h-6 w-6 shrink-0 object-contain"
                    />
                  )}
                  <span className="truncate text-xs font-medium text-slate-100">
                    {getItemName(selectedItem)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="text-[11px] text-[#38bdf8] hover:underline"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center gap-2 rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-2 focus-within:border-[#38bdf8]">
                  <Search className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search item..."
                    className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto rounded-md border border-[#263147] bg-[#0b0f17]">
                  {matches.length === 0 ? (
                    <div className="px-3 py-2 text-[11px] text-slate-500">
                      No items found
                    </div>
                  ) : (
                    matches.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        className="flex w-full items-center gap-2 border-b border-[#263147]/50 px-2.5 py-1.5 text-left text-xs text-slate-200 last:border-b-0 hover:bg-[#1a2335]"
                      >
                        <span className="truncate">{getItemName(item)}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Buy / Sell */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType("sell")}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                type === "sell"
                  ? "border-[#38bdf8]/60 bg-[#38bdf8]/15 text-[#38bdf8]"
                  : "border-[#263147] bg-[#0b0f17] text-slate-400 hover:text-slate-200"
              }`}
            >
              Sell Order
            </button>
            <button
              type="button"
              onClick={() => setType("buy")}
              className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                type === "buy"
                  ? "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#86efac]"
                  : "border-[#263147] bg-[#0b0f17] text-slate-400 hover:text-slate-200"
              }`}
            >
              Buy Order
            </button>
          </div>

          {/* Platinum + Quantity */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Platinum
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={platinum}
                onChange={(e) => setPlatinum(e.target.value)}
                className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-[#d4af37] outline-none focus:border-[#38bdf8]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Quantity
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
              />
            </div>
          </div>

          {/* Dynamic Attributes */}
          {selectedItem && (
            <div className="grid grid-cols-2 gap-3">
              {selectedItem.maxRank !== undefined && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Rank (0–{selectedItem.maxRank})
                  </label>
                  <select
                    value={rank}
                    onChange={(e) => setRank(e.target.value)}
                    className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
                  >
                    {Array.from({ length: selectedItem.maxRank + 1 }).map((_, r) => (
                      <option key={r} value={String(r)}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedItem.subtypes && selectedItem.subtypes.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Subtype
                  </label>
                  <select
                    value={subtype}
                    onChange={(e) => setSubtype(e.target.value)}
                    className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
                  >
                    {selectedItem.subtypes.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedItem.maxAmberStars !== undefined &&
                selectedItem.maxAmberStars > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Amber Stars (0–{selectedItem.maxAmberStars})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={selectedItem.maxAmberStars}
                      step={1}
                      value={amberStars}
                      onChange={(e) => setAmberStars(e.target.value)}
                      className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                )}

              {selectedItem.maxCyanStars !== undefined &&
                selectedItem.maxCyanStars > 0 && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">
                      Cyan Stars (0–{selectedItem.maxCyanStars})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={selectedItem.maxCyanStars}
                      step={1}
                      value={cyanStars}
                      onChange={(e) => setCyanStars(e.target.value)}
                      className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                )}
            </div>
          )}

          {/* Visible Toggle */}
          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={visible}
              onChange={(e) => setVisible(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#d4af37]"
            />
            Visible on warframe.market
          </label>

          {displayError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {displayError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-md border border-[#263147] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-[#1a2335]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 rounded-md bg-[#d4af37] px-3.5 py-1.5 text-xs font-semibold text-[#0b0f17] transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Order
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
