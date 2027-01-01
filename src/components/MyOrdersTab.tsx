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
  Order,
  OrderWithUser,
  UpdateOrderRequest,
} from "../types/wfm";
import {
  formatOrderAttrTags,
  getItemName,
  getOrderPerTrade,
  hasItemBulk,
} from "../lib/filters";
import {
  ORDER_MAX_PER_TRADE,
  ORDER_MAX_PLATINUM,
  ORDER_MAX_QUANTITY,
} from "../lib/orderForm";
import { ItemImage } from "./ItemImage";
import { MarketCheckDrawer } from "./MarketCheckDrawer";

interface OrderDraft {
  platinum: string;
  quantity: string;
  perTrade: string;
  visible: boolean;
  prefilled: boolean;
}

interface MyOrdersTabProps {
  authenticated: boolean;
  currentUserId: string | null;
  items: ItemShort[];
  orders: Order[];
  loading: boolean;
  busyOrderId: string | null;
  error: string | null;
  compareOrderId: string | null;
  compareOrders: OrderWithUser[];
  compareLoading: boolean;
  compareError: string | null;
  compareFetchedAt: number | null;
  compareFromCache: boolean;
  onSignInClick: () => void;
  onNewOrderClick: () => void;
  onRefreshOrders: () => void;
  onSaveOrder: (id: string, req: UpdateOrderRequest) => Promise<void>;
  onCloseQuantity: (id: string, quantity: number) => Promise<void>;
  onDeleteOrder: (id: string) => Promise<void>;
  onCompareOrder: (order: Order, itemSlug: string, force?: boolean) => void;
  onCloseCompare: () => void;
  onCopyWhisper: (text: string, traderName: string) => Promise<void>;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

export function MyOrdersTab({
  authenticated,
  currentUserId,
  items,
  orders,
  loading,
  busyOrderId,
  error,
  compareOrderId,
  compareOrders,
  compareLoading,
  compareError,
  compareFetchedAt,
  compareFromCache,
  onSignInClick,
  onNewOrderClick,
  onRefreshOrders,
  onSaveOrder,
  onCloseQuantity,
  onDeleteOrder,
  onCompareOrder,
  onCloseCompare,
  onCopyWhisper,
  onNotify,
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
            perTrade: String(getOrderPerTrade(order)),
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
      <div
        style={{ borderRadius: "var(--ui-radius)" }}
        className="flex flex-col items-center justify-center border border-dashed border-border bg-surface/60 px-6 py-16 text-center"
      >
        <p className="text-base font-medium text-foreground">
          Sign in to manage your warframe.market orders
        </p>
        <p className="mt-1.5 max-w-md text-sm text-muted">
          Create, edit, close, delete, and compare your active listings against
          all live market offers.
        </p>
        <button
          type="button"
          onClick={onSignInClick}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="mt-5 flex items-center gap-2 bg-gold px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
        >
          <LogIn className="h-4 w-4" />
          Sign In
        </button>
      </div>
    );
  }

  const activeCompareOrder = compareOrderId
    ? (orders.find((o) => o.id === compareOrderId) ?? null)
    : null;
  const activeCompareItem = activeCompareOrder
    ? itemById.get(activeCompareOrder.itemId)
    : undefined;

