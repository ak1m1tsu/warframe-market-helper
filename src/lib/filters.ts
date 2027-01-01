import type { ItemShort, Order, OrderType, OrderWithUser, UserStatus } from "../types/wfm";

export type StatusFilter = "ingame" | "online+" | "all";
export type BulkFilter = "all" | "single" | "bulk";
export type OrderSortField = "price" | "quantity" | "reputation" | "rank" | "status";
export type SortDirection = "asc" | "desc";

export interface OrderFilterOptions {
  statusFilter?: StatusFilter;
  bulkFilter?: BulkFilter;
  orderType: OrderType;
  rank?: number;
  charges?: number;
  subtype?: string;
  amberStars?: number;
  cyanStars?: number;
  sortBy?: OrderSortField;
  sortDir?: SortDirection;
}

const STATUS_WEIGHT: Record<UserStatus, number> = {
  ingame: 0,
  online: 1,
  invisible: 2,
};

export function hasItemRank(item?: ItemShort | null): boolean {
  return typeof item?.maxRank === "number" && item.maxRank > 0;
}

export function hasItemCharges(item?: ItemShort | null): boolean {
  return typeof item?.maxCharges === "number" && item.maxCharges > 0;
}

export function hasItemSubtypes(item?: ItemShort | null): boolean {
  return Array.isArray(item?.subtypes) && item.subtypes.length > 0;
}

export function hasItemAmberStars(item?: ItemShort | null): boolean {
  return typeof item?.maxAmberStars === "number" && item.maxAmberStars > 0;
}

export function hasItemCyanStars(item?: ItemShort | null): boolean {
  return typeof item?.maxCyanStars === "number" && item.maxCyanStars > 0;
}

export function hasItemBulk(item?: ItemShort | null): boolean {
  return item?.bulkTradable === true;
}

export function isBulkOrder(order: Pick<Order, "perTrade">): boolean {
  return (
    typeof order.perTrade === "number" &&
    Number.isFinite(order.perTrade) &&
    order.perTrade > 1
  );
}

export function getOrderPerTrade(order: Pick<Order, "perTrade">): number {
  return isBulkOrder(order) ? Math.floor(order.perTrade as number) : 1;
}

export function getOrderTradeTotal(
  order: Pick<Order, "platinum" | "perTrade">,
): number {
  return order.platinum * getOrderPerTrade(order);
}

export function formatOrderAttrTags(
  order: Pick<Order, "rank" | "charges" | "subtype" | "amberStars" | "cyanStars">,
): string[] {
  const tags: string[] = [];
  if (typeof order.rank === "number" && Number.isFinite(order.rank)) {
    tags.push(`R${order.rank}`);
  }
  if (typeof order.charges === "number" && Number.isFinite(order.charges)) {
    tags.push(`Charges ${order.charges}`);
  }
  if (typeof order.subtype === "string" && order.subtype.trim().length > 0) {
    tags.push(order.subtype.trim());
  }
  const hasAmber =
    typeof order.amberStars === "number" && Number.isFinite(order.amberStars);
  const hasCyan =
    typeof order.cyanStars === "number" && Number.isFinite(order.cyanStars);
  if (hasAmber || hasCyan) {
    tags.push(`${hasAmber ? order.amberStars : 0}A ${hasCyan ? order.cyanStars : 0}C`);
  }
  return tags;
}

export function getItemName(item: ItemShort): string {
  return item.i18n?.en?.name ?? item.slug.replace(/_/g, " ");
}

export function getItemAssetPaths(item?: ItemShort | null): {
  subIcon: string | undefined;
  thumb: string | null;
  icon: string | null;
} {
  return {
    subIcon: item?.i18n?.en?.subIcon?.trim() || undefined,
    thumb: item?.i18n?.en?.thumb ?? null,
    icon: item?.i18n?.en?.icon ?? null,
  };
}

export function getItemThumbUrl(item?: ItemShort | null): string | null {
  const thumb =
    item?.i18n?.en?.subIcon?.trim() ||
    item?.i18n?.en?.thumb ||
    item?.i18n?.en?.icon;
  if (!thumb) return null;
  if (thumb.startsWith("http://") || thumb.startsWith("https://")) {
    return thumb;
  }
  return `https://warframe.market/static/assets/${thumb.replace(/^\/+/, "")}`;
}

