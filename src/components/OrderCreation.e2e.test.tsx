// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CreateOrderRequest, ItemShort } from "../types/wfm";
import { MarketTab } from "./MarketTab";
import { OrderFormModal } from "./OrderFormModal";
import type { OrderFormInitialDraft } from "../lib/orderForm";
import { loadItemImageUrl } from "../lib/imageCache";
import * as ipc from "../lib/ipc";

vi.mock("../lib/imageCache", () => ({
  loadItemImageUrl: vi.fn(),
}));

vi.mock("../lib/ipc", () => ({
  createOrder: vi.fn(),
  getItemOrders: vi.fn(),
  getCachedImage: vi.fn(),
}));

const mockedLoadImage = vi.mocked(loadItemImageUrl);
const mockedCreateOrder = vi.mocked(ipc.createOrder);

const TIPEDO_BP: ItemShort = {
  id: "tipedo-bp-id",
  slug: "tipedo_prime_blueprint",
  tags: ["prime", "weapon", "blueprint"],
  i18n: {
    en: {
      name: "Tipedo Prime Blueprint",
      icon: "items/images/en/tipedo_prime_set.png",
      thumb: "items/images/en/thumbs/tipedo_prime_set.png",
      subIcon: "sub_icons/blueprint_128x128.png",
    },
  },
};

const AMBER_STAR: ItemShort = {
  id: "amber-id",
  slug: "ayatan_amber_star",
  tags: ["ayatan"],
  bulkTradable: true,
  i18n: {
    en: {
      name: "Ayatan Amber Star",
      icon: "items/images/en/ayatan_amber_star.png",
      thumb: "items/images/en/thumbs/ayatan_amber_star.png",
    },
  },
};

function AppHarness() {
  const [selectedItem, setSelectedItem] = useState<ItemShort | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<OrderFormInitialDraft | undefined>(undefined);

  const handleCreateOrder = async (req: CreateOrderRequest) => {
    await ipc.createOrder(req);
    setModalOpen(false);
  };

  return (
    <div>
      <MarketTab
        authenticated={true}
        items={[TIPEDO_BP, AMBER_STAR]}
        itemsLoading={false}
        favorites={[]}
        selectedItem={selectedItem}
        orders={[]}
        ordersLoading={false}
        ordersError={null}
        ordersFetchedAt={Date.now()}
        ordersFromCache={false}
        onSelectItem={setSelectedItem}
        onRefreshCatalog={vi.fn()}
        onToggleFavorite={vi.fn()}
        onRefreshOrders={vi.fn()}
        onCreateOrderForItem={(d) => {
          setDraft(d);
          setModalOpen(true);
        }}
        onCopyWhisper={vi.fn()}
      />
      <OrderFormModal
        open={modalOpen}
        items={[TIPEDO_BP, AMBER_STAR]}
        favorites={[]}
        busy={false}
        error={null}
        initialDraft={draft}
        onClose={() => setModalOpen(false)}
        onSubmit={handleCreateOrder}
      />
    </div>
  );
}

beforeEach(() => {
  mockedLoadImage.mockReset().mockResolvedValue("data:image/png;base64,ok");
  mockedCreateOrder.mockReset().mockResolvedValue({
    id: "new-order-1",
    type: "sell",
    platinum: 15,
    quantity: 1,
    visible: true,
    itemId: "tipedo-bp-id",
  });
});

afterEach(cleanup);

describe("OrderCreation E2E flows", () => {
  it("Flow 1: searches Tipedo Prime Blueprint, loads subIcon, disables Bulk, submits Sell without perTrade", async () => {
    render(<AppHarness />);

    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Tipedo Prime" } });

    const bpBtn = await screen.findByRole("button", { name: /Tipedo Prime Blueprint/i });
    fireEvent.click(bpBtn);

    await waitFor(() => {
      expect(mockedLoadImage).toHaveBeenCalledWith(
        "items/images/en/thumbs/tipedo_prime_set.png",
        "items/images/en/tipedo_prime_set.png",
        "sub_icons/blueprint_128x128.png",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));

    expect((screen.getByRole("button", { name: "Bulk Sell" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Bulk Buy" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Platinum"), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Sell Order" }));

    await waitFor(() => {
      expect(mockedCreateOrder).toHaveBeenCalledTimes(1);
    });
    const req = mockedCreateOrder.mock.calls[0][0];
    expect(req).toEqual({
      itemId: "tipedo-bp-id",
      type: "sell",
      platinum: 15,
      quantity: 1,
      visible: true,
    });
    expect("perTrade" in req).toBe(false);
  });

  it("Flow 2: selects Ayatan Amber Star, creates Bulk Sell (perTrade: 6) and Single Sell (perTrade: 1)", async () => {
    render(<AppHarness />);

    const searchInput = screen.getByPlaceholderText(/search/i);
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: "Amber Star" } });

    const starBtn = await screen.findByRole("button", { name: /Ayatan Amber Star/i });
    fireEvent.click(starBtn);

    fireEvent.change(screen.getByLabelText("Trade"), { target: { value: "bulk" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));

    expect((screen.getByRole("button", { name: "Bulk Sell" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("Platinum (each)"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Per Trade"), { target: { value: "6" } });
    fireEvent.change(screen.getByLabelText("Total Qty"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Bulk Sell" }));

    await waitFor(() => {
      expect(mockedCreateOrder).toHaveBeenCalledTimes(1);
    });
    expect(mockedCreateOrder).toHaveBeenLastCalledWith({
      itemId: "amber-id",
      type: "sell",
      platinum: 2,
      quantity: 12,
      perTrade: 6,
      visible: true,
    });

    // Reopen and submit Single Sell (perTrade: 1)
    fireEvent.click(screen.getByRole("button", { name: "Create Order" }));
    fireEvent.click(screen.getByRole("button", { name: "Sell" }));
    fireEvent.change(screen.getByLabelText("Platinum"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Sell Order" }));

    await waitFor(() => {
      expect(mockedCreateOrder).toHaveBeenCalledTimes(2);
    });
    expect(mockedCreateOrder).toHaveBeenLastCalledWith({
      itemId: "amber-id",
      type: "sell",
      platinum: 3,
      quantity: 5,
      perTrade: 1,
      visible: true,
    });
  });
});
