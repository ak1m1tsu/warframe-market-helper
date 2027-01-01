import type { OrderWithUser } from "../types/wfm";
import { getOrderPerTrade, isBulkOrder } from "./filters";

export function formatOrderAttrs(
  order: Pick<OrderWithUser, "rank" | "charges" | "subtype" | "amberStars" | "cyanStars">,
): string {
  const parts: string[] = [];
  if (typeof order.rank === "number" && Number.isFinite(order.rank)) {
    parts.push(` (rank ${order.rank})`);
  }
  if (typeof order.charges === "number" && Number.isFinite(order.charges)) {
    parts.push(` (charges ${order.charges})`);
  }
  if (typeof order.subtype === "string" && order.subtype.trim().length > 0) {
    parts.push(` (${order.subtype.trim()})`);
  }
  const hasAmber =
    typeof order.amberStars === "number" && Number.isFinite(order.amberStars);
  const hasCyan =
    typeof order.cyanStars === "number" && Number.isFinite(order.cyanStars);
  if (hasAmber || hasCyan) {
    parts.push(` (${hasAmber ? order.amberStars : 0}A ${hasCyan ? order.cyanStars : 0}C)`);
  }
  return parts.join("");
}

export function buildWhisper(order: OrderWithUser, itemName: string): string {
  const verb = order.type === "sell" ? "buy" : "sell";
  const attrs = formatOrderAttrs(order);
  if (isBulkOrder(order)) {
    const perTrade = getOrderPerTrade(order);
    const total = order.platinum * perTrade;
    return `/w ${order.user.ingameName} Hi! I want to ${verb}: ${perTrade}x "${itemName}${attrs}" for ${total} platinum (${order.platinum}p each). (warframe.market)`;
  }
  return `/w ${order.user.ingameName} Hi! I want to ${verb}: "${itemName}${attrs}" for ${order.platinum} platinum. (warframe.market)`;
}
