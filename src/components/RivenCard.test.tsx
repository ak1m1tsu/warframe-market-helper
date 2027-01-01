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

  it("renders overall grade badge, per-attribute roll letter grades, and formatted price", () => {
    render(
      <RivenCard
        listing={SAMPLE_LISTING}
        overallGrade="Perfect"
        overallGradeSummary="All positives recommended"
        evaluatedModifiers={[
          {
            attr: SAMPLE_LISTING.attributes[0],
            scaledValue: 140.8,
            hasRange: true,
            minValue: 121.2,
            maxValue: 148.1,
            rollPercent: 72.8,
            letterGrade: "A-",
            tier: "recommended",
          },
        ]}
        onCopyWhisper={vi.fn()}
        onOpenDetails={vi.fn()}
      />,
    );

    expect(screen.getByText("1,200p")).toBeTruthy();
    const gradeBadge = screen.getByTestId("riven-card-grade");
    expect(gradeBadge.textContent).toContain("Perfect");
    expect(gradeBadge.getAttribute("title")).toBe("All positives recommended");
    expect(screen.getByTestId("riven-card-attr-grade").textContent).toBe("A-");
  });

  it("omits grade badges and Copy Whisper cleanly when optional props are omitted", () => {
    render(
      <RivenCard
        listing={SAMPLE_LISTING}
        onOpenDetails={vi.fn()}
        testId="custom-card"
      />,
    );

    expect(screen.getByTestId("custom-card")).toBeTruthy();
    expect(screen.queryByTestId("riven-card-grade")).toBeNull();
    expect(screen.queryByTestId("riven-card-attr-grade")).toBeNull();
    expect(screen.queryByRole("button", { name: /Copy Whisper/i })).toBeNull();
    expect(screen.getByRole("button", { name: /^Details$/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Website$/i })).toBeTruthy();
  });
});
