import { describe, expect, it } from "vitest";
import type { ItemShort } from "../types/wfm";
import {
  buildInitialOrderFormState,
  getBulkPreview,
  getMarketInitialOrderMode,
  getOrderSubmitLabel,
  getOrderTypeFromMode,
  isBulkOrderMode,
  parseWholeNumber,
  validateAndBuildCreateOrderRequest,
  type OrderFormValues,
} from "./orderForm";

function makeItem(overrides: Partial<ItemShort> = {}): ItemShort {
  return {
    id: "item-1",
    slug: "ayatan_amber_star",
    tags: ["ayatan"],
    i18n: { en: { name: "Ayatan Amber Star" } },
    ...overrides,
  };
}

function baseValues(overrides: Partial<OrderFormValues> = {}): OrderFormValues {
  return {
    selectedItem: makeItem({ bulkTradable: true }),
    mode: "sell",
    platinum: "10",
    quantity: "1",
    perTrade: "2",
    visible: true,
    rank: "0",
    subtype: "",
    amberStars: "0",
    cyanStars: "0",
    ...overrides,
  };
}

describe("orderForm helpers", () => {
  it("identifies bulk modes, order types, and submit labels", () => {
    expect(isBulkOrderMode("sell")).toBe(false);
    expect(isBulkOrderMode("buy")).toBe(false);
    expect(isBulkOrderMode("bulk_sell")).toBe(true);
    expect(isBulkOrderMode("bulk_buy")).toBe(true);

    expect(getOrderTypeFromMode("sell")).toBe("sell");
    expect(getOrderTypeFromMode("bulk_sell")).toBe("sell");
    expect(getOrderTypeFromMode("buy")).toBe("buy");
    expect(getOrderTypeFromMode("bulk_buy")).toBe("buy");

    expect(getOrderSubmitLabel("sell")).toBe("Create Sell Order");
    expect(getOrderSubmitLabel("buy")).toBe("Create Buy Order");
    expect(getOrderSubmitLabel("bulk_sell")).toBe("Create Bulk Sell");
    expect(getOrderSubmitLabel("bulk_buy")).toBe("Create Bulk Buy");
  });

  it("parses whole numbers strictly", () => {
    expect(parseWholeNumber("0")).toBe(0);
    expect(parseWholeNumber(" 42 ")).toBe(42);
    expect(parseWholeNumber("")).toBeNull();
    expect(parseWholeNumber("-5")).toBeNull();
    expect(parseWholeNumber("2.5")).toBeNull();
    expect(parseWholeNumber("abc")).toBeNull();
  });

  it("computes bulk preview for valid multiples, non-multiples, and invalid inputs", () => {
    expect(getBulkPreview("0", "6", "2")).toBeNull();
    expect(getBulkPreview("5", "6", "1")).toBeNull();
    expect(getBulkPreview("5.5", "6", "2")).toBeNull();

    expect(getBulkPreview("5", "18", "6")).toEqual({
      unitPrice: 5,
      perTrade: 6,
      totalQty: 18,
      tradeTotal: 30,
      fullTrades: 3,
      isMultiple: true,
      suggestedQty: 18,
    });

    expect(getBulkPreview("4", "7", "5")).toEqual({
      unitPrice: 4,
      perTrade: 5,
      totalQty: 7,
      tradeTotal: 20,
      fullTrades: 1,
      isMultiple: false,
      suggestedQty: 10,
    });

    expect(getBulkPreview("4", "2", "5")).toEqual({
      unitPrice: 4,
      perTrade: 5,
      totalQty: 2,
      tradeTotal: 20,
      fullTrades: 0,
      isMultiple: false,
      suggestedQty: 5,
    });
  });

  it("maps Market tab filters to initial order mode", () => {
    expect(getMarketInitialOrderMode("sell", "all", false)).toBe("sell");
    expect(getMarketInitialOrderMode("buy", "all", false)).toBe("buy");
    expect(getMarketInitialOrderMode("sell", "bulk", false)).toBe("sell");
    expect(getMarketInitialOrderMode("sell", "single", true)).toBe("sell");
    expect(getMarketInitialOrderMode("sell", "bulk", true)).toBe("bulk_sell");
    expect(getMarketInitialOrderMode("buy", "bulk", true)).toBe("bulk_buy");
  });

  it("builds initial order form state from optional drafts", () => {
    expect(buildInitialOrderFormState()).toEqual({
      selectedItem: null,
      mode: "sell",
      platinum: "10",
      quantity: "1",
      perTrade: "2",
      visible: true,
      rank: "0",
      subtype: "",
      amberStars: "0",
      cyanStars: "0",
    });

    const relic = makeItem({
      id: "relic-1",
      subtypes: ["intact", "radiant"],
      maxRank: 5,
      maxAmberStars: 2,
      maxCyanStars: 2,
    });
    expect(buildInitialOrderFormState({ item: relic })).toEqual({
      selectedItem: relic,
      mode: "sell",
      platinum: "10",
      quantity: "1",
      perTrade: "2",
      visible: true,
      rank: "0",
      subtype: "intact",
      amberStars: "0",
      cyanStars: "0",
    });

    expect(
      buildInitialOrderFormState({
        item: relic,
        mode: "bulk_buy",
        perTrade: "4",
        rank: "3",
        subtype: "radiant",
        amberStars: "1",
        cyanStars: "2",
      }),
    ).toEqual({
      selectedItem: relic,
      mode: "bulk_buy",
      platinum: "10",
      quantity: "4",
      perTrade: "4",
      visible: true,
      rank: "3",
      subtype: "radiant",
      amberStars: "1",
      cyanStars: "2",
    });
  });
});

