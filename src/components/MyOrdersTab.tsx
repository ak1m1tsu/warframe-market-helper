import { useEffect, useMemo, useState } from "react";
import {
  CheckSquare,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Plus,
  RefreshCw,
  Save,
  SearchCheck,
  Trash2,
} from "lucide-react";
import type {
  ItemShort,
  MarketCheckResult,
  Order,
  UpdateOrderRequest,
} from "../types/wfm";
import { getItemName, getItemThumbUrl } from "../lib/filters";
import { MarketCheckDrawer } from "./MarketCheckDrawer";

interface OrderDraft {
  platinum: string;
  quantity: string;
  visible: boolean;
  prefilled: boolean;
}

interface MyOrdersTabProps {
  authenticated: boolean;
  items: ItemShort[];
  orders: Order[];
  loading: boolean;
  busyOrderId: string | null;
  error: string | null;
  marketCheckOrderId: string | null;
  marketCheckLoading: boolean;
  marketCheckError: string | null;
  marketCheckResult: MarketCheckResult | null;
  onSignInClick: () => void;
  onNewOrderClick: () => void;
  onRefreshOrders: () => void;
  onSaveOrder: (id: string, req: UpdateOrderRequest) => Promise<void>;
  onCloseOne: (id: string) => Promise<void>;
  onDeleteOrder: (id: string) => Promise<void>;
  onCheckMarket: (order: Order, itemSlug: string) => void;
  onCloseMarketCheck: () => void;
}

