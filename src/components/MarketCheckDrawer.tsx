import { Loader2, RefreshCw, TrendingDown, TrendingUp, X } from "lucide-react";
import type { MarketCheckResult, Order } from "../types/wfm";

interface MarketCheckDrawerProps {
  order: Order | null;
  itemName: string;
  loading: boolean;
  error: string | null;
  result: MarketCheckResult | null;
  onClose: () => void;
  onRefresh: () => void;
  onApplyPrice: (price: number) => void;
}

export function MarketCheckDrawer({
  order,
  itemName,
  loading,
  error,
  result,
  onClose,
  onRefresh,
  onApplyPrice,
}: MarketCheckDrawerProps) {
  if (!order) return null;

  const isSell = order.type === "sell";
  const beatLabel = isSell ? "-1p (sell)" : "+1p (buy)";
  const matchPrice = result?.matchPrice;
  const beatPrice = result?.beatPrice;

  return (
    <aside
      className="flex w-full flex-col rounded-lg border border-[#263147] bg-[#121826] lg:w-80 lg:shrink-0"
      aria-label="Market Check Drawer"
    >
      <div className="flex items-start justify-between gap-2 border-b border-[#263147] px-3 py-2.5">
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
            <h3 className="truncate text-xs font-semibold text-slate-100">
              Market Check
            </h3>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-slate-400" title={itemName}>
            {itemName}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-[#1a2335] hover:text-slate-100 disabled:opacity-50"
            title="Refresh market check"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-[#1a2335] hover:text-slate-100"
            aria-label="Close market check"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-3">
        <div className="flex items-center justify-between rounded-md border border-[#263147] bg-[#0b0f17] px-2.5 py-1.5 text-[11px]">
          <span className="text-slate-400">Your current price</span>
          <span className="font-mono font-semibold text-[#d4af37]">
            {order.platinum}p
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#38bdf8]" />
            Checking top In-Game offers...
          </div>
        ) : error ? (
          <div className="rounded-md border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200">
            {error}
          </div>
        ) : result ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={matchPrice === undefined}
                onClick={() => matchPrice !== undefined && onApplyPrice(matchPrice)}
                className="flex flex-col items-center justify-center gap-0.5 rounded-md border border-[#263147] bg-[#1a2335] px-2 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-[#d4af37]/60 hover:text-[#d4af37] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span>Match best</span>
                <span className="font-mono text-[11px] text-[#d4af37]">
                  {matchPrice !== undefined ? `${matchPrice}p` : "—"}
                </span>
              </button>

              <button
                type="button"
                disabled={beatPrice === undefined}
                onClick={() => beatPrice !== undefined && onApplyPrice(beatPrice)}
                className="flex flex-col items-center justify-center gap-0.5 rounded-md border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-2 py-2 text-xs font-medium text-[#38bdf8] transition-colors hover:bg-[#38bdf8]/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="flex items-center gap-1">
                  {isSell ? (
                    <TrendingDown className="h-3 w-3" />
                  ) : (
                    <TrendingUp className="h-3 w-3" />
                  )}
                  {beatLabel}
                </span>
                <span className="font-mono text-[11px]">
                  {beatPrice !== undefined ? `${beatPrice}p` : "—"}
                </span>
              </button>
            </div>

            <p className="text-[10px] leading-snug text-slate-400">
              Clicking a button only fills the inline price input for this order.
              Click <strong className="text-slate-200">Save</strong> manually to
              update warframe.market.
            </p>

            <div>
              <h4 className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Top 5 Competing In-Game
              </h4>
              {result.competitors.length === 0 ? (
                <div className="rounded-md border border-dashed border-[#263147] px-3 py-4 text-center text-[11px] text-slate-400">
                  No competing In-Game orders found.
                </div>
              ) : (
                <div className="divide-y divide-[#263147]/70 overflow-hidden rounded-md border border-[#263147] bg-[#0b0f17]">
                  {result.competitors.slice(0, 5).map((comp, idx) => (
                    <div
                      key={comp.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="font-mono text-[10px] text-slate-500">
                          {idx + 1}.
                        </span>
                        <span
                          className="truncate text-slate-200"
                          title={comp.user.ingameName}
                        >
                          {comp.user.ingameName}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono">
                        <span className="text-slate-500">×{comp.quantity}</span>
                        <span className="font-semibold text-[#d4af37]">
                          {comp.platinum}p
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
}
