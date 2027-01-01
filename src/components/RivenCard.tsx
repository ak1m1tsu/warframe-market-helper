import { useState } from "react";
import { Check, Copy, ExternalLink, Info, MessageSquareText } from "lucide-react";
import type { RivenListing, RivenSellerStatus } from "../types/wfm";
import * as ipc from "../lib/ipc";
import { formatRivenAttrValue } from "../lib/riven";

interface RivenCardProps {
  listing: RivenListing;
  onCopyWhisper: (message: string, sellerName: string) => Promise<void> | void;
  onOpenDetails?: (listing: RivenListing) => void;
  onError?: (message: string) => void;
}

function getSourceBadge(source: RivenListing["source"]) {
  if (source === "warframe_market") {
    return {
      label: "warframe.market",
      className: "border-cyan/40 bg-cyan/10 text-cyan",
    };
  }
  return {
    label: "riven.market",
    className: "border-purple-400/40 bg-purple-500/15 text-purple-300",
  };
}

function getSellerStatusBadge(status: RivenSellerStatus) {
  switch (status) {
    case "ingame":
      return {
        label: "In-Game",
        dot: "bg-ingame",
        text: "text-[#86efac]",
      };
    case "online":
      return {
        label: "Online",
        dot: "bg-online",
        text: "text-[#fcd34d]",
      };
    case "offline":
      return {
        label: "Offline",
        dot: "bg-invisible",
        text: "text-muted",
      };
    default:
      return {
        label: "Unknown",
        dot: "bg-invisible/60",
        text: "text-muted",
      };
  }
}

export function RivenCard({
  listing,
  onCopyWhisper,
  onOpenDetails,
  onError,
}: RivenCardProps) {
  const [copied, setCopied] = useState(false);
  const [showNote, setShowNote] = useState(false);

  const sourceBadge = getSourceBadge(listing.source);
  const statusBadge = getSellerStatusBadge(listing.sellerStatus);

  const hasPrice = typeof listing.price === "number";
  const hasBid = typeof listing.topBid === "number";
  const hasStarting = typeof listing.startingPrice === "number";
  const hasBuyout = typeof listing.buyoutPrice === "number";
  const showAuctionHint =
    !listing.isDirectSell && (hasBid || hasStarting || hasBuyout);

  async function handleCopy() {
    await onCopyWhisper(listing.whisperMessage, listing.sellerName);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function handleOpenUrl() {
    try {
      await ipc.openExternalUrl(listing.listingUrl);
    } catch (err) {
      onError?.(ipc.formatIpcError(err));
    }
  }

  return (
    <article
      style={{ borderRadius: "var(--ui-radius)" }}
      className="flex flex-col gap-2.5 border border-border bg-surface p-3 transition-colors hover:border-cyan/40"
    >
      {/* Header: Platform + Price */}
      <div className="flex items-start justify-between gap-2">
        <span
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${sourceBadge.className}`}
        >
          {sourceBadge.label}
        </span>

        <div className="text-right">
          <div className="font-mono text-base font-bold leading-tight text-gold">
            {hasPrice ? `${listing.price}p` : "Offer"}
          </div>
          {showAuctionHint && (
            <div className="font-mono text-[10px] text-muted">
              {hasBid
                ? `Bid ${listing.topBid}p`
                : hasStarting
                  ? `Start ${listing.startingPrice}p`
                  : ""}
              {hasBuyout && (hasBid || hasStarting) ? " · " : ""}
              {hasBuyout ? `B/O ${listing.buyoutPrice}p` : ""}
            </div>
          )}
        </div>
      </div>

      {/* Title & Chips */}
      <div className="space-y-1">
        <h3 className="truncate text-sm font-semibold text-foreground" title={listing.rivenName}>
          {listing.rivenName}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="rounded bg-elevated px-1.5 py-0.5 text-muted">
            {listing.weaponName}
          </span>
          {typeof listing.masteryLevel === "number" && (
            <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-foreground">
              MR {listing.masteryLevel}
            </span>
          )}
          {typeof listing.modRank === "number" && (
            <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-foreground">
              R{listing.modRank}
            </span>
          )}
          {typeof listing.rerolls === "number" && (
            <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-foreground">
              {listing.rerolls} {listing.rerolls === 1 ? "roll" : "rolls"}
            </span>
          )}
          {listing.polarity && (
            <span className="rounded bg-elevated px-1.5 py-0.5 uppercase text-muted">
              {listing.polarity}
            </span>
          )}
        </div>
      </div>

      {/* Attributes */}
      <ul className="space-y-1 rounded border border-border/60 bg-canvas/60 px-2.5 py-2 text-xs">
        {listing.attributes.map((attr, idx) => {
          const valStr = formatRivenAttrValue(attr);
          let colorClass = "text-muted";
          if (attr.positive) {
            colorClass = attr.matched
              ? "font-semibold text-cyan"
              : "text-foreground/80";
          } else {
            colorClass = attr.matched
              ? "font-semibold text-rose-300"
              : "text-rose-400/80";
          }

          return (
            <li
              key={`${attr.slug}-${idx}`}
              className={`flex items-baseline gap-1.5 ${colorClass}`}
            >
              <span className="font-mono">{valStr}</span>
              <span className="truncate">{attr.name}</span>
            </li>
          );
        })}
        {listing.attributes.length === 0 && (
          <li className="text-muted">No attributes listed</li>
        )}
      </ul>

      {/* Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span
          className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
            listing.matchPercent >= 100
              ? "bg-cyan/15 text-cyan"
              : listing.matchPercent >= 66
                ? "bg-gold/15 text-gold"
                : "bg-elevated text-muted"
          }`}
        >
          {listing.matchPercent}% match
        </span>

        <div className="flex min-w-0 items-center gap-2">
          <span
            className="max-w-[120px] truncate text-xs text-foreground"
            title={listing.sellerName}
          >
            {listing.sellerName}
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-medium ${statusBadge.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusBadge.dot}`} />
            {statusBadge.label}
          </span>
        </div>
      </div>

      {/* Optional Note */}
      {listing.note && showNote && (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="border border-border bg-canvas px-2 py-1.5 text-[11px] text-muted"
        >
          {listing.note}
        </div>
      )}

      {/* Actions */}
      <div className="mt-auto flex items-center gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={handleCopy}
          style={{ borderRadius: "var(--ui-radius)" }}
          className={`flex flex-1 items-center justify-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            copied
              ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
              : "border-border bg-elevated text-foreground hover:border-cyan/60 hover:text-cyan"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Whisper
            </>
          )}
        </button>

        {onOpenDetails && (
          <button
            type="button"
            onClick={() => onOpenDetails(listing)}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
            title="View detailed stats, grades, and similar rivens"
          >
            <Info className="h-3.5 w-3.5" />
            Details
          </button>
        )}

        <button
          type="button"
          onClick={handleOpenUrl}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-gold/60 hover:text-gold"
          title="Open listing in browser"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Website
        </button>

        {listing.note && (
          <button
            type="button"
            onClick={() => setShowNote((prev) => !prev)}
            style={{ borderRadius: "var(--ui-radius)" }}
            className={`flex items-center border px-2 py-1.5 text-xs transition-colors ${
              showNote
                ? "border-cyan/60 bg-cyan/10 text-cyan"
                : "border-border bg-elevated text-muted hover:text-foreground"
            }`}
            title={showNote ? "Hide seller note" : "Show seller note"}
            aria-label="Toggle seller note"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </article>
  );
}
