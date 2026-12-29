import type { OrderWithUser } from "../types/wfm";

export function formatOrderAttrs(
  order: Pick<OrderWithUser, "rank" | "subtype" | "amberStars" | "cyanStars">,
): string {
  const parts: string[] = [];
  if (order.rank !== undefined) {
    parts.push(` (rank ${order.rank})`);
  }
  if (order.subtype) {
    parts.push(` (${order.subtype})`);
  }
  if (order.amberStars !== undefined || order.cyanStars !== undefined) {
    parts.push(` (${order.amberStars ?? 0}A ${order.cyanStars ?? 0}C)`);
  }
  return parts.join("");
}

export function buildWhisper(order: OrderWithUser, itemName: string): string {
  const verb = order.type === "sell" ? "buy" : "sell";
  const attrs = formatOrderAttrs(order);
  return `/w ${order.user.ingameName} Hi! I want to ${verb}: "${itemName}${attrs}" for ${order.platinum} platinum. (warframe.market)`;
}