describe("validateAndBuildCreateOrderRequest", () => {
  it("sets perTrade to 1 for single sell and buy orders", () => {
    const sell = validateAndBuildCreateOrderRequest(baseValues({ mode: "sell" }));
    expect(sell).toEqual({
      ok: true,
      request: {
        itemId: "item-1",
        type: "sell",
        platinum: 10,
        quantity: 1,
        perTrade: 1,
        visible: true,
      },
    });

    const nonBulkSell = validateAndBuildCreateOrderRequest(
      baseValues({
        selectedItem: makeItem({ id: "item-nonbulk", bulkTradable: false }),
        mode: "sell",
        platinum: "25",
        quantity: "1",
        perTrade: "4",
      }),
    );
    expect(nonBulkSell).toEqual({
      ok: true,
      request: {
        itemId: "item-nonbulk",
        type: "sell",
        platinum: 25,
        quantity: 1,
        perTrade: 1,
        visible: true,
      },
    });

    const buy = validateAndBuildCreateOrderRequest(
      baseValues({ mode: "buy", platinum: "7", quantity: "3", perTrade: "3" }),
    );
    expect(buy).toEqual({
      ok: true,
      request: {
        itemId: "item-1",
        type: "buy",
        platinum: 7,
        quantity: 3,
        perTrade: 1,
        visible: true,
      },
    });
  });

  it("includes perTrade for bulk sell and buy even when item is not flagged bulkTradable", () => {
    const nonBulkItem = makeItem({ id: "item-nonbulk", bulkTradable: false });
    const bulkSell = validateAndBuildCreateOrderRequest(
      baseValues({
        selectedItem: nonBulkItem,
        mode: "bulk_sell",
        platinum: "5",
        perTrade: "6",
        quantity: "12",
      }),
    );
    expect(bulkSell).toEqual({
      ok: true,
      request: {
        itemId: "item-nonbulk",
        type: "sell",
        platinum: 5,
        quantity: 12,
        perTrade: 6,
        visible: true,
      },
    });

    const undefinedBulkItem = makeItem({ id: "item-undef", bulkTradable: undefined });
    const bulkBuy = validateAndBuildCreateOrderRequest(
      baseValues({
        selectedItem: undefinedBulkItem,
        mode: "bulk_buy",
        platinum: "3",
        perTrade: "4",
        quantity: "8",
        visible: false,
      }),
    );
    expect(bulkBuy).toEqual({
      ok: true,
      request: {
        itemId: "item-undef",
        type: "buy",
        platinum: 3,
        quantity: 8,
        perTrade: 4,
        visible: false,
      },
    });
  });

  it("rejects invalid items, numbers, perTrade < 2, quantity < perTrade, and non-multiples", () => {
    expect(
      validateAndBuildCreateOrderRequest(baseValues({ selectedItem: null })),
    ).toEqual({ ok: false, error: "Please select an item." });

    expect(
      validateAndBuildCreateOrderRequest(baseValues({ platinum: "0" })),
    ).toEqual({
      ok: false,
      error: "Platinum must be a whole number of at least 1.",
    });

    expect(
      validateAndBuildCreateOrderRequest(baseValues({ platinum: "2.5" })),
    ).toEqual({
      ok: false,
      error: "Platinum must be a whole number of at least 1.",
    });

    expect(
      validateAndBuildCreateOrderRequest(baseValues({ quantity: "0" })),
    ).toEqual({
      ok: false,
      error: "Quantity must be a whole number of at least 1.",
    });

    expect(
      validateAndBuildCreateOrderRequest(
        baseValues({ mode: "bulk_sell", perTrade: "1", quantity: "4" }),
      ),
    ).toEqual({
      ok: false,
      error: "Per Trade must be a whole number of at least 2 for bulk orders.",
    });

    expect(
      validateAndBuildCreateOrderRequest(
        baseValues({ mode: "bulk_buy", perTrade: "5", quantity: "4" }),
      ),
    ).toEqual({
      ok: false,
      error: "Total Quantity must be at least Per Trade (5).",
    });

    expect(
      validateAndBuildCreateOrderRequest(
        baseValues({ mode: "bulk_sell", perTrade: "5", quantity: "7" }),
      ),
    ).toEqual({
      ok: false,
      error: "Total Quantity (7) must be a multiple of Per Trade (5).",
    });
  });

  it("preserves dynamic item attributes including rank 0 alongside perTrade", () => {
    const complexItem = makeItem({
      id: "complex-1",
      maxRank: 5,
      subtypes: ["intact", "radiant"],
      maxAmberStars: 2,
      maxCyanStars: 2,
      bulkTradable: true,
    });

    const result = validateAndBuildCreateOrderRequest(
      baseValues({
        selectedItem: complexItem,
        mode: "bulk_sell",
        platinum: "12",
        perTrade: "3",
        quantity: "9",
        rank: "0",
        subtype: "radiant",
        amberStars: "1",
        cyanStars: "2",
      }),
    );

    expect(result).toEqual({
      ok: true,
      request: {
        itemId: "complex-1",
        type: "sell",
        platinum: 12,
        quantity: 9,
        perTrade: 3,
        visible: true,
        rank: 0,
        subtype: "radiant",
        amberStars: 1,
        cyanStars: 2,
      },
    });
  });
});
