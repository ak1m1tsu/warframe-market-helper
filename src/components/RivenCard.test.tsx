// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { RivenListing } from "../types/wfm";
import { RivenCard } from "./RivenCard";

afterEach(() => {
  cleanup();
});

const SAMPLE_LISTING: RivenListing = {
  id: "ph1",
  source: "warframe_market",
  weaponSlug: "phantasma",
  weaponName: "Phantasma",
  rivenName: "Hexa-satimna",
  price: 1200,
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
  ],
  matchPercent: 100,
  sellerName: "TennoA",
  sellerStatus: "ingame",
  listingUrl: "https://warframe.market/auction/ph1",
  whisperMessage: "/w TennoA Hi",
};

describe("RivenCard", () => {
  it("renders Details button and invokes onOpenDetails with listing", () => {
    const onOpenDetails = vi.fn();
    render(
      <RivenCard
        listing={SAMPLE_LISTING}
        onCopyWhisper={vi.fn()}
        onOpenDetails={onOpenDetails}
      />,
    );

    const detailsBtn = screen.getByRole("button", { name: /^Details$/i });
    fireEvent.click(detailsBtn);
    expect(onOpenDetails).toHaveBeenCalledTimes(1);
    expect(onOpenDetails).toHaveBeenCalledWith(SAMPLE_LISTING);
  });

  it("omits Details button when onOpenDetails is not provided", () => {
    render(<RivenCard listing={SAMPLE_LISTING} onCopyWhisper={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /^Details$/i })).toBeNull();
  });
});