export function MyOrdersTab({
  authenticated,
  items,
  orders,
  loading,
  busyOrderId,
  error,
  marketCheckOrderId,
  marketCheckLoading,
  marketCheckError,
  marketCheckResult,
  onSignInClick,
  onNewOrderClick,
  onRefreshOrders,
  onSaveOrder,
  onCloseOne,
  onDeleteOrder,
  onCheckMarket,
  onCloseMarketCheck,
}: MyOrdersTabProps) {
  const [drafts, setDrafts] = useState<Record<string, OrderDraft>>({});

  const itemById = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
  );

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, OrderDraft> = {};
      for (const order of orders) {
        const existing = prev[order.id];
        if (existing && existing.prefilled) {
          next[order.id] = existing;
        } else {
          next[order.id] = {
            platinum: String(order.platinum),
            quantity: String(order.quantity),
            visible: order.visible,
            prefilled: false,
          };
        }
      }
      return next;
    });
  }, [orders]);

  if (!authenticated) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#263147] bg-[#121826]/60 px-6 py-16 text-center">
        <p className="text-sm font-medium text-slate-100">
          Sign in to manage your warframe.market orders
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-400">
          Create, edit, close, delete, and compare your active listings against
          the top 5 competing In-Game offers.
        </p>
        <button
          type="button"
          onClick={onSignInClick}
          className="mt-4 flex items-center gap-1.5 rounded-md bg-[#d4af37] px-4 py-2 text-xs font-semibold text-[#0b0f17] transition-opacity hover:opacity-90"
        >
          <LogIn className="h-3.5 w-3.5" />
          Sign In
        </button>
      </div>
    );
  }

  const activeCheckOrder = marketCheckOrderId
    ? (orders.find((o) => o.id === marketCheckOrderId) ?? null)
    : null;
  const activeCheckItem = activeCheckOrder
    ? itemById.get(activeCheckOrder.itemId)
    : undefined;

  function updateDraft(order: Order, patch: Partial<OrderDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [order.id]: {
        platinum: prev[order.id]?.platinum ?? String(order.platinum),
        quantity: prev[order.id]?.quantity ?? String(order.quantity),
        visible: prev[order.id]?.visible ?? order.visible,
        prefilled: prev[order.id]?.prefilled ?? false,
        ...patch,
      },
    }));
  }

  function applySuggestedPrice(order: Order, price: number) {
    updateDraft(order, {
      platinum: String(price),
      prefilled: true,
    });
  }

  async function handleSave(order: Order) {
    const draft = drafts[order.id];
    if (!draft) return;
    const plat = Math.max(1, Math.round(Number(draft.platinum) || order.platinum));
    const qty = Math.max(1, Math.round(Number(draft.quantity) || order.quantity));

    await onSaveOrder(order.id, {
      platinum: plat,
      quantity: qty,
      visible: draft.visible,
    });
    updateDraft(order, {
      platinum: String(plat),
      quantity: String(qty),
      prefilled: false,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-100">My Orders</h2>
          <span className="rounded-full border border-[#263147] bg-[#121826] px-2 py-0.5 text-[11px] text-slate-400">
            {orders.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshOrders}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-md border border-[#263147] bg-[#121826] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-[#38bdf8]/50 hover:text-[#38bdf8] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onNewOrderClick}
            className="flex items-center gap-1.5 rounded-md bg-[#d4af37] px-3 py-1.5 text-xs font-semibold text-[#0b0f17] transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            New Order
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 space-y-2">
          {loading && orders.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-lg border border-[#263147] bg-[#121826]"
                />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#263147] bg-[#121826]/60 px-4 py-12 text-center text-xs text-slate-400">
              You have no active orders yet. Click <strong>+ New Order</strong>{" "}
              to list an item.
            </div>
          ) : (
            orders.map((order) => {
              const item = itemById.get(order.itemId);
              const itemName = item ? getItemName(item) : order.itemId;
              const thumb = getItemThumbUrl(item);
              const draft = drafts[order.id] ?? {
                platinum: String(order.platinum),
                quantity: String(order.quantity),
                visible: order.visible,
                prefilled: false,
              };
              const isDirty =
                draft.platinum !== String(order.platinum) ||
                draft.quantity !== String(order.quantity) ||
                draft.visible !== order.visible ||
                draft.prefilled;
              const isBusy = busyOrderId === order.id;
              const isSell = order.type === "sell";
              const isChecking = marketCheckOrderId === order.id;

              const attrs: string[] = [];
              if (order.rank !== undefined) attrs.push(`R${order.rank}`);
              if (order.subtype) attrs.push(order.subtype);
              if (order.amberStars !== undefined || order.cyanStars !== undefined) {
                attrs.push(`${order.amberStars ?? 0}A ${order.cyanStars ?? 0}C`);
              }

              return (
                <div
                  key={order.id}
                  className={`rounded-lg border bg-[#121826] p-3 transition-colors ${
                    isChecking
                      ? "border-[#38bdf8]/60"
                      : draft.prefilled
                        ? "border-[#d4af37]/60"
                        : "border-[#263147]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded border border-[#263147] bg-[#0b0f17]">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt=""
                            className="h-8 w-8 object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-slate-500">?</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                              isSell
                                ? "bg-[#38bdf8]/15 text-[#38bdf8]"
                                : "bg-[#22c55e]/15 text-[#86efac]"
                            }`}
                          >
                            {order.type}
                          </span>
                          <span className="truncate text-xs font-semibold text-slate-100">
                            {itemName}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
                          {attrs.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-[#263147] bg-[#0b0f17] px-1 text-[#38bdf8]"
                            >
                              {tag}
                            </span>
                          ))}
                          {draft.prefilled && (
                            <span className="font-medium text-[#d4af37]">
                              Price pre-filled — click Save to apply
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="flex items-center gap-1 text-[11px] text-slate-400">
                        P
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={draft.platinum}
                          onChange={(e) =>
                            updateDraft(order, {
                              platinum: e.target.value,
                              prefilled: false,
                            })
                          }
                          disabled={isBusy}
                          className={`w-16 rounded border bg-[#0b0f17] px-1.5 py-1 font-mono text-xs text-[#d4af37] outline-none focus:border-[#38bdf8] ${
                            draft.prefilled
                              ? "border-[#d4af37]"
                              : "border-[#263147]"
                          }`}
                        />
                      </label>

                      <label className="flex items-center gap-1 text-[11px] text-slate-400">
                        Qty
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={draft.quantity}
                          onChange={(e) =>
                            updateDraft(order, { quantity: e.target.value })
                          }
                          disabled={isBusy}
                          className="w-14 rounded border border-[#263147] bg-[#0b0f17] px-1.5 py-1 font-mono text-xs text-slate-100 outline-none focus:border-[#38bdf8]"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(order, { visible: !draft.visible })
                        }
                        disabled={isBusy}
                        className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                          draft.visible
                            ? "border-[#22c55e]/40 bg-[#22c55e]/10 text-[#86efac]"
                            : "border-[#263147] bg-[#0b0f17] text-slate-400"
                        }`}
                        title={draft.visible ? "Visible" : "Hidden"}
                      >
                        {draft.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSave(order)}
                        disabled={isBusy || !isDirty}
                        className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                          isDirty
                            ? "border-[#d4af37] bg-[#d4af37] text-[#0b0f17] hover:opacity-90"
                            : "border-[#263147] bg-[#1a2335] text-slate-400"
                        }`}
                        title="Save changes"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        Save
                      </button>

                      <button
                        type="button"
                        onClick={() => item && onCheckMarket(order, item.slug)}
                        disabled={isBusy || !item}
                        className="flex items-center gap-1 rounded border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-2 py-1 text-[11px] font-medium text-[#38bdf8] transition-colors hover:bg-[#38bdf8]/20 disabled:opacity-40"
                        title="Check competing In-Game orders"
                      >
                        <SearchCheck className="h-3.5 w-3.5" />
                        Check
                      </button>

                      <button
                        type="button"
                        onClick={() => onCloseOne(order.id)}
                        disabled={isBusy}
                        className="flex items-center gap-1 rounded border border-[#22c55e]/40 bg-[#22c55e]/10 px-2 py-1 text-[11px] font-medium text-[#86efac] transition-colors hover:bg-[#22c55e]/20 disabled:opacity-40"
                        title={isSell ? "Mark 1 Sold" : "Mark 1 Bought"}
                      >
                        <CheckSquare className="h-3.5 w-3.5" />
                        -1 {isSell ? "Sold" : "Bought"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteOrder(order.id)}
                        disabled={isBusy}
                        className="flex items-center rounded border border-[#263147] bg-[#0b0f17] p-1 text-slate-400 transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-40"
                        title="Delete order"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <MarketCheckDrawer
          order={activeCheckOrder}
          itemName={activeCheckItem ? getItemName(activeCheckItem) : activeCheckOrder?.itemId ?? ""}
          loading={marketCheckLoading}
          error={marketCheckError}
          result={marketCheckResult}
          onClose={onCloseMarketCheck}
          onRefresh={() => {
            if (activeCheckOrder && activeCheckItem) {
              onCheckMarket(activeCheckOrder, activeCheckItem.slug);
            }
          }}
          onApplyPrice={(price) => {
            if (activeCheckOrder) {
              applySuggestedPrice(activeCheckOrder, price);
            }
          }}
        />
      </div>
    </div>
  );
}
