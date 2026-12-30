import { useEffect, useState } from "react";
import { Check, Download, RefreshCw } from "lucide-react";
import {
  APP_INFO,
  formatVersionDisplay,
  resolveAppVersion,
} from "../../lib/appInfo";
import type {
  UpdateChannel,
  UpdateCheckResult,
  UpdateProgressEvent,
  UpdateProgressStage,
  UpdateSettings,
} from "../../types/wfm";

interface UpdatesSectionProps {
  settings: UpdateSettings;
  lastUpdateCheck: UpdateCheckResult | null;
  updateChecking: boolean;
  updateInstalling: boolean;
  updateProgress: UpdateProgressEvent | null;
  updateError: string | null;
  onSaveSettings: (next: UpdateSettings) => Promise<UpdateSettings>;
  onCheckForUpdate: () => Promise<UpdateCheckResult>;
  onInstallUpdate: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatCheckedAt(timestampMs: number): string {
  try {
    return new Date(timestampMs).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "";
  }
}

function formatPubDate(pubDate: string): string {
  const parsed = Date.parse(pubDate);
  if (Number.isNaN(parsed)) return pubDate;
  return new Date(parsed).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatStageLabel(stage: UpdateProgressStage): string {
  switch (stage) {
    case "started":
      return "Starting download...";
    case "downloading":
      return "Downloading update...";
    case "installing":
      return "Installing update...";
    case "finished":
      return "Update ready — restarting...";
  }
}

function ChannelBadge({ channel }: { channel: UpdateChannel }) {
  return (
    <span
      style={{ borderRadius: "var(--ui-radius)" }}
      className={`shrink-0 border px-2 py-0.5 text-[11px] font-medium ${
        channel === "dev"
          ? "border-cyan/40 bg-cyan/10 text-cyan"
          : "border-gold/40 bg-gold/10 text-gold"
      }`}
    >
      {channel === "dev" ? "Dev" : "Stable"}
    </span>
  );
}

export function UpdatesSection({
  settings,
  lastUpdateCheck,
  updateChecking,
  updateInstalling,
  updateProgress,
  updateError,
  onSaveSettings,
  onCheckForUpdate,
  onInstallUpdate,
}: UpdatesSectionProps) {
  const [runtimeVersion, setRuntimeVersion] = useState<string>(
    APP_INFO.fallbackVersion,
  );

  useEffect(() => {
    let active = true;
    resolveAppVersion().then((resolved) => {
      if (active) setRuntimeVersion(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  const formattedRuntime = formatVersionDisplay(runtimeVersion);
  const currentDisplayTag =
    lastUpdateCheck?.currentDisplayTag ?? formattedRuntime.displayTag;
  const currentChannel: UpdateChannel =
    lastUpdateCheck?.currentChannel ?? formattedRuntime.channel;
  const availableUpdate =
    lastUpdateCheck?.status === "available" ? lastUpdateCheck.update : undefined;

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
      {/* Current Version Card */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-canvas/50 p-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <div className="text-[11px] font-medium text-muted">
              Current Build · {APP_INFO.name}
            </div>
            <div className="font-mono text-sm font-semibold text-foreground">
              {currentDisplayTag}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <ChannelBadge channel={currentChannel} />
            {lastUpdateCheck?.status === "up_to_date" && (
              <span
                style={{ borderRadius: "var(--ui-radius)" }}
                className="inline-flex items-center gap-1 border border-ingame/40 bg-ingame/15 px-2 py-0.5 text-[11px] font-medium text-[#86efac]"
              >
                <Check className="h-3 w-3" />
                Up to date
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onCheckForUpdate().catch(() => {});
            }}
            disabled={updateChecking || updateInstalling}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 bg-gold px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${updateChecking ? "animate-spin" : ""}`}
            />
            Check for Updates
          </button>

          {lastUpdateCheck && (
            <span className="text-xs text-muted">
              Last checked: {formatCheckedAt(lastUpdateCheck.checkedAtMs)}
            </span>
          )}
        </div>
      </section>

      {/* Error Banner */}
      {updateError && (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          {updateError}
        </div>
      )}

      {/* Available Update Card */}
      {availableUpdate && (
        <section
          style={{ borderRadius: "var(--ui-radius)" }}
          className="space-y-3 border border-cyan/40 bg-canvas/50 p-4"
        >
          <h3 className="text-xs font-semibold tracking-wider text-cyan uppercase">
            Update Available
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-mono text-sm font-semibold text-cyan">
                  {availableUpdate.displayTag}
                </div>
                {availableUpdate.pubDate && (
                  <div className="text-xs text-muted">
                    Published {formatPubDate(availableUpdate.pubDate)}
                  </div>
                )}
              </div>
              <ChannelBadge channel={availableUpdate.channel} />
            </div>

            {availableUpdate.notes && (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="max-h-40 overflow-y-auto border border-border/70 bg-elevated/40 p-2.5 text-xs leading-relaxed whitespace-pre-wrap text-foreground"
              >
                {availableUpdate.notes}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onInstallUpdate().catch(() => {});
                }}
                disabled={updateInstalling || updateChecking}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 bg-gold px-3.5 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                Download &amp; Install
              </button>
            </div>

            {(updateProgress !== null || updateInstalling) && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted">
                    {updateProgress
                      ? formatStageLabel(updateProgress.stage)
                      : "Preparing update..."}
                  </span>
                  {typeof updateProgress?.percent === "number" && (
                    <span className="font-mono text-foreground">
                      {updateProgress.percent}%
                    </span>
                  )}
                </div>
                <div
                  role="progressbar"
                  aria-label="Update download progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={
                    typeof updateProgress?.percent === "number"
                      ? updateProgress.percent
                      : undefined
                  }
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="h-2 w-full overflow-hidden border border-border bg-elevated"
                >
                  <div
                    className="h-full bg-cyan transition-[width] duration-150"
                    style={{
                      width: `${
                        typeof updateProgress?.percent === "number"
                          ? Math.min(100, Math.max(0, updateProgress.percent))
                          : 0
                      }%`,
                    }}
                  />
                </div>
                {updateProgress && (
                  <div className="font-mono text-[11px] text-muted">
                    {formatBytes(updateProgress.downloadedBytes)}
                    {typeof updateProgress.totalBytes === "number"
                      ? ` / ${formatBytes(updateProgress.totalBytes)}`
                      : ""}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Update Preferences */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-canvas/50 p-4"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Update Preferences
        </h3>

        <div className="space-y-2">
          <label
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex cursor-pointer items-center justify-between gap-3 border border-border bg-canvas px-3 py-2.5"
          >
            <div>
              <div className="text-xs font-semibold text-foreground">
                Automatic Update Checks
              </div>
              <div className="text-xs text-muted">
                Silently check for new releases shortly after app startup
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoCheckEnabled}
              onChange={(e) => {
                onSaveSettings({
                  ...settings,
                  autoCheckEnabled: e.target.checked,
                }).catch(() => {});
              }}
              className="h-4 w-4 shrink-0 accent-gold"
            />
          </label>

          <label
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex cursor-pointer items-center justify-between gap-3 border border-border bg-canvas px-3 py-2.5"
          >
            <div>
              <div className="text-xs font-semibold text-foreground">
                Include Dev Builds
              </div>
              <div className="text-xs text-muted">
                Receive rolling preview builds from the master branch in addition
                to stable releases
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.includeDevBuilds}
              onChange={(e) => {
                onSaveSettings({
                  ...settings,
                  includeDevBuilds: e.target.checked,
                }).catch(() => {});
              }}
              className="h-4 w-4 shrink-0 accent-gold"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
