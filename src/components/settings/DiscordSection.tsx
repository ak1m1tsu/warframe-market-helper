import { useEffect, useState } from "react";
import { Check, Send, Trash2 } from "lucide-react";
import type {
  DiscordConfigView,
  SaveDiscordSettingsRequest,
} from "../../types/wfm";
import * as ipc from "../../lib/ipc";

export interface DiscordSectionProps {
  open: boolean;
  discordConfig: DiscordConfigView;
  onSaveDiscordSettings: (
    req: SaveDiscordSettingsRequest,
  ) => Promise<DiscordConfigView>;
  onTestDiscordWebhook: () => Promise<DiscordConfigView>;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

export function DiscordSection({
  open,
  discordConfig,
  onSaveDiscordSettings,
  onTestDiscordWebhook,
  onNotify,
}: DiscordSectionProps) {
  const [discordEnabled, setDiscordEnabled] = useState(discordConfig.enabled);
  const [notifyTradeClosed, setNotifyTradeClosed] = useState(
    discordConfig.notifyTradeClosed,
  );
  const [notifyAuthExpired, setNotifyAuthExpired] = useState(
    discordConfig.notifyAuthExpired,
  );
  const [notifyWsDisconnect, setNotifyWsDisconnect] = useState(
    discordConfig.notifyWsDisconnect,
  );
  const [notifyRivenSniper, setNotifyRivenSniper] = useState(
    discordConfig.notifyRivenSniper,
  );
  const [mentionUserId, setMentionUserId] = useState(
    discordConfig.mentionUserId ?? "",
  );
  const [webhookInput, setWebhookInput] = useState("");
  const [editingWebhookUrl, setEditingWebhookUrl] = useState(false);
  const [discordSaving, setDiscordSaving] = useState(false);
  const [discordTesting, setDiscordTesting] = useState(false);
  const [discordError, setDiscordError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDiscordEnabled(discordConfig.enabled);
      setNotifyTradeClosed(discordConfig.notifyTradeClosed);
      setNotifyAuthExpired(discordConfig.notifyAuthExpired);
      setNotifyWsDisconnect(discordConfig.notifyWsDisconnect);
      setNotifyRivenSniper(discordConfig.notifyRivenSniper);
      setMentionUserId(discordConfig.mentionUserId ?? "");
      setWebhookInput("");
      setEditingWebhookUrl(false);
      setDiscordError(null);
    }
  }, [
    open,
    discordConfig.enabled,
    discordConfig.notifyTradeClosed,
    discordConfig.notifyAuthExpired,
    discordConfig.notifyWsDisconnect,
    discordConfig.notifyRivenSniper,
    discordConfig.mentionUserId,
    discordConfig.hasWebhookUrl,
  ]);

  async function handleSaveDiscord() {
    setDiscordError(null);
    setDiscordSaving(true);
    try {
      const trimmedUrl = webhookInput.trim();
      const saved = await onSaveDiscordSettings({
        enabled: discordEnabled,
        notifyTradeClosed,
        notifyAuthExpired,
        notifyWsDisconnect,
        notifyRivenSniper,
        mentionUserId: mentionUserId.trim() || undefined,
        newWebhookUrl: trimmedUrl.length > 0 ? trimmedUrl : undefined,
      });
      setWebhookInput("");
      setEditingWebhookUrl(false);
      setDiscordEnabled(saved.enabled);
      setNotifyTradeClosed(saved.notifyTradeClosed);
      setNotifyAuthExpired(saved.notifyAuthExpired);
      setNotifyWsDisconnect(saved.notifyWsDisconnect);
      setNotifyRivenSniper(saved.notifyRivenSniper);
      setMentionUserId(saved.mentionUserId ?? "");
      onNotify("Discord settings saved.", "success");
    } catch (err) {
      const msg = ipc.formatIpcError(err);
      setDiscordError(msg);
      onNotify(msg, "error");
    } finally {
      setDiscordSaving(false);
    }
  }

  async function handleClearDiscordWebhook() {
    setDiscordError(null);
    setDiscordSaving(true);
    try {
      await onSaveDiscordSettings({
        enabled: false,
        notifyTradeClosed,
        notifyAuthExpired,
        notifyWsDisconnect,
        notifyRivenSniper,
        mentionUserId: mentionUserId.trim() || undefined,
        clearWebhookUrl: true,
      });
      setDiscordEnabled(false);
      setWebhookInput("");
      setEditingWebhookUrl(false);
      onNotify("Discord webhook URL cleared.", "info");
    } catch (err) {
      const msg = ipc.formatIpcError(err);
      setDiscordError(msg);
      onNotify(msg, "error");
    } finally {
      setDiscordSaving(false);
    }
  }

  async function handleTestDiscord() {
    setDiscordError(null);
    setDiscordTesting(true);
    try {
      await onTestDiscordWebhook();
      onNotify("Test message sent to Discord.", "success");
    } catch (err) {
      const msg = ipc.formatIpcError(err);
      setDiscordError(msg);
      onNotify(msg, "error");
    } finally {
      setDiscordTesting(false);
    }
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
      {/* Master toggle */}
      <label
        style={{ borderRadius: "var(--ui-radius)" }}
        className="flex cursor-pointer items-center justify-between gap-3 border border-border bg-canvas/50 px-4 py-3"
      >
        <div>
          <div className="text-xs font-semibold text-foreground">
            Enable Discord notifications
          </div>
          <div className="text-xs text-muted">
            Send enabled trade logs and alerts to your webhook channel
          </div>
        </div>
        <input
          type="checkbox"
          checked={discordEnabled}
          onChange={(e) => setDiscordEnabled(e.target.checked)}
          className="h-4 w-4 shrink-0 accent-gold"
        />
      </label>

      {/* Webhook URL */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-canvas/50 p-4"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Webhook URL
        </h3>

        {discordConfig.hasWebhookUrl && !editingWebhookUrl ? (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex flex-wrap items-center justify-between gap-2.5 border border-border bg-canvas px-3 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-mono text-xs text-foreground">
                {discordConfig.webhookUrlHint ?? "Webhook URL saved"}
              </span>
              <span className="shrink-0 rounded bg-ingame/15 px-1.5 py-0.5 text-[11px] font-medium text-[#86efac]">
                Saved
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingWebhookUrl(true);
                  setWebhookInput("");
                  setDiscordError(null);
                }}
                disabled={discordSaving}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleClearDiscordWebhook}
                disabled={discordSaving}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <input
              type="password"
              value={webhookInput}
              onChange={(e) => {
                setWebhookInput(e.target.value);
                setDiscordError(null);
              }}
              placeholder="https://discord.com/api/webhooks/..."
              autoComplete="off"
              style={{ borderRadius: "var(--ui-radius)" }}
              className="w-full border border-border bg-canvas px-3 py-2 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
            />
            {discordConfig.hasWebhookUrl && editingWebhookUrl && (
              <button
                type="button"
                onClick={() => {
                  setEditingWebhookUrl(false);
                  setWebhookInput("");
                  setDiscordError(null);
                }}
                className="text-xs text-muted hover:text-foreground"
              >
                Cancel replace
              </button>
            )}
          </div>
        )}

        <p className="text-xs leading-relaxed text-muted">
          Stored securely in Windows Credential Manager, never included in
          exported UI JSON or logs, and follows your Network proxy
          settings. Optional <code className="text-foreground">?thread_id=...</code>{" "}
          is preserved.
        </p>
      </section>

      {/* Events (2x2 grid) */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-canvas/50 p-4"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Events
        </h3>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex cursor-pointer items-start justify-between gap-2.5 border border-border bg-canvas px-3 py-2.5"
          >
            <div>
              <div className="text-xs font-medium text-foreground">
                Trade closed (Sold / Bought)
              </div>
              <div className="text-[11px] leading-snug text-muted">
                Rich embed with price, bulk breakdown, attributes, and remaining qty
              </div>
            </div>
            <input
              type="checkbox"
              checked={notifyTradeClosed}
              onChange={(e) => setNotifyTradeClosed(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-gold"
            />
          </label>

          <label
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex cursor-pointer items-start justify-between gap-2.5 border border-border bg-canvas px-3 py-2.5"
          >
            <div>
              <div className="text-xs font-medium text-foreground">
                Auth session expired
              </div>
              <div className="text-[11px] leading-snug text-muted">
                Alert when your Warframe.market token expires and needs re-login
              </div>
            </div>
            <input
              type="checkbox"
              checked={notifyAuthExpired}
              onChange={(e) => setNotifyAuthExpired(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-gold"
            />
          </label>

          <label
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex cursor-pointer items-start justify-between gap-2.5 border border-border bg-canvas px-3 py-2.5"
          >
            <div>
              <div className="text-xs font-medium text-foreground">
                WebSocket disconnected &amp; reconnected
              </div>
              <div className="text-[11px] leading-snug text-muted">
                Alerts once after ~15s outage while Online/In-Game, then on recovery
              </div>
            </div>
            <input
              type="checkbox"
              checked={notifyWsDisconnect}
              onChange={(e) => setNotifyWsDisconnect(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-gold"
            />
          </label>

          <label
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex cursor-pointer items-start justify-between gap-2.5 border border-border bg-canvas px-3 py-2.5"
          >
            <div>
              <div className="text-xs font-medium text-foreground">
                Riven Sniper alerts
              </div>
              <div className="text-[11px] leading-snug text-muted">
                Send rich embeds when a Riven sniper matches a new listing
              </div>
            </div>
            <input
              type="checkbox"
              checked={notifyRivenSniper}
              onChange={(e) => setNotifyRivenSniper(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-gold"
            />
          </label>
        </div>
      </section>

      {/* Mention + Last Delivery side by side */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section
          style={{ borderRadius: "var(--ui-radius)" }}
          className="space-y-2 border border-border bg-canvas/50 p-4"
        >
          <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
            Critical Alert Mention (Optional)
          </h3>
          <input
            type="text"
            value={mentionUserId}
            onChange={(e) => {
              setMentionUserId(e.target.value);
              setDiscordError(null);
            }}
            placeholder="Discord User ID (e.g. 123456789012345678)"
            style={{ borderRadius: "var(--ui-radius)" }}
            className="w-full border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
          />
          <p className="text-[11px] leading-relaxed text-muted">
            Pings only on Auth Expired and WebSocket Disconnected alerts.
            Leave blank for no mentions.
          </p>
        </section>

        <section
          style={{ borderRadius: "var(--ui-radius)" }}
          className="space-y-2 border border-border bg-canvas/50 p-4 text-xs"
        >
          <div className="font-semibold tracking-wider text-muted uppercase">
            Last Delivery Status
          </div>
          {discordConfig.delivery.lastAttemptMs ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">
                  {discordConfig.delivery.lastEvent ?? "Notification"}
                </span>
                <span
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className={
                    discordConfig.delivery.lastError
                      ? "bg-red-500/15 px-1.5 py-0.5 text-[11px] font-medium text-red-400"
                      : "bg-ingame/15 px-1.5 py-0.5 text-[11px] font-medium text-[#86efac]"
                  }
                >
                  {discordConfig.delivery.lastError ? "Failed" : "Delivered"}
                </span>
              </div>
              <div className="font-mono text-[11px] text-muted">
                {new Date(
                  discordConfig.delivery.lastAttemptMs,
                ).toLocaleString()}
              </div>
              {discordConfig.delivery.lastError && (
                <div className="break-words font-mono text-[11px] text-red-300">
                  {discordConfig.delivery.lastError}
                </div>
              )}
            </div>
          ) : (
            <div className="text-muted">No notifications sent yet.</div>
          )}
        </section>
      </div>

      {discordError && (
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          {discordError}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSaveDiscord}
          disabled={discordSaving}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1.5 bg-gold px-3.5 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <Check className="h-3.5 w-3.5" />
          {discordSaving ? "Saving..." : "Save Settings"}
        </button>
        <button
          type="button"
          onClick={handleTestDiscord}
          disabled={
            discordTesting ||
            discordSaving ||
            !discordConfig.hasWebhookUrl ||
            webhookInput.trim().length > 0
          }
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
        >
          <Send
            className={`h-3.5 w-3.5 ${discordTesting ? "animate-pulse" : ""}`}
          />
          {discordTesting ? "Sending..." : "Send Test Message"}
        </button>
      </div>
    </div>
  );
}