export function searchItems(
  items: ItemShort[],
  query: string,
  favorites: string[],
  limit = 40,
): ItemShort[] {
  const favSet = new Set(favorites);
  const trimmed = query.trim().toLowerCase();

  if (!trimmed) {
    const favItems: ItemShort[] = [];
    const rest: ItemShort[] = [];
    for (const item of items) {
      if (favSet.has(item.slug)) {
        favItems.push(item);
      } else if (favItems.length + rest.length < limit) {
        rest.push(item);
      }
    }
    return [...favItems, ...rest].slice(0, limit);
  }

  const exactOrPrefix: ItemShort[] = [];
  const nameSubstring: ItemShort[] = [];
  const slugOrTag: ItemShort[] = [];

  for (const item of items) {
    const name = getItemName(item).toLowerCase();
    const slug = item.slug.toLowerCase();
    if (name === trimmed || name.startsWith(trimmed)) {
      exactOrPrefix.push(item);
    } else if (name.includes(trimmed)) {
      nameSubstring.push(item);
    } else if (
      slug.includes(trimmed) ||
      item.tags.some((t) => t.toLowerCase().includes(trimmed))
    ) {
      slugOrTag.push(item);
    }
  }

  const sortTier = (tier: ItemShort[]) =>
    tier.sort((a, b) => {
      const aExact = getItemName(a).toLowerCase() === trimmed ? 0 : 1;
      const bExact = getItemName(b).toLowerCase() === trimmed ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aFav = favSet.has(a.slug) ? 0 : 1;
      const bFav = favSet.has(b.slug) ? 0 : 1;
      if (aFav !== bFav) return aFav - bFav;
      return getItemName(a).localeCompare(getItemName(b));
    });

  sortTier(exactOrPrefix);
  sortTier(nameSubstring);
  sortTier(slugOrTag);

  return [...exactOrPrefix, ...nameSubstring, ...slugOrTag].slice(0, limit);
}

const searchCacheByItems = new WeakMap<ItemShort[], Map<string, ItemShort[]>>();
const MAX_SEARCH_CACHE_ENTRIES = 100;

export function searchItemsCached(
  items: ItemShort[],
  query: string,
  favorites: string[],
  limit = 40,
): ItemShort[] {
  let cache = searchCacheByItems.get(items);
  if (!cache) {
    cache = new Map();
    searchCacheByItems.set(items, cache);
  }
  const key = `${query.trim().toLowerCase()}|${favorites.join(",")}|${limit}`;
  const hit = cache.get(key);
  if (hit) {
    return hit;
  }
  const result = searchItems(items, query, favorites, limit);
  if (cache.size >= MAX_SEARCH_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, result);
  return result;
}

export function filterAndSortOrders(
  orders: OrderWithUser[],
  opts: OrderFilterOptions,
): OrderWithUser[] {
  const statusFilter = opts.statusFilter ?? "ingame";
  const bulkFilter = opts.bulkFilter ?? "all";
  const sortBy: OrderSortField = opts.sortBy ?? "price";
  const sortDir: SortDirection =
    opts.sortDir ?? (opts.orderType === "sell" ? "asc" : "desc");
  const dirMult = sortDir === "asc" ? 1 : -1;

  const filtered = orders.filter((order) => {
    if (!order.visible) return false;
    if (order.type !== opts.orderType) return false;

    const status = order.user.status;
    if (statusFilter === "ingame" && status !== "ingame") return false;
    if (statusFilter === "online+" && status === "invisible") return false;

    if (bulkFilter === "single" && isBulkOrder(order)) return false;
    if (bulkFilter === "bulk" && !isBulkOrder(order)) return false;

    if (opts.rank !== undefined && order.rank !== opts.rank) return false;
    if (opts.charges !== undefined && order.charges !== opts.charges) return false;
    if (opts.subtype !== undefined && opts.subtype !== "" && order.subtype !== opts.subtype) {
      return false;
    }
    if (opts.amberStars !== undefined && order.amberStars !== opts.amberStars) {
      return false;
    }
    if (opts.cyanStars !== undefined && order.cyanStars !== opts.cyanStars) {
      return false;
    }

    return true;
  });

  const tieBreakPrice = (a: OrderWithUser, b: OrderWithUser) =>
    opts.orderType === "sell" ? a.platinum - b.platinum : b.platinum - a.platinum;

  return filtered.sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case "price":
        cmp = (a.platinum - b.platinum) * dirMult;
        break;
      case "quantity":
        cmp = (a.quantity - b.quantity) * dirMult;
        break;
      case "reputation":
        cmp = (a.user.reputation - b.user.reputation) * dirMult;
        break;
      case "status":
        cmp = (STATUS_WEIGHT[a.user.status] - STATUS_WEIGHT[b.user.status]) * dirMult;
        break;
      case "rank": {
        const aHas = typeof a.rank === "number" && Number.isFinite(a.rank);
        const bHas = typeof b.rank === "number" && Number.isFinite(b.rank);
        if (aHas && bHas) {
          cmp = ((a.rank as number) - (b.rank as number)) * dirMult;
        } else if (aHas !== bHas) {
          cmp = aHas ? -1 : 1;
        }
        break;
      }
    }

    if (cmp !== 0) return cmp;
    const priceTie = tieBreakPrice(a, b);
    if (priceTie !== 0) return priceTie;
    const statusTie = STATUS_WEIGHT[a.user.status] - STATUS_WEIGHT[b.user.status];
    if (statusTie !== 0) return statusTie;
    return b.user.reputation - a.user.reputation;
  });
}
