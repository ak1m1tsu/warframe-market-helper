import { describe, expect, it } from "vitest";
import type { OrderWithUser } from "../types/wfm";
import { buildWhisper } from "./whisper";

function makeOrder(overrides: Partial<OrderWithUser> = {}): OrderWithUser {
  return {
    id: "order-1",
    type: "sell",
    platinum: 45,
    quantity: 1,
    visible: true,
    itemId: "item-1",
    user: {
      id: "user-1",
      ingameName: "TennoTrader",
      slug: "tennotrader",
      reputation: 12,
      platform: "pc",
      crossplay: true,
      status: "ingame",
    },
    ...overrides,
  };
}

describe("buildWhisper", () => {
  it("builds a buy whisper for a sell order", () => {
    const order = makeOrder({ type: "sell", platinum: 120 });
    expect(buildWhisper(order, "Rhino Prime Set")).toBe(
      '/w TennoTrader Hi! I want to buy: "Rhino Prime Set" for 120 platinum. (warframe.market)',
    );
  });

  it("builds a sell whisper for a buy order", () => {
    const order = makeOrder({ type: "buy", platinum: 85 });
    expect(buildWhisper(order, "Ash Prime Set")).toBe(
      '/w TennoTrader Hi! I want to sell: "Ash Prime Set" for 85 platinum. (warframe.market)',
    );
  });

  it("appends rank attribute when defined including rank 0", () => {
    const r0 = makeOrder({ rank: 0, platinum: 10 });
    expect(buildWhisper(r0, "Blind Rage")).toBe(
      '/w TennoTrader Hi! I want to buy: "Blind Rage (rank 0)" for 10 platinum. (warframe.market)',
    );

    const r10 = makeOrder({ rank: 10, platinum: 95 });
    expect(buildWhisper(r10, "Blind Rage")).toBe(
      '/w TennoTrader Hi! I want to buy: "Blind Rage (rank 10)" for 95 platinum. (warframe.market)',
    );
  });

  it("appends subtype attribute when present", () => {
    const order = makeOrder({ subtype: "crafted", platinum: 25 });
    expect(buildWhisper(order, "Voidrig Casing")).toBe(
      '/w TennoTrader Hi! I want to buy: "Voidrig Casing (crafted)" for 25 platinum. (warframe.market)',
    );
  });

  it("appends amber and cyan stars with zero defaults when either is defined", () => {
    const both = makeOrder({ amberStars: 1, cyanStars: 2, platinum: 15 });
    expect(buildWhisper(both, "Anasa Ayatan Sculpture")).toBe(
      '/w TennoTrader Hi! I want to buy: "Anasa Ayatan Sculpture (1A 2C)" for 15 platinum. (warframe.market)',
    );

    const amberOnly = makeOrder({ amberStars: 1, platinum: 12 });
    expect(buildWhisper(amberOnly, "Anasa Ayatan Sculpture")).toBe(
      '/w TennoTrader Hi! I want to buy: "Anasa Ayatan Sculpture (1A 0C)" for 12 platinum. (warframe.market)',
    );

    const cyanOnly = makeOrder({ cyanStars: 3, platinum: 8 });
    expect(buildWhisper(cyanOnly, "Vaya Ayatan Sculpture")).toBe(
      '/w TennoTrader Hi! I want to buy: "Vaya Ayatan Sculpture (0A 3C)" for 8 platinum. (warframe.market)',
    );
  });

  it("combines multiple attributes in order: rank, subtype, stars", () => {
    const order = makeOrder({
      type: "buy",
      rank: 3,
      subtype: "exceptional",
      amberStars: 1,
      cyanStars: 1,
      platinum: 50,
    });
    expect(buildWhisper(order, "Custom Item")).toBe(
      '/w TennoTrader Hi! I want to sell: "Custom Item (rank 3) (exceptional) (1A 1C)" for 50 platinum. (warframe.market)',
    );
  });

  it("ignores null optional attributes so non-mods never show rank null or 0A 0C", () => {
    const order = makeOrder({
      type: "sell",
      platinum: 30,
      rank: null as unknown as undefined,
      subtype: null as unknown as undefined,
      amberStars: null as unknown as undefined,
      cyanStars: null as unknown as undefined,
    });
    expect(buildWhisper(order, "Nikana Prime Set")).toBe(
      '/w TennoTrader Hi! I want to buy: "Nikana Prime Set" for 30 platinum. (warframe.market)',
    );
  });

  it("formats bulk whispers with perTrade quantity, total X=N*M, and unit price", () => {
    const bulkSell = makeOrder({
      type: "sell",
      platinum: 5,
      perTrade: 6,
      quantity: 24,
    });
    expect(buildWhisper(bulkSell, "Ayatan Amber Star")).toBe(
      '/w TennoTrader Hi! I want to buy: 6x "Ayatan Amber Star" for 30 platinum (5p each). (warframe.market)',
    );

    const bulkBuyWithRank = makeOrder({
      type: "buy",
      platinum: 10,
      perTrade: 3,
      rank: 0,
      quantity: 9,
    });
    expect(buildWhisper(bulkBuyWithRank, "Augur Message")).toBe(
      '/w TennoTrader Hi! I want to sell: 3x "Augur Message (rank 0)" for 30 platinum (10p each). (warframe.market)',
    );
  });

  it("uses normal whisper format when perTrade is 1 or null", () => {
    const perOne = makeOrder({ type: "sell", platinum: 12, perTrade: 1 });
    expect(buildWhisper(perOne, "Ayatan Amber Star")).toBe(
      '/w TennoTrader Hi! I want to buy: "Ayatan Amber Star" for 12 platinum. (warframe.market)',
    );

    const perNull = makeOrder({
      type: "sell",
      platinum: 12,
      perTrade: null as unknown as undefined,
    });
    expect(buildWhisper(perNull, "Ayatan Amber Star")).toBe(
      '/w TennoTrader Hi! I want to buy: "Ayatan Amber Star" for 12 platinum. (warframe.market)',
    );
  });
});
