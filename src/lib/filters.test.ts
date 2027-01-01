import { describe, expect, it } from "vitest";
import type { ItemShort, OrderWithUser, UserStatus } from "../types/wfm";
import {
  filterAndSortOrders,
  formatOrderAttrTags,
  getItemAssetPaths,
  getItemThumbUrl,
  getOrderTradeTotal,
  hasItemBulk,
  hasItemCharges,
  hasItemRank,
  isBulkOrder,
  searchItems,
  searchItemsCached,
} from "./filters";

function makeItem(
  slug: string,
  name: string,
  tags: string[] = [],
): ItemShort {
  return {
    id: `id-${slug}`,
    slug,
    tags,
    i18n: { en: { name } },
  };
}

function makeOrder(
  id: string,
  overrides: Partial<OrderWithUser> & { status?: UserStatus } = {},
): OrderWithUser {
  const { status = "ingame", ...rest } = overrides;
  return {
    id,
    type: "sell",
    platinum: 50,
    quantity: 1,
    visible: true,
    itemId: "item-1",
    user: {
      id: `u-${id}`,
      ingameName: `User_${id}`,
      slug: `user_${id}`,
      reputation: 5,
      platform: "pc",
      crossplay: true,
      status,
    },
    ...rest,
  };
}

describe("searchItems", () => {
  const items: ItemShort[] = [
    makeItem("primed_flow", "Primed Flow", ["mod", "warframe"]),
    makeItem("flow", "Flow", ["mod"]),
    makeItem("my_flow_blueprint", "Arcane Flow Coil", ["arcane"]),
    makeItem("energy_siphon", "Energy Siphon", ["mod", "aura", "flow_tag"]),
    makeItem("rhino_prime_set", "Rhino Prime Set", ["prime", "set"]),
  ];

  it("shows favorites first when query is empty", () => {
    const res = searchItems(items, "", ["rhino_prime_set", "energy_siphon"], 3);
    expect(res.map((i) => i.slug)).toEqual([
      "energy_siphon",
      "rhino_prime_set",
      "primed_flow",
    ]);
  });

  it("ranks exact/prefix name matches > substring name matches > slug/tag matches", () => {
    const res = searchItems(items, "flow", []);
    expect(res.map((i) => i.slug)).toEqual([
      "flow",
      "my_flow_blueprint",
      "primed_flow",
      "energy_siphon",
    ]);
  });

  it("respects the limit parameter", () => {
    const res = searchItems(items, "flow", [], 2);
    expect(res).toHaveLength(2);
  });
});

