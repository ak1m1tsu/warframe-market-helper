import type { OrderWithUser } from "../types/wfm";

export interface CachedOrdersEntry {
  orders: OrderWithUser[];
  fetchedAt: number;
}

const ordersCache = new Map<string, CachedOrdersEntry>();

export function getCachedOrders(
  slug: string,
  ttlMs: number,
): CachedOrdersEntry | null {
  const entry = ordersCache.get(slug);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > ttlMs) {
    ordersCache.delete(slug);
    return null;
  }
  return entry;
}

export function setCachedOrders(slug: string, orders: OrderWithUser[]): CachedOrdersEntry {
  const entry: CachedOrdersEntry = {
    orders,
    fetchedAt: Date.now(),
  };
  ordersCache.set(slug, entry);
  return entry;
}

export function invalidateOrdersCache(slug?: string): void {
  if (slug) {
    ordersCache.delete(slug);
  } else {
    ordersCache.clear();
  }
}
