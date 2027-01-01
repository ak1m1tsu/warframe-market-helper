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
  RivenSniperSnapshot,
  RivenWeapon,
} from "../types/wfm";
import { clearSimilarRivensCache } from "../lib/rivenSimilarCache";
import { RivensTab } from "./RivensTab";

const searchRivensMock = vi.fn();
const getRivenWeaponDetailsMock = vi.fn();
const openExternalUrlMock = vi.fn();

vi.mock("../lib/ipc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/ipc")>();
  return {
    ...actual,
    searchRivens: (...args: unknown[]) => searchRivensMock(...args),
    getRivenWeaponDetails: (...args: unknown[]) =>
      getRivenWeaponDetailsMock(...args),
    openExternalUrl: (...args: unknown[]) => openExternalUrlMock(...args),
  };
});

vi.mock("./ItemImage", () => ({
  ItemImage: ({ alt }: { alt?: string }) => (
    <div data-testid="mock-item-image">{alt}</div>
  ),
}));

const WEAPONS: RivenWeapon[] = [
  {
    id: "w_ph",
    slug: "phantasma",
    name: "Phantasma",
    group: "primary",
    rivenType: "shotgun",
    disposition: 1.2,
    reqMasteryRank: 9,
  },
];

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
];

const LISTING_A: RivenListing = {
  id: "e2e_a",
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
      matched: true,
    },
    {
      slug: "status_damage",
      name: "Status Damage",
      value: 104.2,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: true,
    },
    {
      slug: "status_chance",
      name: "Status Chance",
      value: 108.1,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: true,
    },
    {
      slug: "puncture_damage",
      name: "Puncture",
      value: -151.4,
      positive: false,
      unit: "percent",
      positiveIsNegative: false,
      matched: true,
    },
  ],
  matchPercent: 100,
  sellerName: "SellerA",
  sellerStatus: "ingame",
  listingUrl: "https://warframe.market/auction/e2e_a",
  whisperMessage: "/w SellerA Hi phantasma A",
};

const LISTING_B: RivenListing = {
  ...LISTING_A,
  id: "e2e_b",
  rivenName: "Sati-hexatox",
  price: 1500,
  sellerName: "SellerB",
  listingUrl: "https://warframe.market/auction/e2e_b",
  whisperMessage: "/w SellerB Hi phantasma B",
};

beforeEach(() => {
  clearSimilarRivensCache();
  searchRivensMock.mockReset();
  getRivenWeaponDetailsMock.mockReset();
  openExternalUrlMock.mockReset();

  getRivenWeaponDetailsMock.mockResolvedValue({
    weapons: {
      phantasma: {
        weaponSlug: "phantasma",
        variants: [
          { name: "Phantasma", disposition: 1.2, isBase: true },
          { name: "Phantasma Prime", disposition: 0.7, isBase: false },
        ],
      },
    },
    fetchedAtUnix: 1_700_000_000,
    fromCache: true,
  });

  searchRivensMock.mockResolvedValue({
    listings: [LISTING_A, LISTING_B],
    warnings: [],
    totalFetched: 2,
    fetchedAtMs: Date.now(),
  });
});

afterEach(() => {
  cleanup();
  clearSimilarRivensCache();
});

