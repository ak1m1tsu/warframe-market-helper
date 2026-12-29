import { describe, expect, it } from "vitest";
import type { ItemShort, OrderWithUser, UserStatus } from "../types/wfm";
import { filterAndSortOrders, searchItems } from "./filters";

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
});
