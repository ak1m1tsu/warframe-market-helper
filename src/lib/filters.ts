import type { ItemShort, OrderType, OrderWithUser } from "../types/wfm";

export type StatusFilter = "ingame" | "online+" | "all";

export interface OrderFilterOptions {
  statusFilter?: StatusFilter;
  orderType: OrderType;
  rank?: number;
  subtype?: string;
  amberStars?: number;
  cyanStars?: number;
}

export function getItemName(item: ItemShort): string {
  return item.i18n?.en?.name ?? item.slug.replace(/_/g, " ");
}

export function getItemThumbUrl(item?: ItemShort): string | null {
  const thumb = item?.i18n?.en?.thumb ?? item?.i18n?.en?.icon;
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

export function filterAndSortOrders(
  orders: OrderWithUser[],
  opts: OrderFilterOptions,
): OrderWithUser[] {
  const statusFilter = opts.statusFilter ?? "ingame";

  const filtered = orders.filter((order) => {
    if (!order.visible) return false;
    if (order.type !== opts.orderType) return false;

    const status = order.user.status;
    if (statusFilter === "ingame" && status !== "ingame") return false;
    if (statusFilter === "online+" && status === "invisible") return false;

    if (opts.rank !== undefined && order.rank !== opts.rank) return false;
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

  return filtered.sort((a, b) => {
    if (opts.orderType === "sell") {
      return a.platinum - b.platinum;
    }
    return b.platinum - a.platinum;
  });
}
