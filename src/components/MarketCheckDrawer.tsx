import type { ItemShort, Order, OrderWithUser } from "../types/wfm";
import { MarketComparePanel } from "./MarketComparePanel";

interface MarketCheckDrawerProps {
  order: Order | null;
  item?: ItemShort | null;
  itemName: string;
  currentUserId: string | null;
  orders: OrderWithUser[];
  loading: boolean;
  error: string | null;
  fetchedAt: number | null;
  fromCache: boolean;
  onClose: () => void;
  onRefresh: (force: boolean) => void;
  onApplyPrice: (price: number) => void;
  onCopyWhisper: (text: string, traderName: string) => Promise<void>;
}

export function MarketCheckDrawer({
  order,
  item,
  itemName,
  currentUserId,
  orders,
  loading,
  error,
  fetchedAt,
  fromCache,
  onClose,
  onRefresh,
  onApplyPrice,
  onCopyWhisper,
}: MarketCheckDrawerProps) {
  if (!order) return null;

  return (
    <aside
      style={{ borderRadius: "var(--ui-radius)" }}
      className="flex w-full flex-col border border-border bg-surface lg:w-[440px] lg:shrink-0"
      aria-label="Compare Drawer"
    >
      <MarketComparePanel
        resetKey={order.id}
        target={{
          orderId: order.id,
          orderType: order.type,
          platinum: order.platinum,
          perTrade: order.perTrade,
          rank: order.rank,
          charges: order.charges,
          subtype: order.subtype,
          amberStars: order.amberStars,
          cyanStars: order.cyanStars,
        }}
        item={item}
        itemName={itemName}
        currentUserId={currentUserId}
        orders={orders}
        loading={loading}
        error={error}
        fetchedAt={fetchedAt}
        fromCache={fromCache}
        title="Compare"
        quickFillHint="Quick-fill only updates the input; click Save manually."
        listMaxHeightClass="max-h-[540px]"
        onClose={onClose}
        onRefresh={onRefresh}
        onApplyPrice={onApplyPrice}
        onCopyWhisper={onCopyWhisper}
      />
    </aside>
  );
}
