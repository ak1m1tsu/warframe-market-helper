import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import type {
  ItemShort,
  OrderType,
  OrderWithUser,
  UserStatus,
} from "../types/wfm";
import {
  filterAndSortOrders,
  formatOrderAttrTags,
  getOrderPerTrade,
  getOrderTradeTotal,
  hasItemAmberStars,
  hasItemBulk,
  hasItemCharges,
  hasItemCyanStars,
  hasItemRank,
  hasItemSubtypes,
  isBulkOrder,
  type BulkFilter,
  type OrderSortField,
  type SortDirection,
  type StatusFilter,
} from "../lib/filters";
import { buildWhisper } from "../lib/whisper";

export interface CompareTarget {
  orderId?: string;
  orderType: OrderType;
  platinum: number | null;
  perTrade?: number;
  rank?: number;
  charges?: number;
  subtype?: string;
  amberStars?: number;
  cyanStars?: number;
}

export interface MarketComparePanelProps {
  resetKey: string;
  target: CompareTarget;
  item?: ItemShort | null;
  itemName: string;
  currentUserId: string | null;
  orders: OrderWithUser[];
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
  fromCache: boolean;
  title?: string;
  quickFillHint?: string;
  listMaxHeightClass?: string;
  className?: string;
  onClose?: () => void;
  onRefresh: (force: boolean) => void;
  onApplyPrice: (price: number) => void;
  onCopyWhisper?: (text: string, traderName: string) => Promise<void>;
}

const STATUS_DOT: Record<UserStatus, string> = {
  ingame: "bg-ingame",
  online: "bg-online",
  invisible: "bg-invisible",
};

function formatAge(timestampMs: number, nowMs: number): string {
  const secs = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (secs < 5) return "just now";
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  return `${mins}m ago`;
}

function formatNumericTarget(value?: number): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function formatSubtypeTarget(value?: string): string {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : "";
}

