// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type {
  RivenAttributeMeta,
  RivenListing,
  RivenWeapon,
  RivenWeaponDetailsEntry,
} from "../types/wfm";
import { clearSimilarRivensCache } from "../lib/rivenSimilarCache";
import { RivenDetailsModal } from "./RivenDetailsModal";

const searchRivensMock = vi.fn();
const openExternalUrlMock = vi.fn();

vi.mock("../lib/ipc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/ipc")>();
  return {
    ...actual,
    searchRivens: (...args: unknown[]) => searchRivensMock(...args),
    openExternalUrl: (...args: unknown[]) => openExternalUrlMock(...args),
  };
});

vi.mock("./ItemImage", () => ({
  ItemImage: ({ alt }: { alt?: string }) => (
    <div data-testid="mock-item-image">{alt}</div>
  ),
}));

const PHANTASMA_WEAPON: RivenWeapon = {
  id: "w_ph",
  slug: "phantasma",
  name: "Phantasma",
  group: "primary",
  rivenType: "shotgun",
  disposition: 1.2,
  reqMasteryRank: 9,
};

const PHANTASMA_DETAILS: RivenWeaponDetailsEntry = {
  weaponSlug: "phantasma",
  variants: [
    { name: "Phantasma", disposition: 1.2, isBase: true },
    { name: "Phantasma Prime", disposition: 0.7, isBase: false },
  ],
};

