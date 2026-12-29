// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ItemShort } from "../types/wfm";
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

    fireEvent.click(screen.getByRole("button", { name: /Bulk Sell/i }));

    const perTradeInput = screen.getByLabelText("Per Trade") as HTMLInputElement;
    const qtyInput = screen.getByLabelText("Total Qty") as HTMLInputElement;
    expect(perTradeInput.value).toBe("2");
    expect(qtyInput.value).toBe("2");
    expect(screen.getByText(/2 × 10p = 20p/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create Bulk Sell" })).toBeTruthy();
  });

  it("warns on non-bulkTradable items in Bulk Buy mode but still allows submission", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(
      <OrderFormModal
        open={true}
        items={[BULK_ITEM, NON_BULK_ITEM]}
        favorites={[]}
        busy={false}
        error={null}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Bulk Buy/i }));
    fireEvent.click(screen.getByRole("button", { name: /Rhino Prime Set/i }));

    expect(
      screen.getByText(/not marked as bulk-tradable in the catalog/i),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Platinum (each)"), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText("Per Trade"), {
      target: { value: "3" },
    });
    fireEvent.change(screen.getByLabelText("Total Qty"), {
      target: { value: "6" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Create Bulk Buy" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        itemId: "plain-1",
        type: "buy",
        platinum: 5,
        quantity: 6,
        perTrade: 3,
        visible: true,
      });
    });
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

    fireEvent.click(screen.getByRole("button", { name: /Bulk Sell/i }));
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

  it("omits perTrade when switching back to single Sell mode", async () => {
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

    fireEvent.click(screen.getByRole("button", { name: /Bulk Sell/i }));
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
      visible: true,
    });
    expect("perTrade" in payload).toBe(false);
  });
});
