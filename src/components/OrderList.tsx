import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Star } from "lucide-react";
import type { OrderWithUser, UserStatus } from "../types/wfm";
import {
  formatOrderAttrTags,
  getOrderPerTrade,
  getOrderTradeTotal,
  isBulkOrder,
  type OrderSortField,
  type SortDirection,
} from "../lib/filters";
import { buildWhisper } from "../lib/whisper";

interface OrderListProps {
  orders: OrderWithUser[];
  itemName: string;
  loading?: boolean;
  onCopyWhisper: (text: string, traderName: string) => Promise<void>;
  emptyMessage?: string;
  sortBy?: OrderSortField;
  sortDir?: SortDirection;
  onSortChange?: (field: OrderSortField) => void;
  showRankSort?: boolean;
}

const STATUS_BADGE: Record<UserStatus, { label: string; dot: string; text: string }> = {
  ingame: {
    label: "In-Game",
    dot: "bg-ingame",
    text: "text-[#86efac] border-ingame/30 bg-ingame/10",
  },
  online: {
    label: "Online",
    dot: "bg-online",
    text: "text-[#fcd34d] border-online/30 bg-online/10",
  },
  invisible: {
    label: "Offline",
    dot: "bg-invisible",
    text: "text-muted border-invisible/30 bg-invisible/10",
  },
};

export function OrderList({
  orders,
  itemName,
  loading = false,
  onCopyWhisper,
  emptyMessage = "No matching orders found.",
  sortBy,
  sortDir,
  onSortChange,
  showRankSort = false,
}: OrderListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopy(order: OrderWithUser) {
    const whisper = buildWhisper(order, itemName);
    await onCopyWhisper(whisper, order.user.ingameName);
    setCopiedId(order.id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === order.id ? null : current));
    }, 1500);
  }

  function SortHeader({
    field,
    label,
    align = "left",
    disabled = false,
  }: {
    field: OrderSortField;
    label: string;
    align?: "left" | "center" | "right";
    disabled?: boolean;
  }) {
    const active = sortBy === field;
    const alignClass =
      align === "center"
        ? "justify-center"
        : align === "right"
          ? "justify-end"
          : "justify-start";

    if (!onSortChange || disabled) {
      return <span className={`flex items-center ${alignClass}`}>{label}</span>;
    }

    return (
      <button
        type="button"
        onClick={() => onSortChange(field)}
        className={`flex items-center gap-1 uppercase transition-colors hover:text-foreground ${alignClass} ${
          active ? "text-gold" : "text-muted"
        }`}
      >
        <span>{label}</span>
        {active &&
          (sortDir === "asc" ? (
            <ArrowUp className="h-3.5 w-3.5" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5" />
          ))}
      </button>
    );
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="h-12 animate-pulse border border-border bg-surface"
          />
        ))}
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div
        style={{ borderRadius: "var(--ui-radius)" }}
        className="border border-dashed border-border bg-surface/60 px-4 py-12 text-center text-sm text-muted"
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      style={{ borderRadius: "var(--ui-radius)" }}
      className="overflow-x-auto border border-border bg-surface"
    >
      <div className="min-w-[660px]">
        <div className="grid grid-cols-[minmax(0,1.6fr)_6rem_4rem_minmax(0,1fr)_4.25rem_6.5rem_6.5rem] items-center gap-2 border-b border-border bg-elevated/70 px-3.5 py-2 text-xs font-semibold tracking-wider text-muted uppercase">
          <span>Trader</span>
          <SortHeader field="status" label="Status" />
          <SortHeader field="reputation" label="Rep" align="center" />
          <SortHeader
            field="rank"
            label={showRankSort ? "Attrs / Rank" : "Attrs"}
            disabled={!showRankSort}
          />
          <SortHeader field="quantity" label="Qty" align="center" />
          <SortHeader field="price" label="Price" align="right" />
          <span className="text-right">Action</span>
        </div>

        <div className="divide-y divide-border/70">
          {orders.map((order) => {
            const badge = STATUS_BADGE[order.user.status];
            const isCopied = copiedId === order.id;
            const attrTags = formatOrderAttrTags(order);
            const bulk = isBulkOrder(order);
            const perTrade = getOrderPerTrade(order);
            const tradeTotal = getOrderTradeTotal(order);

            return (
              <div
                key={order.id}
                style={{ paddingBlock: "var(--ui-row-py)" }}
                className="grid grid-cols-[minmax(0,1.6fr)_6rem_4rem_minmax(0,1fr)_4.25rem_6.5rem_6.5rem] items-center gap-2 px-3.5 text-sm transition-colors hover:bg-elevated/60"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="truncate font-medium text-foreground"
                    title={order.user.ingameName}
                  >
                    {order.user.ingameName}
                  </span>
                </div>

                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium ${badge.text}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-1 text-xs text-foreground/85">
                  <Star className="h-3.5 w-3.5 text-gold/85" />
                  {order.user.reputation}
                </div>

                <div className="flex flex-wrap gap-1">
                  {bulk && (
                    <span className="rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-xs font-medium text-gold">
                      Bulk ×{perTrade}
                    </span>
                  )}
                  {attrTags.length > 0 ? (
                    attrTags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-border bg-canvas px-1.5 py-0.5 text-xs text-cyan"
                      >
                        {tag}
                      </span>
                    ))
                  ) : !bulk ? (
                    <span className="text-xs text-muted">—</span>
                  ) : null}
                </div>

                <div className="text-center font-mono text-sm text-foreground/90">
                  {order.quantity}
                </div>

                <div className="text-right font-mono leading-tight">
                  {bulk ? (
                    <>
                      <div className="text-sm font-semibold text-gold">
                        {tradeTotal}p
                      </div>
                      <div className="text-[11px] text-muted">
                        {order.platinum}p × {perTrade}
                      </div>
                    </>
                  ) : (
                    <span className="text-sm font-semibold text-gold">
                      {order.platinum}p
                    </span>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCopy(order)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isCopied
                        ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                        : "border-cyan/40 bg-cyan/10 text-cyan hover:bg-cyan/20"
                    }`}
                    title="Copy in-game whisper"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Whisper
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
