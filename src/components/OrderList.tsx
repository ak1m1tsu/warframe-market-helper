import { useState } from "react";
import { Check, Copy, Star } from "lucide-react";
import type { OrderWithUser, UserStatus } from "../types/wfm";
import { buildWhisper } from "../lib/whisper";

interface OrderListProps {
  orders: OrderWithUser[];
  itemName: string;
  loading?: boolean;
  onCopyWhisper: (text: string, traderName: string) => Promise<void>;
  emptyMessage?: string;
}

const STATUS_BADGE: Record<UserStatus, { label: string; dot: string; text: string }> = {
  ingame: {
    label: "In-Game",
    dot: "bg-[#22c55e]",
    text: "text-[#86efac] border-[#22c55e]/30 bg-[#22c55e]/10",
  },
  online: {
    label: "Online",
    dot: "bg-[#f59e0b]",
    text: "text-[#fcd34d] border-[#f59e0b]/30 bg-[#f59e0b]/10",
  },
  invisible: {
    label: "Offline",
    dot: "bg-[#64748b]",
    text: "text-slate-300 border-[#64748b]/30 bg-[#64748b]/10",
  },
};

export function OrderList({
  orders,
  itemName,
  loading = false,
  onCopyWhisper,
  emptyMessage = "No matching orders found.",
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

  if (loading) {
    return (
      <div className="space-y-1.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-11 animate-pulse rounded-md border border-[#263147] bg-[#121826]"
          />
        ))}
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-[#263147] bg-[#121826]/60 px-4 py-10 text-center text-xs text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-[#263147] bg-[#121826]">
      <div className="grid grid-cols-[minmax(0,1.5fr)_78px_52px_minmax(0,1fr)_52px_72px_88px] items-center gap-2 border-b border-[#263147] bg-[#1a2335]/70 px-3 py-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
        <span>Trader</span>
        <span>Status</span>
        <span className="text-center">Rep</span>
        <span>Attrs</span>
        <span className="text-center">Qty</span>
        <span className="text-right">Price</span>
        <span className="text-right">Action</span>
      </div>

      <div className="divide-y divide-[#263147]/70">
        {orders.map((order) => {
          const badge = STATUS_BADGE[order.user.status];
          const isCopied = copiedId === order.id;
          const attrTags: string[] = [];
          if (order.rank !== undefined) attrTags.push(`R${order.rank}`);
          if (order.subtype) attrTags.push(order.subtype);
          if (order.amberStars !== undefined || order.cyanStars !== undefined) {
            attrTags.push(`${order.amberStars ?? 0}A ${order.cyanStars ?? 0}C`);
          }

          return (
            <div
              key={order.id}
              className="grid grid-cols-[minmax(0,1.5fr)_78px_52px_minmax(0,1fr)_52px_72px_88px] items-center gap-2 px-3 py-2 text-xs transition-colors hover:bg-[#1a2335]/60"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-medium text-slate-100" title={order.user.ingameName}>
                  {order.user.ingameName}
                </span>
              </div>

              <div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${badge.text}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                  {badge.label}
                </span>
              </div>

              <div className="flex items-center justify-center gap-0.5 text-[11px] text-slate-300">
                <Star className="h-3 w-3 text-[#d4af37]/80" />
                {order.user.reputation}
              </div>

              <div className="flex flex-wrap gap-1">
                {attrTags.length > 0 ? (
                  attrTags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-[#263147] bg-[#0b0f17] px-1.5 py-0.5 text-[10px] text-[#38bdf8]"
                    >
                      {tag}
                    </span>
                  ))
                ) : (
                  <span className="text-[11px] text-slate-500">—</span>
                )}
              </div>

              <div className="text-center font-mono text-[11px] text-slate-300">
                {order.quantity}
              </div>

              <div className="text-right font-mono text-xs font-semibold text-[#d4af37]">
                {order.platinum}p
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => handleCopy(order)}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                    isCopied
                      ? "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#86efac]"
                      : "border-[#38bdf8]/40 bg-[#38bdf8]/10 text-[#38bdf8] hover:bg-[#38bdf8]/20"
                  }`}
                  title="Copy in-game whisper"
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3 w-3" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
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
  );
}