  function updateDraft(order: Order, patch: Partial<OrderDraft>) {
    setDrafts((prev) => ({
      ...prev,
      [order.id]: {
        platinum: prev[order.id]?.platinum ?? String(order.platinum),
        quantity: prev[order.id]?.quantity ?? String(order.quantity),
        perTrade: prev[order.id]?.perTrade ?? String(getOrderPerTrade(order)),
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
    const item = itemById.get(order.itemId);
    const supportsBulk = hasItemBulk(item);
    const plat = Math.round(Number(draft.platinum) || order.platinum);
    const qty = Math.round(Number(draft.quantity) || order.quantity);
    const perTrade = supportsBulk
      ? Math.round(Number(draft.perTrade) || getOrderPerTrade(order))
      : 1;

    if (plat < 1 || plat > ORDER_MAX_PLATINUM) {
      onNotify(`Platinum must be between 1 and ${ORDER_MAX_PLATINUM}.`, "error");
      return;
    }

    if (qty < 1 || qty > ORDER_MAX_QUANTITY) {
      onNotify(`Quantity must be between 1 and ${ORDER_MAX_QUANTITY}.`, "error");
      return;
    }

    if (supportsBulk && (perTrade < 1 || perTrade > ORDER_MAX_PER_TRADE)) {
      onNotify(`Per Trade must be between 1 and ${ORDER_MAX_PER_TRADE}.`, "error");
      return;
    }

    if (supportsBulk && qty < perTrade) {
      onNotify(`Quantity must be at least Per Trade (${perTrade}).`, "error");
      return;
    }

    if (supportsBulk && perTrade > 1 && qty % perTrade !== 0) {
      onNotify(
        `Quantity (${qty}) must be a multiple of Per Trade (${perTrade}).`,
        "error",
      );
      return;
    }

    const req: UpdateOrderRequest = {
      platinum: plat,
      quantity: qty,
      visible: draft.visible,
    };
    if (supportsBulk) {
      req.perTrade = perTrade;
    }

    await onSaveOrder(order.id, req);
    updateDraft(order, {
      platinum: String(plat),
      quantity: String(qty),
      perTrade: String(perTrade),
      prefilled: false,
    });
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-foreground">My Orders</h2>
          <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-muted">
            {orders.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefreshOrders}
            disabled={loading}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onNewOrderClick}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 bg-gold px-3.5 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            New Order
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 space-y-2.5">
          {loading && orders.length === 0 ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="h-20 animate-pulse border border-border bg-surface"
                />
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-dashed border-border bg-surface/60 px-4 py-12 text-center text-sm text-muted"
            >
              You have no active orders yet. Click <strong>+ New Order</strong>{" "}
              to list an item.
            </div>
          ) : (
            orders.map((order) => {
              const item = itemById.get(order.itemId);
              const itemName = item ? getItemName(item) : order.itemId;
              const basePerTrade = getOrderPerTrade(order);
              const supportsBulk = hasItemBulk(item);
              const draft = drafts[order.id] ?? {
                platinum: String(order.platinum),
                quantity: String(order.quantity),
                perTrade: String(basePerTrade),
                visible: order.visible,
                prefilled: false,
              };
              const isDirty =
                draft.platinum !== String(order.platinum) ||
                draft.quantity !== String(order.quantity) ||
                (supportsBulk && draft.perTrade !== String(basePerTrade)) ||
                draft.visible !== order.visible ||
                draft.prefilled;
              const isBusy = busyOrderId === order.id;
              const isSell = order.type === "sell";
              const isComparing = compareOrderId === order.id;
              const attrs = formatOrderAttrTags(order);
              const draftPlatNum = Number(draft.platinum) || 0;
              const draftPerNum = supportsBulk
                ? Math.max(1, Math.round(Number(draft.perTrade) || 1))
                : 1;
              const closeQty = Math.min(order.quantity, basePerTrade);

              return (
                <div
                  key={order.id}
                  style={{ borderRadius: "var(--ui-radius)", padding: "var(--ui-card-p)" }}
                  className={`border bg-surface transition-colors ${
                    isComparing
                      ? "border-cyan/60"
                      : draft.prefilled
                        ? "border-gold/60"
                        : "border-border"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <ItemImage item={item} alt={itemName} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-xs font-semibold uppercase ${
                              isSell
                                ? "bg-cyan/15 text-cyan"
                                : "bg-ingame/15 text-[#86efac]"
                            }`}
                          >
                            {order.type}
                          </span>
                          <span className="truncate text-sm font-semibold text-foreground">
                            {itemName}
                          </span>
                        </div>
                        {(attrs.length > 0 || (supportsBulk && draftPerNum > 1) || draft.prefilled) && (
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                            {supportsBulk && draftPerNum > 1 && (
                              <span className="rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 font-mono text-gold">
                                Bulk ×{draftPerNum}
                                {draftPlatNum > 0 ? ` = ${draftPlatNum * draftPerNum}p/trade` : ""}
                              </span>
                            )}
                            {attrs.map((tag) => (
                              <span
                                key={tag}
                                className="rounded border border-border bg-canvas px-1.5 py-0.5 text-cyan"
                              >
                                {tag}
                              </span>
                            ))}
                            {draft.prefilled && (
                              <span className="font-medium text-gold">
                                Price pre-filled — click Save to apply
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs text-muted">
                        P
                        <input
                          type="number"
                          min={1}
                          max={ORDER_MAX_PLATINUM}
                          step={1}
                          value={draft.platinum}
                          onChange={(e) =>
                            updateDraft(order, {
                              platinum: e.target.value,
                              prefilled: false,
                            })
                          }
                          disabled={isBusy}
                          style={{ borderRadius: "var(--ui-radius)" }}
                          className={`w-20 border bg-canvas px-2 py-1 font-mono text-sm text-gold outline-none focus:border-cyan ${
                            draft.prefilled ? "border-gold" : "border-border"
                          }`}
                        />
                      </label>

                      <label className="flex items-center gap-1.5 text-xs text-muted">
                        Qty
                        <input
                          type="number"
                          min={1}
                          max={ORDER_MAX_QUANTITY}
                          step={1}
                          value={draft.quantity}
                          onChange={(e) =>
                            updateDraft(order, { quantity: e.target.value })
                          }
                          disabled={isBusy}
                          style={{ borderRadius: "var(--ui-radius)" }}
                          className="w-16 border border-border bg-canvas px-2 py-1 font-mono text-sm text-foreground outline-none focus:border-cyan"
                        />
                      </label>

                      {supportsBulk && (
                        <label
                          className="flex items-center gap-1.5 text-xs text-muted"
                          title="Items per trade (bulk)"
                        >
                          Per
                          <input
                            type="number"
                            min={1}
                            max={ORDER_MAX_PER_TRADE}
                            step={1}
                            value={draft.perTrade}
                            onChange={(e) =>
                              updateDraft(order, { perTrade: e.target.value })
                            }
                            disabled={isBusy}
                            style={{ borderRadius: "var(--ui-radius)" }}
                            className="w-14 border border-border bg-canvas px-2 py-1 font-mono text-sm text-foreground outline-none focus:border-cyan"
                          />
                        </label>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(order, { visible: !draft.visible })
                        }
                        disabled={isBusy}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className={`flex items-center border p-1.5 text-xs font-medium transition-colors ${
                          draft.visible
                            ? "border-ingame/40 bg-ingame/10 text-[#86efac]"
                            : "border-border bg-canvas text-muted"
                        }`}
                        title={draft.visible ? "Visible" : "Hidden"}
                      >
                        {draft.visible ? (
                          <Eye className="h-4 w-4" />
                        ) : (
                          <EyeOff className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSave(order)}
                        disabled={isBusy || !isDirty}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                          isDirty
                            ? "border-gold bg-gold text-canvas hover:opacity-90"
                            : "border-border bg-elevated text-muted"
                        }`}
                        title="Save changes"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Save className="h-4 w-4" />
                        )}
                        Save
                      </button>

                      <button
                        type="button"
                        onClick={() => item && onCompareOrder(order, item.slug, false)}
                        disabled={isBusy || !item}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className="flex items-center gap-1.5 border border-cyan/40 bg-cyan/10 px-2.5 py-1.5 text-xs font-medium text-cyan transition-colors hover:bg-cyan/20 disabled:opacity-40"
                        title="Compare with all live market offers"
                      >
                        <SearchCheck className="h-4 w-4" />
                        Compare
                      </button>

                      <button
                        type="button"
                        onClick={() => onCloseQuantity(order.id, closeQty)}
                        disabled={isBusy}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className="flex items-center gap-1.5 border border-ingame/40 bg-ingame/10 px-2.5 py-1.5 text-xs font-medium text-[#86efac] transition-colors hover:bg-ingame/20 disabled:opacity-40"
                        title={
                          isSell
                            ? `Mark ${closeQty} Sold`
                            : `Mark ${closeQty} Bought`
                        }
                      >
                        <CheckSquare className="h-4 w-4" />
                        -{closeQty} {isSell ? "Sold" : "Bought"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteOrder(order.id)}
                        disabled={isBusy}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className="flex items-center border border-border bg-canvas p-1.5 text-muted transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-40"
                        title="Delete order"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <MarketCheckDrawer
          order={activeCompareOrder}
          item={activeCompareItem}
          itemName={
            activeCompareItem
              ? getItemName(activeCompareItem)
              : (activeCompareOrder?.itemId ?? "")
          }
          currentUserId={currentUserId}
          orders={compareOrders}
          loading={compareLoading}
          error={compareError}
          fetchedAt={compareFetchedAt}
          fromCache={compareFromCache}
          onClose={onCloseCompare}
          onRefresh={(force) => {
            if (activeCompareOrder && activeCompareItem) {
              onCompareOrder(activeCompareOrder, activeCompareItem.slug, force);
            }
          }}
          onApplyPrice={(price) => {
            if (activeCompareOrder) {
              applySuggestedPrice(activeCompareOrder, price);
            }
          }}
          onCopyWhisper={onCopyWhisper}
        />
      </div>
    </div>
  );
}
