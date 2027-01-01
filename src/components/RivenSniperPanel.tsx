import { useState } from "react";
import {
  AlertTriangle,
  Bell,
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  Info,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type {
  DiscordConfigView,
  RivenAttributeMeta,
  RivenSniperConfig,
  RivenSniperRuntimeState,
  RivenSniperSnapshot,
  RivenSniperStatus,
  RivenListing,
  RivenWeapon,
} from "../types/wfm";
import * as ipc from "../lib/ipc";
import { formatRivenAttrValue, summarizeRivenFilter } from "../lib/riven";

interface RivenSniperPanelProps {
  snapshot: RivenSniperSnapshot;
  weapons: RivenWeapon[];
  attributes: RivenAttributeMeta[];
  discordConfig: DiscordConfigView;
  busyId: string | null;
  onCreateClick: () => void;
  onEditClick: (config: RivenSniperConfig) => void;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onScanNow: (id: string) => void;
  onDelete: (id: string) => void;
  onClearHits: () => void;
  onOpenDiscordSettings: () => void;
  onCopyWhisper: (message: string, sellerName: string) => Promise<void> | void;
  onOpenDetails?: (listing: RivenListing) => void;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

function getStatusPill(
  config: RivenSniperConfig,
  state?: RivenSniperRuntimeState,
): { label: string; className: string } {
  const status: RivenSniperStatus = !config.enabled
    ? "paused"
    : state?.status ?? "idle";

  switch (status) {
    case "active":
      return {
        label: "Active",
        className: "border-ingame/50 bg-ingame/15 text-[#86efac]",
      };
    case "scanning":
      return {
        label: "Scanning",
        className: "border-cyan/50 bg-cyan/15 text-cyan animate-pulse",
      };
    case "error":
      return {
        label: "Error",
        className: "border-red-500/50 bg-red-500/15 text-red-300",
      };
    case "paused":
      return {
        label: "Paused",
        className: "border-border bg-elevated text-muted",
      };
    default:
      return {
        label: "Idle",
        className: "border-border bg-elevated text-foreground",
      };
  }
}

export function RivenSniperPanel({
  snapshot,
  weapons,
  attributes,
  discordConfig,
  busyId,
  onCreateClick,
  onEditClick,
  onToggleEnabled,
  onScanNow,
  onDelete,
  onClearHits,
  onOpenDiscordSettings,
  onCopyWhisper,
  onOpenDetails,
  onNotify,
}: RivenSniperPanelProps) {
  const [copiedHitId, setCopiedHitId] = useState<string | null>(null);

  const discordReady = discordConfig.enabled && discordConfig.hasWebhookUrl;
  const stateById = new Map(snapshot.states.map((s) => [s.configId, s]));

  async function handleCopyHit(
    hitId: string,
    message: string,
    sellerName: string,
  ) {
    await onCopyWhisper(message, sellerName);
    setCopiedHitId(hitId);
    window.setTimeout(() => {
      setCopiedHitId((prev) => (prev === hitId ? null : prev));
    }, 1500);
  }

  async function handleOpenUrl(url: string) {
    try {
      await ipc.openExternalUrl(url);
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    }
  }

  return (
    <div className="space-y-4">
      {!discordReady && (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex flex-wrap items-center justify-between gap-3 border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            <span>
              Discord notifications are not enabled or missing a webhook URL.
              Snipers will still record hits locally.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenDiscordSettings}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex shrink-0 items-center gap-1.5 border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 font-medium text-amber-100 transition-colors hover:bg-amber-500/30"
          >
            <Bell className="h-3.5 w-3.5" />
            Open Discord Settings
          </button>
        </div>
      )}

      {/* Watchers Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">
            Active Watchers
          </h2>
          <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-muted">
            {snapshot.configs.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onCreateClick}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1.5 bg-gold px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          New Sniper
        </button>
      </div>

      {/* Watcher Cards */}
      {snapshot.configs.length === 0 ? (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex flex-col items-center justify-center gap-2 border border-dashed border-border bg-surface px-6 py-10 text-center"
        >
          <Crosshair className="h-7 w-7 text-muted" />
          <p className="text-sm font-medium text-foreground">
            No Riven snipers configured yet
          </p>
          <p className="max-w-md text-xs text-muted">
            Create a watcher here or run a search and click Save as Sniper to
            monitor new listings automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {snapshot.configs.map((config) => {
            const state = stateById.get(config.id);
            const pill = getStatusPill(config, state);
            const chips = summarizeRivenFilter(
              config.filter,
              weapons,
              attributes,
            );
            const isBusy = busyId === config.id;

            return (
              <article
                key={config.id}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex flex-col gap-2.5 border border-border bg-surface p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {config.name}
                      </h3>
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${pill.className}`}
                      >
                        {pill.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted">
                      {config.filter.sources.includes("warframe_market") && (
                        <span className="rounded border border-cyan/30 bg-cyan/10 px-1.5 py-0.5 text-cyan">
                          WFM
                        </span>
                      )}
                      {config.filter.sources.includes("riven_market") && (
                        <span className="rounded border border-purple-400/30 bg-purple-500/10 px-1.5 py-0.5 text-purple-300">
                          RM
                        </span>
                      )}
                      <span className="font-mono">
                        Every {config.pollIntervalSecs}s
                      </span>
                      {config.notifyDiscord && (
                        <span className="text-gold">Discord</span>
                      )}
                    </div>
                  </div>

                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={config.enabled}
                      disabled={isBusy}
                      onChange={(e) =>
                        onToggleEnabled(config.id, e.target.checked)
                      }
                      className="h-4 w-4 accent-gold"
                    />
                    {config.enabled ? "On" : "Off"}
                  </label>
                </div>

                {/* Filter summary chips */}
                <div className="flex flex-wrap gap-1.5">
                  {chips.map((chip, idx) => {
                    let cls = "border-border bg-canvas text-muted";
                    if (chip.kind === "weapon") {
                      cls = "border-gold/30 bg-gold/10 text-gold";
                    } else if (chip.kind === "positive") {
                      cls = "border-cyan/30 bg-cyan/10 text-cyan";
                    } else if (chip.kind === "negative") {
                      cls = "border-rose-400/30 bg-rose-500/10 text-rose-300";
                    }
                    return (
                      <span
                        key={`${chip.label}-${idx}`}
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${cls}`}
                      >
                        {chip.label}
                        {chip.required && (
                          <span className="rounded bg-black/30 px-1 py-0 text-[9px] font-bold uppercase text-foreground">
                            REQ
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>

                {/* Stats & Error */}
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-muted">
                  <span>Seen: {state?.seenCount ?? 0}</span>
                  <span>Matched: {state?.matchedCount ?? 0}</span>
                  <span>
                    Last scan:{" "}
                    {typeof state?.lastScanMs === "number"
                      ? new Date(state.lastScanMs).toLocaleTimeString()
                      : "Never"}
                  </span>
                </div>

                {state?.lastError && (
                  <div
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 font-mono text-[11px] text-red-300"
                  >
                    {state.lastError}
                  </div>
                )}

                {/* Actions */}
                <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onScanNow(config.id)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
                  >
                    {state?.status === "scanning" || isBusy ? (
                      <RefreshCw className="h-3 w-3 animate-spin" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                    Scan Now
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onEditClick(config)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-gold/60 hover:text-gold disabled:opacity-50"
                  >
                    <Pencil className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onDelete(config.id)}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="ml-auto flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recent Sniper Hits Feed */}
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              Recent Sniper Hits
            </h2>
            <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-muted">
              {snapshot.recentHits.length}
            </span>
          </div>
          {snapshot.recentHits.length > 0 && (
            <button
              type="button"
              onClick={onClearHits}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:border-red-500/50 hover:text-red-300"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        {snapshot.recentHits.length === 0 ? (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-border bg-surface px-4 py-6 text-center text-xs text-muted"
          >
            No sniper hits detected yet.
          </div>
        ) : (
          <div className="space-y-2">
            {snapshot.recentHits.map((hit) => {
              const { listing } = hit;
              const isCopied = copiedHitId === hit.id;
              return (
                <div
                  key={hit.id}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="flex flex-col gap-2 border border-border bg-surface p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono text-muted">
                        {new Date(hit.detectedAtMs).toLocaleString()}
                      </span>
                      <span className="rounded bg-elevated px-1.5 py-0.5 font-medium text-foreground">
                        {hit.configName}
                      </span>
                      {hit.discordSent && (
                        <span className="rounded border border-ingame/40 bg-ingame/15 px-1.5 py-0.5 text-[10px] font-medium text-[#86efac]">
                          Discord sent
                        </span>
                      )}
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          listing.source === "warframe_market"
                            ? "border-cyan/30 bg-cyan/10 text-cyan"
                            : "border-purple-400/30 bg-purple-500/10 text-purple-300"
                        }`}
                      >
                        {listing.source === "warframe_market"
                          ? "warframe.market"
                          : "riven.market"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {listing.rivenName}
                      </span>
                      <span className="text-xs text-muted">
                        {listing.weaponName}
                      </span>
                      <span className="font-mono text-sm font-bold text-gold">
                        {typeof listing.price === "number"
                          ? `${listing.price}p`
                          : "Offer"}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
                      {listing.attributes.map((attr, idx) => (
                        <span
                          key={`${attr.slug}-${idx}`}
                          className={
                            attr.positive
                              ? attr.matched
                                ? "font-medium text-cyan"
                                : "text-foreground/80"
                              : attr.matched
                                ? "font-medium text-rose-300"
                                : "text-rose-400/80"
                          }
                        >
                          <span className="font-mono">
                            {formatRivenAttrValue(attr)}
                          </span>{" "}
                          {attr.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyHit(
                          hit.id,
                          listing.whisperMessage,
                          listing.sellerName,
                        )
                      }
                      style={{ borderRadius: "var(--ui-radius)" }}
                      className={`flex items-center gap-1 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        isCopied
                          ? "border-ingame/60 bg-ingame/15 text-[#86efac]"
                          : "border-border bg-elevated text-foreground hover:border-cyan/60 hover:text-cyan"
                      }`}
                    >
                      {isCopied ? (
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
                      onClick={() => handleOpenUrl(listing.listingUrl)}
                      style={{ borderRadius: "var(--ui-radius)" }}
                      className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-gold/60 hover:text-gold"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Website
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
