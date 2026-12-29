// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ItemShort } from "../types/wfm";
import { MarketTab } from "./MarketTab";

vi.mock("./ItemImage", () => ({
  ItemImage: () => <div data-testid="item-image" />,
}));

vi.mock("./OrderList", () => ({
  OrderList: () => <div data-testid="order-list" />,
}));

afterEach(cleanup);

const MOD_ITEM: ItemShort = {
  id: "mod-1",
  slug: "blind_rage",
  tags: ["mod"],
  maxRank: 10,
  bulkTradable: true,
  i18n: { en: { name: "Blind Rage" } },
};

describe("MarketTab", () => {
  it("emits Create Order draft with selected item, mode, bulk, and active filters", () => {
    const onCreateOrderForItem = vi.fn();

    render(
      <MarketTab
        authenticated={true}
        items={[MOD_ITEM]}
        itemsLoading={false}
        favorites={[]}
        selectedItem={MOD_ITEM}
        orders={[]}
        ordersLoading={false}
        ordersError={null}
        ordersFetchedAt={Date.now()}
        ordersFromCache={false}
        onSelectItem={vi.fn()}
        onRefreshCatalog={vi.fn()}
        onToggleFavorite={vi.fn()}
        onRefreshOrders={vi.fn()}
        onCreateOrderForItem={onCreateOrderForItem}
        onCopyWhisper={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Buyers" }));
    fireEvent.change(screen.getByLabelText("Trade"), {
      target: { value: "bulk" },
    });
    fireEvent.change(screen.getByLabelText("Rank"), {
      target: { value: "10" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));

    expect(onCreateOrderForItem).toHaveBeenCalledWith({
      item: MOD_ITEM,
      mode: "bulk_buy",
      rank: "10",
      subtype: undefined,
      amberStars: undefined,
      cyanStars: undefined,
    });
  });

  it("still exposes Create Order when signed out", () => {
    const onCreateOrderForItem = vi.fn();

    render(
      <MarketTab
        authenticated={false}
        items={[MOD_ITEM]}
        itemsLoading={false}
        favorites={[]}
        selectedItem={MOD_ITEM}
        orders={[]}
        ordersLoading={false}
        ordersError={null}
        ordersFetchedAt={null}
        ordersFromCache={false}
        onSelectItem={vi.fn()}
        onRefreshCatalog={vi.fn()}
        onToggleFavorite={vi.fn()}
        onRefreshOrders={vi.fn()}
        onCreateOrderForItem={onCreateOrderForItem}
        onCopyWhisper={vi.fn()}
      />,
    );

    const btn = screen.getByRole("button", { name: "Create Order" });
    expect(btn.getAttribute("title")).toBe("Sign in to create an order");
    fireEvent.click(btn);
    expect(onCreateOrderForItem).toHaveBeenCalledTimes(1);
  });
});