describe("filterAndSortOrders", () => {
  const orders: OrderWithUser[] = [
    makeOrder("1", { type: "sell", platinum: 40, status: "ingame" }),
    makeOrder("2", { type: "sell", platinum: 25, status: "ingame" }),
    makeOrder("3", { type: "sell", platinum: 15, status: "online" }),
    makeOrder("4", { type: "sell", platinum: 10, status: "invisible" }),
    makeOrder("5", { type: "sell", platinum: 5, status: "ingame", visible: false }),
    makeOrder("6", { type: "buy", platinum: 20, status: "ingame" }),
    makeOrder("7", { type: "buy", platinum: 35, status: "ingame" }),
    makeOrder("8", { type: "buy", platinum: 50, status: "online" }),
  ];

  it("defaults to ingame status filter, excludes invisible orders, sorts sell ascending", () => {
    const res = filterAndSortOrders(orders, { orderType: "sell" });
    expect(res.map((o) => o.id)).toEqual(["2", "1"]);
  });

  it("includes online+ when specified", () => {
    const res = filterAndSortOrders(orders, {
      orderType: "sell",
      statusFilter: "online+",
    });
    expect(res.map((o) => o.id)).toEqual(["3", "2", "1"]);
  });

  it("includes all visible orders when statusFilter is all", () => {
    const res = filterAndSortOrders(orders, {
      orderType: "sell",
      statusFilter: "all",
    });
    expect(res.map((o) => o.id)).toEqual(["4", "3", "2", "1"]);
  });

  it("sorts buy orders descending by platinum", () => {
    const res = filterAndSortOrders(orders, {
      orderType: "buy",
      statusFilter: "online+",
    });
    expect(res.map((o) => o.id)).toEqual(["8", "7", "6"]);
  });

  it("filters by rank, subtype, amberStars, and cyanStars when specified", () => {
    const attrOrders: OrderWithUser[] = [
      makeOrder("a", { rank: 0, subtype: "intact", amberStars: 0, cyanStars: 1 }),
      makeOrder("b", { rank: 10, subtype: "radiant", amberStars: 1, cyanStars: 2 }),
      makeOrder("c", { rank: 10, subtype: "radiant", amberStars: 1, cyanStars: 0 }),
    ];

    expect(
      filterAndSortOrders(attrOrders, { orderType: "sell", rank: 0 }).map((o) => o.id),
    ).toEqual(["a"]);
    expect(
      filterAndSortOrders(attrOrders, { orderType: "sell", subtype: "radiant" }).map((o) => o.id),
    ).toEqual(["b", "c"]);
    expect(
      filterAndSortOrders(attrOrders, {
        orderType: "sell",
        rank: 10,
        amberStars: 1,
        cyanStars: 2,
      }).map((o) => o.id),
    ).toEqual(["b"]);
  });

  it("supports sorting by quantity, reputation, status, and rank", () => {
    const sortOrders: OrderWithUser[] = [
      makeOrder("1", { platinum: 50, quantity: 2, status: "online", rank: 0, user: { id: "u1", ingameName: "A", slug: "a", reputation: 10, platform: "pc", crossplay: true, status: "online" } }),
      makeOrder("2", { platinum: 40, quantity: 5, status: "ingame", rank: 10, user: { id: "u2", ingameName: "B", slug: "b", reputation: 30, platform: "pc", crossplay: true, status: "ingame" } }),
      makeOrder("3", { platinum: 60, quantity: 1, status: "invisible", rank: 5, user: { id: "u3", ingameName: "C", slug: "c", reputation: 5, platform: "pc", crossplay: true, status: "invisible" } }),
    ];

    expect(
      filterAndSortOrders(sortOrders, { orderType: "sell", statusFilter: "all", sortBy: "quantity", sortDir: "desc" }).map((o) => o.id),
    ).toEqual(["2", "1", "3"]);
    expect(
      filterAndSortOrders(sortOrders, { orderType: "sell", statusFilter: "all", sortBy: "reputation", sortDir: "desc" }).map((o) => o.id),
    ).toEqual(["2", "1", "3"]);
    expect(
      filterAndSortOrders(sortOrders, { orderType: "sell", statusFilter: "all", sortBy: "status", sortDir: "asc" }).map((o) => o.id),
    ).toEqual(["2", "1", "3"]);
    expect(
      filterAndSortOrders(sortOrders, { orderType: "sell", statusFilter: "all", sortBy: "rank", sortDir: "desc" }).map((o) => o.id),
    ).toEqual(["2", "3", "1"]);
  });
});

