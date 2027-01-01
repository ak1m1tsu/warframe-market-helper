// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { RivenSniperSnapshot } from "../types/wfm";
import { RivenSniperPanel } from "./RivenSniperPanel";

afterEach(() => {
  cleanup();
});

const SAMPLE_HIT_LISTING = {
  id: "hit_l1",
  source: "warframe_market" as const,
  weaponSlug: "phantasma",
  weaponName: "Phantasma",
  rivenName: "Hexa-satimna",
  price: 1500,
  isDirectSell: true,
  masteryLevel: 13,
  modRank: 8,
  rerolls: 58,
  polarity: "madurai",
  attributes: [
    {
      slug: "status_damage",
      name: "Status Damage",
      value: 104.2,
      positive: true,
      unit: "percent",
      positiveIsNegative: false,
      matched: true,
    },
  ],
  matchPercent: 100,
  sellerName: "TennoSniper",
  sellerStatus: "ingame" as const,
  listingUrl: "https://warframe.market/auction/hit_l1",
  whisperMessage: "/w TennoSniper Hi",
};

const SAMPLE_SNAPSHOT: RivenSniperSnapshot = {
  configs: [],
  states: [],
  recentHits: [
    {
      id: "h1",
      configId: "cfg1",
      configName: "Phantasma Watch",
      detectedAtMs: 1_700_000_000_000,
      listing: SAMPLE_HIT_LISTING,
      discordSent: true,
    },
  ],
};

describe("RivenSniperPanel", () => {
  it("renders Details button on recent sniper hits and invokes onOpenDetails", () => {
    const onOpenDetails = vi.fn();
    render(
      <RivenSniperPanel
        snapshot={SAMPLE_SNAPSHOT}
        weapons={[]}
        attributes={[]}
        discordConfig={{
          enabled: true,
          notifyTradeClosed: true,
          notifyAuthExpired: true,
          notifyWsDisconnect: true,
          notifyRivenSniper: true,
          hasWebhookUrl: true,
          delivery: {},
        }}
        busyId={null}
        onCreateClick={vi.fn()}
        onEditClick={vi.fn()}
        onToggleEnabled={vi.fn()}
        onScanNow={vi.fn()}
        onDelete={vi.fn()}
        onClearHits={vi.fn()}
        onOpenDiscordSettings={vi.fn()}
        onCopyWhisper={vi.fn()}
        onNotify={vi.fn()}
        onOpenDetails={onOpenDetails}
      />,
    );

    const detailsBtn = screen.getByRole("button", { name: /^Details$/i });
    fireEvent.click(detailsBtn);
    expect(onOpenDetails).toHaveBeenCalledTimes(1);
    expect(onOpenDetails).toHaveBeenCalledWith(SAMPLE_HIT_LISTING);
  });
});