export function MarketComparePanel({
  resetKey,
  target,
  item,
  itemName,
  currentUserId,
  orders,
  loading,
  error,
  fetchedAt,
  fromCache,
  title = "Compare",
  quickFillHint = "Quick-fill only updates the input; click Save manually.",
  listMaxHeightClass = "max-h-[540px]",
  className = "",
  onClose,
  onRefresh,
  onApplyPrice,
  onCopyWhisper,
}: MarketComparePanelProps) {
  const [orderType, setOrderType] = useState<OrderType>(target.orderType);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ingame");
  const [bulkFilter, setBulkFilter] = useState<BulkFilter>("all");
  const [rankFilter, setRankFilter] = useState<string>(() =>
    formatNumericTarget(target.rank),
  );
  const [chargesFilter, setChargesFilter] = useState<string>(() =>
    formatNumericTarget(target.charges),
  );
  const [subtypeFilter, setSubtypeFilter] = useState<string>(() =>
    formatSubtypeTarget(target.subtype),
  );
  const [amberFilter, setAmberFilter] = useState<string>(() =>
    formatNumericTarget(target.amberStars),
  );
  const [cyanFilter, setCyanFilter] = useState<string>(() =>
    formatNumericTarget(target.cyanStars),
  );
  const [sortBy, setSortBy] = useState<OrderSortField>("price");
  const [sortDir, setSortDir] = useState<SortDirection>(
    target.orderType === "buy" ? "desc" : "asc",
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const sortByRef = useRef<OrderSortField>(sortBy);

  useEffect(() => {
    sortByRef.current = sortBy;
  }, [sortBy]);

  useEffect(() => {
    setOrderType(target.orderType);
    setStatusFilter("ingame");
    setBulkFilter("all");
    setRankFilter(formatNumericTarget(target.rank));
    setChargesFilter(formatNumericTarget(target.charges));
    setSubtypeFilter(formatSubtypeTarget(target.subtype));
    setAmberFilter(formatNumericTarget(target.amberStars));
    setCyanFilter(formatNumericTarget(target.cyanStars));
    setSortBy("price");
    setSortDir(target.orderType === "sell" ? "asc" : "desc");
  }, [resetKey]);

  useEffect(() => {
    setOrderType(target.orderType);
    if (sortByRef.current === "price") {
      setSortDir(target.orderType === "sell" ? "asc" : "desc");
    }
  }, [target.orderType]);

  useEffect(() => {
    setRankFilter(formatNumericTarget(target.rank));
  }, [target.rank]);

  useEffect(() => {
    setChargesFilter(formatNumericTarget(target.charges));
  }, [target.charges]);

  useEffect(() => {
    setSubtypeFilter(formatSubtypeTarget(target.subtype));
  }, [target.subtype]);

  useEffect(() => {
    setAmberFilter(formatNumericTarget(target.amberStars));
  }, [target.amberStars]);

  useEffect(() => {
    setCyanFilter(formatNumericTarget(target.cyanStars));
  }, [target.cyanStars]);

  useEffect(() => {
    if (!fetchedAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, [fetchedAt]);

  const showRank = hasItemRank(item);
  const showCharges = hasItemCharges(item);
  const showSubtypes = hasItemSubtypes(item);
  const showAmber = hasItemAmberStars(item);
  const showCyan = hasItemCyanStars(item);
  const showBulk = hasItemBulk(item) || orders.some(isBulkOrder);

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

  const bestPrice = useMemo(() => {
    const competing = filteredOrders.filter(
      (o) =>
        (!target.orderId || o.id !== target.orderId) &&
        (!currentUserId || o.user.id !== currentUserId),
    );
    if (competing.length === 0) return undefined;
    const prices = competing.map((o) => o.platinum);
    return orderType === "sell" ? Math.min(...prices) : Math.max(...prices);
  }, [filteredOrders, target.orderId, currentUserId, orderType]);

  const isTargetSell = target.orderType === "sell";
  const isComparingSameSide = orderType === target.orderType;
  const beatLabel = orderType === "sell" ? "-1p (sell)" : "+1p (buy)";
  const matchPrice = bestPrice;
  const beatPrice =
    bestPrice !== undefined
      ? orderType === "sell"
        ? Math.max(1, bestPrice - 1)
        : bestPrice + 1
      : undefined;
  const hasMatch = typeof matchPrice === "number" && Number.isFinite(matchPrice);
  const hasBeat = typeof beatPrice === "number" && Number.isFinite(beatPrice);
  const targetHasPrice =
    typeof target.platinum === "number" &&
    Number.isFinite(target.platinum) &&
    target.platinum >= 1;
  const targetPerTrade =
    typeof target.perTrade === "number" &&
    Number.isFinite(target.perTrade) &&
    target.perTrade > 1
      ? Math.floor(target.perTrade)
      : 1;
  const targetIsBulk = targetPerTrade > 1;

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

  async function handleCopy(comp: OrderWithUser) {
    if (!onCopyWhisper) return;
    const whisper = buildWhisper(comp, itemName);
    await onCopyWhisper(whisper, comp.user.ingameName);
    setCopiedId(comp.id);
    window.setTimeout(() => {
      setCopiedId((current) => (current === comp.id ? null : current));
    }, 1500);
  }

  return (
    <div className={`flex flex-col ${className}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-border px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase ${
                isTargetSell
                  ? "bg-cyan/15 text-cyan"
                  : "bg-ingame/15 text-[#86efac]"
              }`}
            >
              {target.orderType}
            </span>
            <h3 className="truncate text-sm font-semibold text-foreground">
              {title}
            </h3>
            <span className="rounded border border-border bg-canvas px-1.5 py-0.5 text-[11px] text-muted">
              {filteredOrders.length}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <span className="truncate" title={itemName}>
              {itemName}
            </span>
            {fetchedAt && (
              <span
                className={`rounded border px-1 py-0.2 text-[10px] ${
                  fromCache
                    ? "border-border bg-canvas text-muted"
                    : "border-ingame/40 bg-ingame/10 text-[#86efac]"
                }`}
              >
                {fromCache
                  ? `Cached ${formatAge(fetchedAt, nowMs)}`
                  : `Live ${formatAge(fetchedAt, nowMs)}`}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onRefresh(true)}
            disabled={loading}
            className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-foreground disabled:opacity-50"
            title="Refresh live offers"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-foreground"
              aria-label="Close compare panel"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2.5 p-3">
        {/* Your current price */}
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center justify-between border border-border bg-canvas px-2.5 py-1.5 text-xs"
        >
          <span className="text-muted">Your price</span>
          <span className="font-mono font-semibold text-gold">
            {targetHasPrice ? (
              <>
                {target.platinum}p
                {targetIsBulk && (
                  <span className="ml-1.5 font-normal text-muted">
                    ({(target.platinum as number) * targetPerTrade}p / ×
                    {targetPerTrade})
                  </span>
                )}
              </>
            ) : (
              "—"
            )}
          </span>
        </div>

        {/* Quick-fill buttons */}
        {isComparingSameSide && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!hasMatch}
                onClick={() => hasMatch && onApplyPrice(matchPrice)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex flex-col items-center justify-center border border-border bg-elevated px-2 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-gold/60 hover:text-gold disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="text-[11px] text-muted">Match best</span>
                <span className="font-mono text-sm font-semibold text-gold">
                  {hasMatch ? `${matchPrice}p` : "—"}
                </span>
              </button>

              <button
                type="button"
                disabled={!hasBeat}
                onClick={() => hasBeat && onApplyPrice(beatPrice)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex flex-col items-center justify-center border border-cyan/40 bg-cyan/10 px-2 py-1.5 text-xs font-medium text-cyan transition-colors hover:bg-cyan/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="flex items-center gap-1 text-[11px]">
                  {orderType === "sell" ? (
                    <TrendingDown className="h-3 w-3" />
                  ) : (
                    <TrendingUp className="h-3 w-3" />
                  )}
                  {beatLabel}
                </span>
                <span className="font-mono text-sm font-semibold">
                  {hasBeat ? `${beatPrice}p` : "—"}
                </span>
              </button>
            </div>
            <p className="text-[11px] leading-snug text-muted">{quickFillHint}</p>
          </>
        )}

        {/* Compact Filters & Sort */}
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="space-y-2 border border-border bg-canvas p-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex border border-border bg-surface p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => handleOrderTypeChange("sell")}
                className={`rounded px-2 py-0.5 font-semibold transition-colors ${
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
                className={`rounded px-2 py-0.5 font-semibold transition-colors ${
                  orderType === "buy"
                    ? "bg-ingame/20 text-[#86efac]"
                    : "text-muted hover:text-foreground"
                }`}
              >
                Buyers
              </button>
            </div>

            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex border border-border bg-surface p-0.5 text-[11px]"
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
                  className={`rounded px-1.5 py-0.5 font-medium transition-colors ${
                    statusFilter === opt.id
                      ? "bg-elevated text-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {showBulk && (
              <select
                value={bulkFilter}
                onChange={(e) => setBulkFilter(e.target.value as BulkFilter)}
                aria-label="Filter by trade type"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="all">Trade: Any</option>
                <option value="single">Single</option>
                <option value="bulk">Bulk</option>
              </select>
            )}

            {showRank && item?.maxRank != null && (
              <select
                value={rankFilter}
                onChange={(e) => setRankFilter(e.target.value)}
                aria-label="Filter by rank"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="">Rank: Any</option>
                {Array.from({ length: item.maxRank + 1 }).map((_, r) => (
                  <option key={r} value={String(r)}>
                    R{r}
                  </option>
                ))}
              </select>
            )}

            {showCharges && item?.maxCharges != null && (
              <select
                value={chargesFilter}
                onChange={(e) => setChargesFilter(e.target.value)}
                aria-label="Filter by charges"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="">Charges: Any</option>
                {Array.from({ length: item.maxCharges + 1 }).map((_, c) => (
                  <option key={c} value={String(c)}>
                    Charges {c}
                  </option>
                ))}
              </select>
            )}

            {showSubtypes && item?.subtypes && (
              <select
                value={subtypeFilter}
                onChange={(e) => setSubtypeFilter(e.target.value)}
                aria-label="Filter by subtype"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="">Subtype: Any</option>
                {item.subtypes.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}

            {showAmber && item?.maxAmberStars != null && (
              <select
                value={amberFilter}
                onChange={(e) => setAmberFilter(e.target.value)}
                aria-label="Filter by amber stars"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="">Amber: Any</option>
                {Array.from({ length: item.maxAmberStars + 1 }).map((_, n) => (
                  <option key={n} value={String(n)}>
                    {n}A
                  </option>
                ))}
              </select>
            )}

            {showCyan && item?.maxCyanStars != null && (
              <select
                value={cyanFilter}
                onChange={(e) => setCyanFilter(e.target.value)}
                aria-label="Filter by cyan stars"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="">Cyan: Any</option>
                {Array.from({ length: item.maxCyanStars + 1 }).map((_, n) => (
                  <option key={n} value={String(n)}>
                    {n}C
                  </option>
                ))}
              </select>
            )}

            <div className="ml-auto flex items-center gap-1">
              <select
                value={sortBy === "rank" && !showRank ? "price" : sortBy}
                onChange={(e) => handleSortChange(e.target.value as OrderSortField)}
                aria-label="Sort offers"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface px-1.5 py-1 text-foreground outline-none focus:border-cyan"
              >
                <option value="price">Price</option>
                <option value="quantity">Qty</option>
                <option value="reputation">Rep</option>
                <option value="status">Status</option>
                {showRank && <option value="rank">Rank</option>}
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-surface p-1 text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
                title={sortDir === "asc" ? "Ascending" : "Descending"}
                aria-label="Toggle sort direction"
              >
                {sortDir === "asc" ? (
                  <ArrowUp className="h-3 w-3" />
                ) : (
                  <ArrowDown className="h-3 w-3" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* All Matching Offers List */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-cyan" />
            Loading market offers...
          </div>
        ) : error ? (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200"
          >
            {error}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-dashed border-border px-3 py-5 text-center text-xs text-muted"
          >
            No matching orders found.
          </div>
        ) : (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className={`${listMaxHeightClass} divide-y divide-border/70 overflow-y-auto border border-border bg-canvas`}
          >
            {filteredOrders.map((comp) => {
              const isMine =
                Boolean(target.orderId && comp.id === target.orderId) ||
                Boolean(currentUserId && comp.user.id === currentUserId);
              const attrTags = formatOrderAttrTags(comp);
              const bulk = isBulkOrder(comp);
              const perTrade = getOrderPerTrade(comp);
              const tradeTotal = getOrderTradeTotal(comp);
              const isCopied = copiedId === comp.id;

              return (
                <div
                  key={comp.id}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs transition-colors ${
                    isMine ? "bg-gold/10" : "hover:bg-elevated/50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[comp.user.status]}`}
                        title={comp.user.status}
                      />
                      <span
                        className={`truncate font-medium ${
                          isMine ? "text-gold" : "text-foreground"
                        }`}
                        title={comp.user.ingameName}
                      >
                        {comp.user.ingameName}
                      </span>
                      {isMine && (
                        <span className="shrink-0 rounded border border-gold/40 bg-gold/15 px-1 text-[10px] font-semibold text-gold">
                          You
                        </span>
                      )}
                      <span className="flex shrink-0 items-center gap-0.5 text-[10px] text-muted">
                        <Star className="h-2.5 w-2.5 text-gold/80" />
                        {comp.user.reputation}
                      </span>
                    </div>

                    {(bulk || attrTags.length > 0) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 pl-3">
                        {bulk && (
                          <span className="rounded border border-gold/40 bg-gold/10 px-1 text-[10px] font-medium text-gold">
                            Bulk ×{perTrade}
                          </span>
                        )}
                        {attrTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded border border-border bg-surface px-1 text-[10px] text-cyan"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px] text-muted">
                      ×{comp.quantity}
                    </span>
                    <div className="text-right font-mono leading-tight">
                      {bulk ? (
                        <>
                          <div className="font-semibold text-gold">{tradeTotal}p</div>
                          <div className="text-[10px] text-muted">
                            {comp.platinum}p×{perTrade}
                          </div>
                        </>
                      ) : (
                        <span className="font-semibold text-gold">
                          {comp.platinum}p
                        </span>
                      )}
                    </div>
                    {!isMine && onCopyWhisper ? (
                      <button
                        type="button"
                        onClick={() => handleCopy(comp)}
                        style={{ borderRadius: "var(--ui-radius)" }}
                        className={`inline-flex items-center border p-1 transition-colors ${
                          isCopied
                            ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                            : "border-cyan/40 bg-cyan/10 text-cyan hover:bg-cyan/20"
                        }`}
                        title="Copy whisper"
                        aria-label={`Copy whisper for ${comp.user.ingameName}`}
                      >
                        {isCopied ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    ) : (
                      <span className="w-[22px]" aria-hidden="true" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