describe("attribute guards and cached search", () => {
  it("detects rank only when maxRank > 0", () => {
    expect(hasItemRank(undefined)).toBe(false);
    expect(hasItemRank(null)).toBe(false);
    expect(hasItemRank(makeItem("a", "A"))).toBe(false);
    expect(hasItemRank({ ...makeItem("b", "B"), maxRank: null as unknown as undefined })).toBe(false);
    expect(hasItemRank({ ...makeItem("c", "C"), maxRank: 0 })).toBe(false);
    expect(hasItemRank({ ...makeItem("d", "D"), maxRank: 5 })).toBe(true);
  });

  it("formats attr tags without null or spurious star tags", () => {
    expect(
      formatOrderAttrTags({
        rank: null as unknown as undefined,
        subtype: null as unknown as undefined,
        amberStars: null as unknown as undefined,
        cyanStars: null as unknown as undefined,
      }),
    ).toEqual([]);
    expect(formatOrderAttrTags({ rank: 0, subtype: "radiant", amberStars: 1, cyanStars: undefined })).toEqual([
      "R0",
      "radiant",
      "1A 0C",
    ]);
  });

  it("returns cached search results for identical inputs", () => {
    const items = [makeItem("flow", "Flow"), makeItem("blind_rage", "Blind Rage")];
    const first = searchItemsCached(items, "flow", [], 10);
    const second = searchItemsCached(items, "flow", [], 10);
    expect(second).toBe(first);
  });

  it("supports bulk helpers and bulkFilter", () => {
    expect(hasItemBulk(undefined)).toBe(false);
    expect(hasItemBulk({ ...makeItem("a", "A"), bulkTradable: false })).toBe(false);
    expect(hasItemBulk({ ...makeItem("b", "B"), bulkTradable: true })).toBe(true);

    expect(isBulkOrder({ perTrade: undefined })).toBe(false);
    expect(isBulkOrder({ perTrade: 1 })).toBe(false);
    expect(isBulkOrder({ perTrade: 6 })).toBe(true);

    expect(getOrderTradeTotal({ platinum: 5, perTrade: undefined })).toBe(5);
    expect(getOrderTradeTotal({ platinum: 5, perTrade: 1 })).toBe(5);
    expect(getOrderTradeTotal({ platinum: 5, perTrade: 6 })).toBe(30);

    const mixed: OrderWithUser[] = [
      makeOrder("single", { platinum: 10, perTrade: 1 }),
      makeOrder("none", { platinum: 15 }),
      makeOrder("bulk", { platinum: 5, perTrade: 6, quantity: 12 }),
    ];

    expect(
      filterAndSortOrders(mixed, { orderType: "sell", bulkFilter: "all" }).map((o) => o.id),
    ).toEqual(["bulk", "single", "none"]);
    expect(
      filterAndSortOrders(mixed, { orderType: "sell", bulkFilter: "single" }).map((o) => o.id),
    ).toEqual(["single", "none"]);
    expect(
      filterAndSortOrders(mixed, { orderType: "sell", bulkFilter: "bulk" }).map((o) => o.id),
    ).toEqual(["bulk"]);
  });

  it("prefers subIcon for part asset paths and thumbnails, falling back to thumb/icon for sets", () => {
    const bp: ItemShort = {
      id: "bp-1",
      slug: "tipedo_prime_blueprint",
      tags: ["prime", "blueprint"],
      i18n: {
        en: {
          name: "Tipedo Prime Blueprint",
          icon: "items/images/en/tipedo_prime_set.png",
          thumb: "items/images/en/thumbs/tipedo_prime_set.png",
          subIcon: "sub_icons/blueprint_128x128.png",
        },
      },
    };
    const set: ItemShort = {
      id: "set-1",
      slug: "tipedo_prime_set",
      tags: ["prime", "set"],
      i18n: {
        en: {
          name: "Tipedo Prime Set",
          icon: "items/images/en/tipedo_prime_set.png",
          thumb: "items/images/en/thumbs/tipedo_prime_set.png",
        },
      },
    };

    expect(getItemAssetPaths(bp)).toEqual({
      subIcon: "sub_icons/blueprint_128x128.png",
      thumb: "items/images/en/thumbs/tipedo_prime_set.png",
      icon: "items/images/en/tipedo_prime_set.png",
    });
    expect(getItemAssetPaths(set)).toEqual({
      subIcon: undefined,
      thumb: "items/images/en/thumbs/tipedo_prime_set.png",
      icon: "items/images/en/tipedo_prime_set.png",
    });

    expect(getItemThumbUrl(bp)).toBe(
      "https://warframe.market/static/assets/sub_icons/blueprint_128x128.png",
    );
    expect(getItemThumbUrl(set)).toBe(
      "https://warframe.market/static/assets/items/images/en/thumbs/tipedo_prime_set.png",
    );
  });

  it("supports charges guards, tags, and filtering including charges: 0", () => {
    expect(hasItemCharges(undefined)).toBe(false);
    expect(hasItemCharges({ ...makeItem("a", "A"), maxCharges: 0 })).toBe(false);
    expect(hasItemCharges({ ...makeItem("b", "B"), maxCharges: 3 })).toBe(true);

    expect(formatOrderAttrTags({ charges: 0 })).toEqual(["Charges 0"]);
    expect(formatOrderAttrTags({ charges: 3 })).toEqual(["Charges 3"]);

    const chargedOrders: OrderWithUser[] = [
      makeOrder("c0", { charges: 0 }),
      makeOrder("c3", { charges: 3 }),
      makeOrder("cn", {}),
    ];
    expect(
      filterAndSortOrders(chargedOrders, { orderType: "sell", charges: 0 }).map((o) => o.id),
    ).toEqual(["c0"]);
    expect(
      filterAndSortOrders(chargedOrders, { orderType: "sell", charges: 3 }).map((o) => o.id),
    ).toEqual(["c3"]);
  });
});
