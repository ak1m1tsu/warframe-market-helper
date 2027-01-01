// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ItemShort, OrderWithUser } from "../types/wfm";
import { OrderFormModal } from "./OrderFormModal";

vi.mock("./ItemImage", () => ({
  ItemImage: () => <div data-testid="item-image" />,
}));

afterEach(cleanup);

const BULK_ITEM: ItemShort = {
  id: "bulk-1",
  slug: "ayatan_amber_star",
  tags: ["ayatan"],
  bulkTradable: true,
  i18n: { en: { name: "Ayatan Amber Star" } },
};

const NON_BULK_ITEM: ItemShort = {
  id: "plain-1",
  slug: "rhino_prime_set",
  tags: ["prime", "set"],
  bulkTradable: false,
  i18n: { en: { name: "Rhino Prime Set" } },
};

const MOD_ITEM: ItemShort = {
  id: "mod-1",
  slug: "blind_rage",
  tags: ["mod"],
  maxRank: 10,
  i18n: { en: { name: "Blind Rage" } },
};

function makeOrderWithUser(overrides: Partial<OrderWithUser>): OrderWithUser {
  return {
    id: overrides.id ?? "ord-1",
    type: overrides.type ?? "sell",
    platinum: overrides.platinum ?? 50,
    quantity: overrides.quantity ?? 1,
    visible: overrides.visible ?? true,
    rank: overrides.rank,
    subtype: overrides.subtype,
    amberStars: overrides.amberStars,
    cyanStars: overrides.cyanStars,
    perTrade: overrides.perTrade,
    itemId: overrides.itemId ?? MOD_ITEM.id,
    user: overrides.user ?? {
      id: "user-other",
      ingameName: "OtherTenno",
      slug: "othertenno",
      reputation: 10,
      platform: "pc",
      crossplay: true,
      status: "ingame",
    },
  };
}

