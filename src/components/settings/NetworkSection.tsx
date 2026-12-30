import { useEffect, useState } from "react";
import { Globe, Image, Radio, RefreshCw, ShieldCheck } from "lucide-react";
import type { ProxyMode, ProxySettings } from "../../types/wfm";
import * as ipc from "../../lib/ipc";

export interface NetworkSectionProps {
  open: boolean;
  proxySettings: ProxySettings;
  onSaveProxySettings: (next: ProxySettings) => Promise<ProxySettings>;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

export function NetworkSection({
  open,
  proxySettings,
  onSaveProxySettings,
  onNotify,
}: NetworkSectionProps) {
  const [proxyDraft, setProxyDraft] = useState<ProxySettings>(proxySettings);
  const [proxySaving, setProxySaving] = useState(false);
  const [proxyError, setProxyError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setProxyDraft(proxySettings);
      setProxyError(null);
    }
  }, [open, proxySettings]);

  async function handleSaveProxy() {
    setProxyError(null);
    setProxySaving(true);
    try {
      const saved = await onSaveProxySettings(proxyDraft);
      setProxyDraft(saved);
      onNotify("Proxy settings applied.", "success");
    } catch (err) {
      const msg = ipc.formatIpcError(err);
      setProxyError(msg);
      onNotify(msg, "error");
    } finally {
      setProxySaving(false);
    }
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-4 border border-border bg-canvas/50 p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
            API &amp; WebSocket Proxy
          </h3>
          <span
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-border bg-elevated/60 px-2 py-0.5 text-[11px] font-medium capitalize text-foreground"
          >
            {proxyDraft.mode}
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs text-muted">Proxy Mode</span>
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="grid grid-cols-3 gap-1 border border-border bg-canvas p-1"
          >
            {(
              [
                { id: "system", label: "System" },
                { id: "custom", label: "Custom" },
                { id: "direct", label: "Direct" },
              ] as Array<{ id: ProxyMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setProxyDraft((prev) => ({ ...prev, mode: opt.id }));
                  setProxyError(null);
                }}
                className={`rounded px-2 py-1.5 text-xs font-medium transition-colors ${
                  proxyDraft.mode === opt.id
                    ? "bg-elevated text-gold"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="block text-xs text-muted">
            Custom HTTP / HTTPS Proxy URL
          </span>
          <input
            type="text"
            value={proxyDraft.url}
            onChange={(e) => {
              setProxyDraft((prev) => ({ ...prev, url: e.target.value }));
              setProxyError(null);
            }}
            disabled={proxyDraft.mode !== "custom"}
            placeholder="http://127.0.0.1:7890 or http://user:pass@host:port"
            style={{ borderRadius: "var(--ui-radius)" }}
            className="w-full border border-border bg-canvas px-3 py-2 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan disabled:opacity-50"
          />
        </label>

        <p className="text-xs leading-relaxed text-muted">
          Applies to API requests, item images, and the live WebSocket
          connection. Supports <code className="text-foreground">http://</code>,{" "}
          <code className="text-foreground">https://</code>, or bare{" "}
          <code className="text-foreground">host:port</code>. Stored
          separately from UI settings and never included in exported JSON
          or app logs.
        </p>

        {proxyError && (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
          >
            {proxyError}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleSaveProxy}
            disabled={proxySaving}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 bg-gold px-3.5 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${proxySaving ? "animate-spin" : ""}`} />
            {proxySaving ? "Applying..." : "Save & Apply"}
          </button>
        </div>
      </section>

      {/* Routing Scope Summary */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-start gap-2.5 border border-border bg-canvas/40 p-3"
        >
          <Globe className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground">REST API</div>
            <div className="text-[11px] text-muted">api.warframe.market</div>
          </div>
        </div>
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-start gap-2.5 border border-border bg-canvas/40 p-3"
        >
          <Image className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground">Item Assets</div>
            <div className="text-[11px] text-muted">Thumbnails &amp; icons</div>
          </div>
        </div>
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-start gap-2.5 border border-border bg-canvas/40 p-3"
        >
          <Radio className="mt-0.5 h-4 w-4 shrink-0 text-ingame" />
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground">WebSocket</div>
            <div className="text-[11px] text-muted">Live order &amp; status feed</div>
          </div>
        </div>
      </section>

      <div
        style={{ borderRadius: "var(--ui-radius)" }}
        className="flex items-center gap-2 border border-border/70 bg-elevated/30 px-3 py-2 text-[11px] text-muted"
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-ingame" />
        <span>
          Proxy credentials are isolated in <code className="text-foreground">proxy_settings.json</code> and excluded from exports.
        </span>
      </div>
    </div>
  );
}