describe("RivensTab Riven Details E2E", () => {
  it("Search -> Open Details -> Switch Variant & Rank -> Drill into Similar -> Copy Whisper -> Close", async () => {
    const onCopyWhisper = vi.fn();

    render(
      <RivensTab
        weapons={WEAPONS}
        attributes={ATTRS}
        catalogLoading={false}
        onRefreshCatalog={vi.fn()}
        sniperSnapshot={{ configs: [], states: [], recentHits: [] }}
        onSniperSnapshotChange={vi.fn()}
        discordConfig={{
          enabled: false,
          notifyTradeClosed: true,
          notifyAuthExpired: true,
          notifyWsDisconnect: true,
          notifyRivenSniper: true,
          hasWebhookUrl: false,
          delivery: {},
        }}
        onOpenDiscordSettings={vi.fn()}
        onCopyWhisper={onCopyWhisper}
        onNotify={vi.fn()}
      />,
    );

    // 1) Run search
    fireEvent.click(screen.getAllByRole("button", { name: /^Search$/i })[1]);
    await waitFor(() => {
      expect(screen.getByText("Hexa-satimna")).toBeTruthy();
    });

    // 2) Open Details on first card
    const detailsButtons = screen.getAllByRole("button", { name: /^Details$/i });
    fireEvent.click(detailsButtons[1]);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Hexa-satimna")).toBeTruthy();

    // 3) Switch weapon variant & rank
    await waitFor(() => {
      expect(
        (within(dialog).getByLabelText("Weapon variant") as HTMLSelectElement)
          .options.length,
      ).toBe(2);
    });
    fireEvent.change(within(dialog).getByLabelText("Weapon variant"), {
      target: { value: "Phantasma Prime" },
    });
    await waitFor(() => {
      expect(within(dialog).getByText(/\+82\.1%/)).toBeTruthy();
    });
    fireEvent.change(within(dialog).getByLabelText("Rank"), {
      target: { value: "0" },
    });
    await waitFor(() => {
      expect(within(dialog).getByText(/Rank 0\/8/)).toBeTruthy();
    });

    // 4) Drill into similar riven & return via Back
    const similarSection = within(dialog).getByTestId("similar-rivens-section");
    await waitFor(() => {
      expect(within(similarSection).getByText("1,500p")).toBeTruthy();
    });
    fireEvent.click(
      within(similarSection).getAllByRole("button", { name: /Details/i })[0],
    );
    await waitFor(() => {
      expect(within(dialog).getByText("Sati-hexatox")).toBeTruthy();
    });
    fireEvent.click(within(dialog).getByRole("button", { name: /Back/i }));
    await waitFor(() => {
      expect(within(dialog).getByText("Hexa-satimna")).toBeTruthy();
    });

    // 5) Copy Whisper inside modal
    fireEvent.click(within(dialog).getByRole("button", { name: /Copy Whisper/i }));
    expect(onCopyWhisper).toHaveBeenCalledWith(
      LISTING_A.whisperMessage,
      LISTING_A.sellerName,
    );

    // 6) Close via Escape — search results remain intact
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.getByText("Hexa-satimna")).toBeTruthy();
  });

  it("Sniper tab Recent Hit -> Open Details -> Open Website -> Close", async () => {
    const sniperSnapshot: RivenSniperSnapshot = {
      configs: [],
      states: [],
      recentHits: [
        {
          id: "sh1",
          configId: "cfg1",
          configName: "Phantasma Watch",
          detectedAtMs: 1_700_000_000_000,
          listing: LISTING_A,
          discordSent: true,
        },
      ],
    };

    render(
      <RivensTab
        weapons={WEAPONS}
        attributes={ATTRS}
        catalogLoading={false}
        onRefreshCatalog={vi.fn()}
        sniperSnapshot={sniperSnapshot}
        onSniperSnapshotChange={vi.fn()}
        discordConfig={{
          enabled: true,
          notifyTradeClosed: true,
          notifyAuthExpired: true,
          notifyWsDisconnect: true,
          notifyRivenSniper: true,
          hasWebhookUrl: true,
          delivery: {},
        }}
        onOpenDiscordSettings={vi.fn()}
        onCopyWhisper={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    // 1) Switch to Sniper tab
    fireEvent.click(screen.getByRole("button", { name: /^Sniper$/i }));
    await waitFor(() => {
      expect(screen.getByText("Hexa-satimna")).toBeTruthy();
    });

    // 2) Open Details on recent hit
    fireEvent.click(screen.getByRole("button", { name: /^Details$/i }));
    const dialog = await screen.findByRole("dialog");

    // 3) Click Website inside modal
    const headerWebsiteButtons = within(dialog).getAllByRole("button", {
      name: /^Website$/i,
    });
    fireEvent.click(headerWebsiteButtons[0]);
    expect(openExternalUrlMock).toHaveBeenCalledWith(LISTING_A.listingUrl);

    // 4) Close modal
    fireEvent.click(
      within(dialog).getByRole("button", { name: /Close riven details/i }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("Search displays graded Riven cards matching Details header and unified Similar Rivens cards", async () => {
    render(
      <RivensTab
        weapons={WEAPONS}
        attributes={ATTRS}
        catalogLoading={false}
        onRefreshCatalog={vi.fn()}
        sniperSnapshot={{ configs: [], states: [], recentHits: [] }}
        onSniperSnapshotChange={vi.fn()}
        discordConfig={{
          enabled: false,
          notifyTradeClosed: true,
          notifyAuthExpired: true,
          notifyWsDisconnect: true,
          notifyRivenSniper: true,
          hasWebhookUrl: false,
          delivery: {},
        }}
        onOpenDiscordSettings={vi.fn()}
        onCopyWhisper={vi.fn()}
        onNotify={vi.fn()}
      />,
    );

    fireEvent.click(screen.getAllByRole("button", { name: /^Search$/i })[1]);
    await waitFor(() => {
      expect(screen.getByText("Hexa-satimna")).toBeTruthy();
      expect(screen.getByText("Sati-hexatox")).toBeTruthy();
    });

    // Search cards display formatted prices, overall grade badges, and roll letter grades
    expect(screen.getByText("2,300p")).toBeTruthy();
    expect(screen.getByText("1,500p")).toBeTruthy();
    const searchGradeBadges = screen.getAllByTestId("riven-card-grade");
    expect(searchGradeBadges.length).toBeGreaterThanOrEqual(2);
    for (const badge of searchGradeBadges) {
      expect(badge.textContent).toContain("Perfect");
    }
    const searchAttrGrades = screen
      .getAllByTestId("riven-card-attr-grade")
      .map((el) => el.textContent);
    expect(searchAttrGrades).toContain("A-");
    expect(searchAttrGrades).toContain("B+");

    // Open Details on Hexa-satimna
    const detailsButtons = screen.getAllByRole("button", { name: /^Details$/i });
    fireEvent.click(detailsButtons[1]);

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByText("Perfect").length).toBeGreaterThan(0);

    // Similar Rivens section renders Sati-hexatox with unified RivenCard design
    const similarSection = within(dialog).getByTestId("similar-rivens-section");
    await waitFor(() => {
      expect(within(similarSection).getByText("Sati-hexatox")).toBeTruthy();
    });
    const similarCards = within(similarSection).getAllByTestId(
      "similar-riven-card",
    );
    const similarCard = within(similarCards[0]);
    expect(similarCard.getByTestId("riven-card-grade").textContent).toContain(
      "Perfect",
    );
    const simAttrGrades = similarCard
      .getAllByTestId("riven-card-attr-grade")
      .map((el) => el.textContent);
    expect(simAttrGrades).toContain("A-");
    expect(simAttrGrades).toContain("B+");
    expect(similarCard.getByText("MR 13")).toBeTruthy();
    expect(similarCard.getByText("R8")).toBeTruthy();
    expect(similarCard.getByText("58 rolls")).toBeTruthy();
    expect(similarCard.getByText("SellerB")).toBeTruthy();
    expect(similarCard.getByText("In-Game")).toBeTruthy();

    // Drill into similar riven and close with Escape
    fireEvent.click(similarCard.getByRole("button", { name: /^Details$/i }));
    await waitFor(() => {
      expect(within(dialog).getByText("Sati-hexatox")).toBeTruthy();
    });
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(screen.getByText("Hexa-satimna")).toBeTruthy();
    expect(
      screen
        .getAllByTestId("riven-card-grade")
        .every((el) => el.textContent?.includes("Perfect")),
    ).toBe(true);
  });
});