describe("OrderFormModal", () => {
  it("switches to Bulk Sell with defaults, live preview, and matching submit label", () => {
    render(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM, NON_BULK_ITEM]}
        favorites={[]}
        busy={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.queryByLabelText("Per Trade")).toBeNull();
    expect(screen.getByRole("button", { name: "Create Sell Order" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Bulk Sell" }));

    const perTradeInput = screen.getByLabelText("Per Trade") as HTMLInputElement;
    const qtyInput = screen.getByLabelText("Total Qty") as HTMLInputElement;
    expect(perTradeInput.value).toBe("2");
    expect(qtyInput.value).toBe("2");
    expect(screen.getByText(/2 × 10p = 20p/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create Bulk Sell" })).toBeTruthy();
  });

  it("disables Bulk buttons and auto-downgrades non-bulk items, omitting perTrade on submit", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const tipedoBp: ItemShort = {
      id: "tipedo-bp-1",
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
    render(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM, tipedoBp]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={{ item: tipedoBp, mode: "bulk_buy" }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole("button", { name: "Buy" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button", { name: "Bulk Sell" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bulk Buy" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Platinum"), {
      target: { value: "15" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create Buy Order" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    const payload = onSubmit.mock.calls[0][0];
    expect(payload).toEqual({
      itemId: "tipedo-bp-1",
      type: "buy",
      platinum: 15,
      quantity: 1,
      visible: true,
    });
    expect("perTrade" in payload).toBe(false);
  });

  it("rejects perTrade > 6 on bulk items and submits valid relic subtype and charged item payloads", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const relic: ItemShort = {
      id: "relic-1",
      slug: "axi_a1_relic",
      tags: ["relic"],
      bulkTradable: true,
      subtypes: ["intact", "radiant"],
      i18n: { en: { name: "Axi A1 Relic" } },
    };
    const charged: ItemShort = {
      id: "charged-1",
      slug: "requiem_mod_example",
      tags: ["mod"],
      maxCharges: 3,
      i18n: { en: { name: "Requiem Mod Example" } },
    };

    const { rerender } = render(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM, relic, charged]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={{ item: BULK_ITEM, mode: "bulk_sell" }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.change(screen.getByLabelText("Per Trade"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Total Qty"), { target: { value: "14" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Bulk Sell" }));
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM, relic, charged]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={{ item: relic, mode: "bulk_sell" }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Create Bulk Sell" }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenLastCalledWith({
        itemId: "relic-1",
        type: "sell",
        platinum: 10,
        quantity: 2,
        perTrade: 2,
        visible: true,
        subtype: "intact",
      });
    });

    onSubmit.mockClear();
    rerender(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM, relic, charged]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={{ item: charged, mode: "sell" }}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );
    fireEvent.change(screen.getByLabelText(/Charges \(0–3\)/i), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Sell Order" }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    const chargedPayload = onSubmit.mock.calls[0][0];
    expect(chargedPayload).toEqual({
      itemId: "charged-1",
      type: "sell",
      platinum: 10,
      quantity: 1,
      visible: true,
      charges: 2,
    });
    expect("perTrade" in chargedPayload).toBe(false);
  });

  it("rejects non-multiple Total Qty and allows quick-snapping to the next valid multiple", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM]}
        favorites={[]}
        busy={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Bulk Sell" }));
    fireEvent.click(screen.getByRole("button", { name: /Ayatan Amber Star/i }));
    expect(
      screen.queryByText(/not marked as bulk-tradable in the catalog/i),
    ).toBeNull();

    fireEvent.change(screen.getByLabelText("Per Trade"), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText("Total Qty"), {
      target: { value: "7" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create Bulk Sell" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(
      screen.getByText("Total Quantity (7) must be a multiple of Per Trade (5)."),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Set 10" }));
    expect((screen.getByLabelText("Total Qty") as HTMLInputElement).value).toBe("10");

    fireEvent.click(screen.getByRole("button", { name: "Create Bulk Sell" }));
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        itemId: "bulk-1",
        type: "sell",
        platinum: 10,
        quantity: 10,
        perTrade: 5,
        visible: true,
      });
    });
  });

  it("sends perTrade: 1 when switching back to single Sell mode", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM]}
        favorites={[]}
        busy={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Bulk Sell" }));
    fireEvent.click(screen.getByRole("button", { name: /Ayatan Amber Star/i }));
    fireEvent.click(screen.getByRole("button", { name: "Sell" }));

    expect(screen.queryByLabelText("Per Trade")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Create Sell Order" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    const payload = onSubmit.mock.calls[0][0];
    expect(payload).toEqual({
      itemId: "bulk-1",
      type: "sell",
      platinum: 10,
      quantity: 2,
      perTrade: 1,
      visible: true,
    });
  });

  it("pre-fills item, mode, and rank from initialDraft and still allows changing item", () => {
    render(
      <OrderFormModal
        open={true}
        items={[MOD_ITEM, NON_BULK_ITEM]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={{ item: MOD_ITEM, mode: "buy", rank: "10" }}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByText("Blind Rage")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Buy" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByLabelText(/Rank \(0–10\)/i) as HTMLSelectElement).value).toBe("10");

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByPlaceholderText("Search item...")).toBeTruthy();
  });

  it("loads live market prices, highlights own order, and quick-fills platinum without auto-submit", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onLoadItemOrders = vi.fn().mockResolvedValue({
      orders: [
        makeOrderWithUser({
          id: "o-mine",
          type: "sell",
          platinum: 30,
          rank: 10,
          user: {
            id: "me-1",
            ingameName: "MyTenno",
            slug: "mytenno",
            reputation: 25,
            platform: "pc",
            crossplay: true,
            status: "ingame",
          },
        }),
        makeOrderWithUser({
          id: "o-other-1",
          type: "sell",
          platinum: 60,
          rank: 10,
          user: {
            id: "u-2",
            ingameName: "SellerA",
            slug: "sellera",
            reputation: 5,
            platform: "pc",
            crossplay: true,
            status: "ingame",
          },
        }),
        makeOrderWithUser({
          id: "o-other-buy",
          type: "buy",
          platinum: 40,
          rank: 10,
          user: {
            id: "u-3",
            ingameName: "BuyerA",
            slug: "buyera",
            reputation: 12,
            platform: "pc",
            crossplay: true,
            status: "ingame",
          },
        }),
        makeOrderWithUser({
          id: "o-r0",
          type: "sell",
          platinum: 15,
          rank: 0,
          user: {
            id: "u-4",
            ingameName: "UnrankedSeller",
            slug: "unrankedseller",
            reputation: 3,
            platform: "pc",
            crossplay: true,
            status: "ingame",
          },
        }),
      ],
      fetchedAt: Date.now(),
      fromCache: true,
    });

    render(
      <OrderFormModal
        open={true}
        items={[MOD_ITEM]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={{ item: MOD_ITEM, mode: "sell", rank: "10" }}
        currentUserId="me-1"
        onLoadItemOrders={onLoadItemOrders}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    await waitFor(() => {
      expect(onLoadItemOrders).toHaveBeenCalledWith("blind_rage", false);
    });

    expect(await screen.findByText("You")).toBeTruthy();
    expect(screen.getByText("SellerA")).toBeTruthy();
    expect(screen.queryByText("UnrankedSeller")).toBeNull();

    // Quick-fill excludes own order (30p) and uses competing best (60p)
    fireEvent.click(screen.getByRole("button", { name: /Match best/i }));
    expect((screen.getByLabelText("Platinum") as HTMLInputElement).value).toBe("60");
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /-1p \(sell\)/i }));
    expect((screen.getByLabelText("Platinum") as HTMLInputElement).value).toBe("59");
    expect(onSubmit).not.toHaveBeenCalled();

    // Switching mode to Buy syncs live prices panel to buyers
    fireEvent.click(screen.getByRole("button", { name: "Buy" }));
    expect(await screen.findByText("BuyerA")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /\+1p \(buy\)/i }));
    expect((screen.getByLabelText("Platinum") as HTMLInputElement).value).toBe("41");

    // Changing rank syncs rank filter in live prices panel
    fireEvent.click(screen.getByRole("button", { name: "Sell" }));
    fireEvent.change(screen.getByLabelText(/Rank \(0–10\)/i), {
      target: { value: "0" },
    });
    expect(await screen.findByText("UnrankedSeller")).toBeTruthy();

    // Refresh forces reload with forceRefresh=true
    fireEvent.click(screen.getByTitle("Refresh live offers"));
    await waitFor(() => {
      expect(onLoadItemOrders).toHaveBeenCalledWith("blind_rage", true);
    });

    // Toggle Hide Prices / Market Prices
    fireEvent.click(screen.getByRole("button", { name: "Hide Prices" }));
    expect(screen.queryByRole("heading", { name: "Market Prices" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Market Prices" }));
    expect(await screen.findByText("UnrankedSeller")).toBeTruthy();
  });
});