const ATTRS: RivenAttributeMeta[] = [
  {
    id: "a1",
    slug: "multishot",
    name: "Multishot",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a2",
    slug: "status_damage",
    name: "Status Damage",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a3",
    slug: "status_chance",
    name: "Status Chance",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a4",
    slug: "puncture_damage",
    name: "Puncture",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a5",
    slug: "fire_rate_/_attack_speed",
    name: "Fire Rate",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a6",
    slug: "base_damage_/_melee_damage",
    name: "Damage",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a7",
    slug: "heat_damage",
    name: "Heat",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a8",
    slug: "electric_damage",
    name: "Electricity",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a9",
    slug: "impact_damage",
    name: "Impact",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a10",
    slug: "recoil",
    name: "Recoil",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: true,
    exclusiveTo: [],
  },
  {
    id: "a11",
    slug: "slash_damage",
    name: "Slash",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
  {
    id: "a12",
    slug: "zoom",
    name: "Zoom",
    unit: "percent",
    positiveOnly: false,
    positiveIsNegative: false,
    exclusiveTo: [],
  },
];

const PHANTASMA_LISTING: RivenListing = {
  id: "ph_main",
  source: "warframe_market",
  weaponSlug: "phantasma",
  weaponName: "Phantasma",
  rivenName: "Hexa-satimna",
  price: 2300,
  isDirectSell: true,
  masteryLevel: 13,
  modRank: 8,
  rerolls: 58,
  polarity: "madurai",
  attributes: [
    {
      slug: "multishot",
      name: "Multishot",
      value: 140.8,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "status_damage",
      name: "Status Damage",
      value: 104.2,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "status_chance",
      name: "Status Chance",
      value: 108.1,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
    {
      slug: "puncture_damage",
      name: "Puncture",
      value: -151.4,
      positive: false,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
  ],
  matchPercent: 100,
  sellerName: "SellerMain",
  sellerStatus: "ingame",
  listingUrl: "https://warframe.market/auction/ph_main",
  whisperMessage: "/w SellerMain Hi phantasma",
};

const SIMILAR_WFM: RivenListing = {
  id: "ph_sim_wfm",
  source: "warframe_market",
  weaponSlug: "phantasma",
  weaponName: "Phantasma",
  rivenName: "Sati-hexacan",
  price: 1800,
  isDirectSell: true,
  masteryLevel: 10,
  modRank: 8,
  rerolls: 12,
  polarity: "vazarin",
  attributes: [
    PHANTASMA_LISTING.attributes[0],
    PHANTASMA_LISTING.attributes[1],
    PHANTASMA_LISTING.attributes[2],
    PHANTASMA_LISTING.attributes[3],
  ],
  matchPercent: 100,
  sellerName: "SellerWfm",
  sellerStatus: "online",
  listingUrl: "https://warframe.market/auction/ph_sim_wfm",
  whisperMessage: "/w SellerWfm Hi",
};

const SIMILAR_RM: RivenListing = {
  id: "ph_sim_rm",
  source: "riven_market",
  weaponSlug: "phantasma",
  weaponName: "Phantasma",
  rivenName: "Hexa-toxiata",
  price: 900,
  isDirectSell: true,
  masteryLevel: 11,
  modRank: 8,
  rerolls: 5,
  polarity: "naramon",
  attributes: [
    PHANTASMA_LISTING.attributes[0],
    PHANTASMA_LISTING.attributes[2],
    {
      slug: "fire_rate_/_attack_speed",
      name: "Fire Rate",
      value: 92.0,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: false,
    },
  ],
  matchPercent: 50,
  sellerName: "SellerRm",
  sellerStatus: "ingame",
  listingUrl: "https://riven.market/profile/SellerRm",
  whisperMessage: "/w SellerRm Hi",
};

beforeEach(() => {
  clearSimilarRivensCache();
  searchRivensMock.mockReset();
  openExternalUrlMock.mockReset();
  searchRivensMock.mockResolvedValue({
    listings: [PHANTASMA_LISTING, SIMILAR_WFM, SIMILAR_RM],
    warnings: [],
    totalFetched: 3,
    fetchedAtMs: Date.now(),
  });
});

afterEach(() => {
  cleanup();
  clearSimilarRivensCache();
});

describe("RivenDetailsModal", () => {
  it("renders header, modifiers with grades, recommended attributes, and closes on X / backdrop / Escape", async () => {
    const onClose = vi.fn();
    render(
      <RivenDetailsModal
        open={true}
        listing={PHANTASMA_LISTING}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={false}
        onBack={vi.fn()}
        onSelectSimilar={vi.fn()}
        onClose={onClose}
        onCopyWhisper={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Hexa-satimna")).toBeTruthy();
    expect(screen.getByText(/MR 13/)).toBeTruthy();
    expect(screen.getByText(/Rank 8\/8/)).toBeTruthy();
    expect(screen.getByText("58")).toBeTruthy();
    expect(screen.getByText(/18/)).toBeTruthy();
    expect(screen.getByText("Current grade")).toBeTruthy();
    expect(screen.getAllByText("Perfect").length).toBeGreaterThan(0);

    // Modifiers & bounds
    expect(screen.getByText(/\+140\.8%/)).toBeTruthy();
    expect(screen.getByText("121.2")).toBeTruthy();
    expect(screen.getByText("148.1")).toBeTruthy();
    expect(screen.getByText("A-")).toBeTruthy();
    expect(screen.getByText("B+")).toBeTruthy();
    expect(screen.getByText("-151.4%")).toBeTruthy();

    // Recommended attributes sections
    expect(screen.getByText("Core positives")).toBeTruthy();
    expect(screen.getByText("Other positives")).toBeTruthy();
    expect(screen.getByText("Preferred negatives")).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("1,800p")).toBeTruthy();
    });

    // Close via X
    fireEvent.click(screen.getByRole("button", { name: /Close riven details/i }));
    expect(onClose).toHaveBeenCalledTimes(1);

    // Close via backdrop
    fireEvent.click(screen.getByTestId("riven-details-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(2);

    // Close via Escape
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("updates displayed stat values and ranges when switching weapon variant and rank", async () => {
    render(
      <RivenDetailsModal
        open={true}
        listing={PHANTASMA_LISTING}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={false}
        onBack={vi.fn()}
        onSelectSimilar={vi.fn()}
        onClose={vi.fn()}
        onCopyWhisper={vi.fn()}
      />,
    );

    const variantSelect = screen.getByLabelText("Weapon variant") as HTMLSelectElement;
    fireEvent.change(variantSelect, { target: { value: "Phantasma Prime" } });

    // 140.8 * (0.7 / 1.2) = 82.1%
    await waitFor(() => {
      expect(screen.getByText(/\+82\.1%/)).toBeTruthy();
    });

    const rankSelect = screen.getByLabelText("Rank") as HTMLSelectElement;
    fireEvent.change(rankSelect, { target: { value: "0" } });

    // 82.1 / 9 = 9.1%
    await waitFor(() => {
      expect(screen.getByText(/\+9\.1%/)).toBeTruthy();
    });
    expect(screen.getByText(/Rank 0\/8/)).toBeTruthy();
  });

  it("loads similar rivens, filters by source, sorts, and handles fetch errors with retry", async () => {
    render(
      <RivenDetailsModal
        open={true}
        listing={PHANTASMA_LISTING}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={false}
        onBack={vi.fn()}
        onSelectSimilar={vi.fn()}
        onClose={vi.fn()}
        onCopyWhisper={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("1,800p")).toBeTruthy();
      expect(screen.getByText("900p")).toBeTruthy();
    });

    const similarSection = screen.getByTestId("similar-rivens-section");
    fireEvent.click(within(similarSection).getByRole("button", { name: /riven\.market/i }));
    expect(within(similarSection).queryByText("1,800p")).toBeNull();
    expect(within(similarSection).getByText("900p")).toBeTruthy();

    fireEvent.click(within(similarSection).getByRole("button", { name: /^All/i }));
    const orderSelect = within(similarSection).getByLabelText("Order similar rivens");
    fireEvent.change(orderSelect, { target: { value: "price_asc" } });
    const cards = within(similarSection).getAllByTestId("similar-riven-card");
    expect(cards[0].textContent).toContain("900p");
    expect(cards[1].textContent).toContain("1,800p");

    // Error + retry flow
    cleanup();
    clearSimilarRivensCache();
    searchRivensMock
      .mockRejectedValueOnce(new Error("Network down"))
      .mockResolvedValueOnce({
        listings: [PHANTASMA_LISTING, SIMILAR_WFM],
        warnings: [],
        totalFetched: 2,
        fetchedAtMs: Date.now(),
      });

    render(
      <RivenDetailsModal
        open={true}
        listing={PHANTASMA_LISTING}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={false}
        onBack={vi.fn()}
        onSelectSimilar={vi.fn()}
        onClose={vi.fn()}
        onCopyWhisper={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Network down/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText("1,800p")).toBeTruthy();
    });
  });

  it("drills into a similar riven via Details > and returns via Back without refetching cache", async () => {
    const onSelectSimilar = vi.fn();
    const onBack = vi.fn();

    const { rerender } = render(
      <RivenDetailsModal
        open={true}
        listing={PHANTASMA_LISTING}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={false}
        onBack={onBack}
        onSelectSimilar={onSelectSimilar}
        onClose={vi.fn()}
        onCopyWhisper={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText("1,800p")).toBeTruthy();
    });
    expect(searchRivensMock).toHaveBeenCalledTimes(1);

    const similarSection = screen.getByTestId("similar-rivens-section");
    const detailButtons = within(similarSection).getAllByRole("button", {
      name: /Details/i,
    });
    fireEvent.click(detailButtons[0]);
    expect(onSelectSimilar).toHaveBeenCalledWith(
      expect.objectContaining({ id: "ph_sim_wfm" }),
    );

    // Simulate parent pushing SIMILAR_WFM onto detailsStack
    rerender(
      <RivenDetailsModal
        open={true}
        listing={SIMILAR_WFM}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={true}
        onBack={onBack}
        onSelectSimilar={onSelectSimilar}
        onClose={vi.fn()}
        onCopyWhisper={vi.fn()}
      />,
    );

    expect(screen.getByText("Sati-hexacan")).toBeTruthy();
    const backBtn = screen.getByRole("button", { name: /Back/i });
    fireEvent.click(backBtn);
    expect(onBack).toHaveBeenCalledTimes(1);
    // Cache hit — still only 1 searchRivens call
    expect(searchRivensMock).toHaveBeenCalledTimes(1);
  });

  it("renders similar rivens using unified RivenCard with name, chips, attribute values, grades, and seller status", async () => {
    render(
      <RivenDetailsModal
        open={true}
        listing={PHANTASMA_LISTING}
        weapon={PHANTASMA_WEAPON}
        weaponDetails={PHANTASMA_DETAILS}
        attributes={ATTRS}
        canGoBack={false}
        onBack={vi.fn()}
        onSelectSimilar={vi.fn()}
        onClose={vi.fn()}
        onCopyWhisper={vi.fn()}
      />,
    );

    const similarSection = screen.getByTestId("similar-rivens-section");
    await waitFor(() => {
      expect(within(similarSection).getByText("Sati-hexacan")).toBeTruthy();
    });

    const cards = within(similarSection).getAllByTestId("similar-riven-card");
    const wfmCard = cards.find((c) => c.textContent?.includes("Sati-hexacan"));
    expect(wfmCard).toBeTruthy();

    const scoped = within(wfmCard!);
    expect(scoped.getByText("Sati-hexacan")).toBeTruthy();
    expect(scoped.getByText("MR 10")).toBeTruthy();
    expect(scoped.getByText("R8")).toBeTruthy();
    expect(scoped.getByText("12 rolls")).toBeTruthy();
    expect(scoped.getByText(/\+140\.8%/)).toBeTruthy();
    expect(scoped.getByTestId("riven-card-grade").textContent).toContain(
      "Perfect",
    );
    const attrGrades = scoped
      .getAllByTestId("riven-card-attr-grade")
      .map((el) => el.textContent);
    expect(attrGrades).toContain("A-");
    expect(attrGrades).toContain("B+");
    expect(scoped.getByText("SellerWfm")).toBeTruthy();
    expect(scoped.getByText("Online")).toBeTruthy();
    expect(scoped.getByRole("button", { name: /^Details$/i })).toBeTruthy();
    expect(scoped.getByRole("button", { name: /^Website$/i })).toBeTruthy();
  });
});
