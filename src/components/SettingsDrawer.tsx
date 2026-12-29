import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bug,
  Check,
  Copy,
  Download,
  Globe,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  AppLogEntry,
  AppLogLevel,
  ImageCacheStats,
  ProxyMode,
  ProxySettings,
  UserStatus,
  WsConnectionState,
} from "../types/wfm";
import * as ipc from "../lib/ipc";
import {
  DEFAULT_UI_SETTINGS,
  UI_THEME_PRESETS,
  parseUiSettings,
  serializeUiSettings,
  type UiColors,
  type UiDensity,
  type UiFontPreset,
  type UiSettings,
} from "../lib/uiSettings";

export type SettingsTab = "appearance" | "network" | "debug";

interface SettingsDrawerProps {
  open: boolean;
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  settings: UiSettings;
  proxySettings: ProxySettings;
  wsState: WsConnectionState;
  authenticated: boolean;
  userStatus: UserStatus;
  userName: string | null;
  logs: AppLogEntry[];
  onChange: (next: UiSettings) => void;
  onSaveProxySettings: (next: ProxySettings) => Promise<ProxySettings>;
  onClose: () => void;
  onClearOrdersCache: () => void;
  onClearImageCache: () => Promise<ImageCacheStats>;
  onCopyJson: (json: string) => Promise<void>;
  onReconnectWs: () => Promise<void>;
  onClearLogs: () => Promise<void>;
  onCopyLogs: (text: string) => Promise<void>;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

const COLOR_FIELDS: Array<{ key: keyof UiColors; label: string }> = [
  { key: "canvas", label: "Canvas" },
  { key: "surface", label: "Surface" },
  { key: "elevated", label: "Elevated" },
  { key: "border", label: "Border" },
  { key: "text", label: "Primary Text" },
  { key: "textMuted", label: "Muted Text" },
  { key: "gold", label: "Gold Accent" },
  { key: "cyan", label: "Cyan Accent" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatLogTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

function getLogLevelClass(level: AppLogLevel): string {
  switch (level) {
    case "error":
      return "text-red-400";
    case "warn":
      return "text-amber-300";
    case "info":
      return "text-cyan";
    default:
      return "text-muted";
  }
}

function getWsBadge(wsState: WsConnectionState): { dot: string; label: string } {
  switch (wsState.state) {
    case "connected":
      return { dot: "bg-ingame", label: "Connected" };
    case "connecting":
      return { dot: "bg-online animate-pulse", label: "Connecting" };
    case "authenticating":
      return { dot: "bg-online animate-pulse", label: "Authenticating" };
    case "error":
      return { dot: "bg-red-500", label: "Error" };
    default:
      return { dot: "bg-invisible", label: "Disconnected" };
  }
}

export function SettingsDrawer({
  open,
  activeTab,
  onTabChange,
  settings,
  proxySettings,
  wsState,
  authenticated,
  userStatus,
  userName,
  logs,
  onChange,
  onSaveProxySettings,
  onClose,
  onClearOrdersCache,
  onClearImageCache,
  onCopyJson,
  onReconnectWs,
  onClearLogs,
  onCopyLogs,
  onNotify,
}: SettingsDrawerProps) {
  const [imageStats, setImageStats] = useState<ImageCacheStats | null>(null);
  const [clearingImages, setClearingImages] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [copied, setCopied] = useState(false);

  // Network tab state
  const [proxyDraft, setProxyDraft] = useState<ProxySettings>(proxySettings);
  const [proxySaving, setProxySaving] = useState(false);
  const [proxyError, setProxyError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setProxyDraft(proxySettings);
      setProxyError(null);
    }
  }, [open, proxySettings]);

  // Debug tab state
  const [logLevelFilter, setLogLevelFilter] = useState<"all" | AppLogLevel>("all");
  const [logSourceFilter, setLogSourceFilter] = useState<string>("all");
  const [logSearch, setLogSearch] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  const logSources = useMemo(() => {
    const set = new Set<string>();
    for (const entry of logs) {
      set.add(entry.source);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (logLevelFilter !== "all" && entry.level !== logLevelFilter) return false;
      if (logSourceFilter !== "all" && entry.source !== logSourceFilter) return false;
      if (q) {
        return (
          entry.message.toLowerCase().includes(q) ||
          entry.source.toLowerCase().includes(q) ||
          entry.level.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, logLevelFilter, logSourceFilter, logSearch]);

  useEffect(() => {
    if (!open || activeTab !== "debug" || !autoScroll) return;
    const el = logContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [open, activeTab, autoScroll, filteredLogs.length]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    ipc
      .getImageCacheStats()
      .then((stats) => {
        if (active) setImageStats(stats);
      })
      .catch(() => {
        if (active) setImageStats(null);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const wsBadge = getWsBadge(wsState);

  async function handleReconnect() {
    setReconnecting(true);
    try {
      await onReconnectWs();
    } finally {
      setReconnecting(false);
    }
  }

  async function handleCopyLogs() {
    const text = filteredLogs
      .map(
        (entry) =>
          `[${formatLogTime(entry.timestampMs)}] [${entry.level.toUpperCase()}] [${entry.source}] ${entry.message}`,
      )
      .join("\n");
    await onCopyLogs(text);
    setCopiedLogs(true);
    window.setTimeout(() => setCopiedLogs(false), 1500);
  }

  function update(patch: Partial<UiSettings>) {
    onChange({ ...settings, ...patch });
  }

  function updateColor(key: keyof UiColors, value: string) {
    onChange({
      ...settings,
      colors: { ...settings.colors, [key]: value },
    });
  }

  async function handleCopyJson() {
    const json = serializeUiSettings(settings);
    await onCopyJson(json);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function handleDownloadJson() {
    const json = serializeUiSettings(settings);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "wfm-helper-ui-settings.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify("Downloaded wfm-helper-ui-settings.json", "success");
  }

  function handleApplyImport() {
    try {
      const parsed = parseUiSettings(importText);
      onChange(parsed);
      setImportOpen(false);
      setImportText("");
      onNotify("Imported UI settings.", "success");
    } catch {
      onNotify("Invalid JSON settings format.", "error");
    }
  }

  async function handleClearImages() {
    setClearingImages(true);
    try {
      const stats = await onClearImageCache();
      setImageStats(stats);
      onNotify("Image cache cleared.", "success");
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    } finally {
      setClearingImages(false);
    }
  }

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

  function handleReset() {
    onChange({
      ...DEFAULT_UI_SETTINGS,
      colors: { ...DEFAULT_UI_SETTINGS.colors },
    });
    onNotify("UI settings reset to defaults.", "info");
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="UI Settings">
      <div
        className="flex-1 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`flex h-full w-full flex-col border-l border-border bg-surface text-foreground shadow-2xl transition-[max-width] duration-150 ${
          activeTab === "debug" ? "max-w-xl" : "max-w-md"
        }`}
      >
        <div className="border-b border-border px-4 pt-3">
          <div className="flex items-center justify-between pb-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {activeTab === "debug"
                  ? "Settings & Debug"
                  : activeTab === "network"
                    ? "Network & Proxy"
                    : "UI Settings"}
              </h2>
              <p className="text-xs text-muted">
                {activeTab === "debug"
                  ? "Live WebSocket diagnostics and application logs"
                  : activeTab === "network"
                    ? "Configure proxy for API requests, images, and WebSocket"
                    : "Changes preview live and save automatically"}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-elevated hover:text-foreground"
              aria-label="Close settings"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex gap-1 pb-2" role="tablist" aria-label="Settings sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "appearance"}
              onClick={() => onTabChange("appearance")}
              style={{ borderRadius: "var(--ui-radius)" }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "appearance"
                  ? "bg-elevated text-gold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Appearance
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "network"}
              onClick={() => onTabChange("network")}
              style={{ borderRadius: "var(--ui-radius)" }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "network"
                  ? "bg-elevated text-gold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Network
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "debug"}
              onClick={() => onTabChange("debug")}
              style={{ borderRadius: "var(--ui-radius)" }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === "debug"
                  ? "bg-elevated text-gold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Bug className="h-3.5 w-3.5" />
              Debug
              {wsState.state === "error" && (
                <span className="h-2 w-2 rounded-full bg-red-500" title="WebSocket error" />
              )}
            </button>
          </div>
        </div>

        {activeTab === "network" ? (
          <div className="flex-1 space-y-5 overflow-y-auto p-4 text-sm">
            <section className="space-y-3">
              <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
                API &amp; WebSocket Proxy
              </h3>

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

              <label className="block space-y-1">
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
                  className="w-full border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan disabled:opacity-50"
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

              <div className="flex items-center gap-2">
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
          </div>
        ) : activeTab === "debug" ? (
          <div className="flex flex-1 flex-col gap-4 overflow-hidden p-4 text-sm">
            {/* Connection Diagnostics */}
            <section
              style={{ borderRadius: "var(--ui-radius)" }}
              className="space-y-3 border border-border bg-canvas p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${wsBadge.dot}`} />
                  <span className="text-sm font-semibold text-foreground">
                    WebSocket: {wsBadge.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleReconnect}
                  disabled={reconnecting || !authenticated}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="flex items-center gap-1.5 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${reconnecting ? "animate-spin" : ""}`}
                  />
                  Reconnect WS
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs text-muted">
                <div>
                  Session:{" "}
                  <span className="font-medium text-foreground">
                    {authenticated ? userName ?? "Signed in" : "Not signed in"}
                  </span>
                </div>
                <div>
                  Status:{" "}
                  <span className="font-mono font-medium text-foreground">
                    {authenticated ? userStatus : "invisible"}
                  </span>
                </div>
              </div>

              {wsState.state === "error" && (
                <div
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="border border-red-500/40 bg-red-500/10 px-2.5 py-2 font-mono text-xs text-red-300 break-words"
                >
                  {wsState.message}
                </div>
              )}
            </section>

            {/* App Logs */}
            <section className="flex min-h-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
                  App Logs ({filteredLogs.length}/{logs.length})
                </h3>
                <div className="flex items-center gap-2">
                  <label className="flex cursor-pointer items-center gap-1 text-xs text-muted">
                    <input
                      type="checkbox"
                      checked={autoScroll}
                      onChange={(e) => setAutoScroll(e.target.checked)}
                      className="accent-cyan"
                    />
                    Auto-scroll
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyLogs}
                    disabled={filteredLogs.length === 0}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="flex items-center gap-1 border border-border bg-elevated px-2 py-1 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
                  >
                    {copiedLogs ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedLogs ? "Copied" : "Copy"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onClearLogs()}
                    disabled={logs.length === 0}
                    style={{ borderRadius: "var(--ui-radius)" }}
                    className="flex items-center gap-1 border border-border bg-elevated px-2 py-1 text-xs font-medium text-foreground transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={logLevelFilter}
                  onChange={(e) =>
                    setLogLevelFilter(e.target.value as "all" | AppLogLevel)
                  }
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="border border-border bg-canvas px-2 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  aria-label="Filter logs by level"
                >
                  <option value="all">All levels</option>
                  <option value="debug">Debug</option>
                  <option value="info">Info</option>
                  <option value="warn">Warn</option>
                  <option value="error">Error</option>
                </select>
                <select
                  value={logSourceFilter}
                  onChange={(e) => setLogSourceFilter(e.target.value)}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="border border-border bg-canvas px-2 py-1 text-xs text-foreground outline-none focus:border-cyan"
                  aria-label="Filter logs by source"
                >
                  <option value="all">All sources</option>
                  {logSources.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter text..."
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="min-w-[140px] flex-1 border border-border bg-canvas px-2 py-1 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
                />
              </div>

              <div
                ref={logContainerRef}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="min-h-[260px] flex-1 overflow-y-auto border border-border bg-canvas p-2 font-mono text-xs leading-relaxed"
              >
                {filteredLogs.length === 0 ? (
                  <div className="py-6 text-center text-muted">
                    No matching logs yet.
                  </div>
                ) : (
                  filteredLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="border-b border-border/30 py-0.5 break-words last:border-b-0"
                    >
                      <span className="text-muted">
                        [{formatLogTime(entry.timestampMs)}]
                      </span>{" "}
                      <span className={`font-semibold ${getLogLevelClass(entry.level)}`}>
                        [{entry.level.toUpperCase()}]
                      </span>{" "}
                      <span className="text-gold">[{entry.source}]</span>{" "}
                      <span className="text-foreground">{entry.message}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        ) : (
        <div className="flex-1 space-y-5 overflow-y-auto p-4 text-sm">
          {/* Theme Presets */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Theme Presets
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {UI_THEME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => update({ colors: { ...preset.colors } })}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="flex items-center justify-between border border-border bg-canvas px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:border-gold/60"
                >
                  <span>{preset.label}</span>
                  <span className="flex items-center gap-1">
                    <span
                      className="h-3 w-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.colors.gold }}
                    />
                    <span
                      className="h-3 w-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.colors.cyan }}
                    />
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Scale & Typography */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Scale &amp; Typography
            </h3>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">UI Scale</span>
                <span className="font-mono font-semibold text-gold">
                  {Math.round(settings.scale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.5}
                step={0.01}
                value={settings.scale}
                onChange={(e) => update({ scale: Number(e.target.value) })}
                className="w-full accent-gold"
              />
            </label>

            <div className="space-y-1">
              <span className="block text-xs text-muted">Density</span>
              <div className="grid grid-cols-3 gap-1 rounded-md border border-border bg-canvas p-1">
                {(["compact", "comfortable", "spacious"] as UiDensity[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => update({ density: d })}
                    className={`rounded px-2 py-1.5 text-xs font-medium capitalize transition-colors ${
                      settings.density === d
                        ? "bg-elevated text-gold"
                        : "text-muted hover:text-foreground"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1">
              <span className="block text-xs text-muted">Font Family</span>
              <select
                value={settings.fontPreset}
                onChange={(e) => update({ fontPreset: e.target.value as UiFontPreset })}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-canvas px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-cyan"
              >
                <option value="system">Default (Inter / System)</option>
                <option value="segoe">Segoe UI</option>
                <option value="inter">Inter</option>
                <option value="mono">Monospace</option>
                <option value="custom">Custom Font Name</option>
              </select>
            </label>

            {settings.fontPreset === "custom" && (
              <input
                type="text"
                value={settings.customFont}
                onChange={(e) => update({ customFont: e.target.value })}
                placeholder='e.g. "JetBrains Mono", Arial'
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-canvas px-2.5 py-1.5 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
              />
            )}
          </section>

          {/* Layout */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Layout
            </h3>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Max Content Width</span>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-foreground">
                  <input
                    type="checkbox"
                    checked={settings.maxContentWidth === 0}
                    onChange={(e) =>
                      update({ maxContentWidth: e.target.checked ? 0 : 1200 })
                    }
                    className="accent-gold"
                  />
                  Full width
                </label>
              </div>
              {settings.maxContentWidth !== 0 && (
                <>
                  <input
                    type="range"
                    min={960}
                    max={1800}
                    step={20}
                    value={settings.maxContentWidth}
                    onChange={(e) =>
                      update({ maxContentWidth: Number(e.target.value) })
                    }
                    className="w-full accent-gold"
                  />
                  <div className="text-right font-mono text-xs text-muted">
                    {settings.maxContentWidth}px
                  </div>
                </>
              )}
            </div>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Item Thumbnail Size</span>
                <span className="font-mono text-foreground">{settings.thumbSize}px</span>
              </div>
              <input
                type="range"
                min={32}
                max={64}
                step={2}
                value={settings.thumbSize}
                onChange={(e) => update({ thumbSize: Number(e.target.value) })}
                className="w-full accent-gold"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Border Radius</span>
                <span className="font-mono text-foreground">{settings.borderRadius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={settings.borderRadius}
                onChange={(e) => update({ borderRadius: Number(e.target.value) })}
                className="w-full accent-gold"
              />
            </label>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Preferred Default Window</span>
                <button
                  type="button"
                  onClick={() =>
                    update({
                      windowWidth: Math.max(820, Math.round(window.innerWidth)),
                      windowHeight: Math.max(620, Math.round(window.innerHeight)),
                    })
                  }
                  className="text-cyan hover:underline"
                >
                  Capture current
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  W
                  <input
                    type="number"
                    min={820}
                    max={3840}
                    value={settings.windowWidth}
                    onChange={(e) =>
                      update({ windowWidth: Number(e.target.value) || 1160 })
                    }
                    className="w-full rounded border border-border bg-canvas px-2 py-1 font-mono text-xs text-foreground outline-none focus:border-cyan"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs text-muted">
                  H
                  <input
                    type="number"
                    min={620}
                    max={2160}
                    value={settings.windowHeight}
                    onChange={(e) =>
                      update({ windowHeight: Number(e.target.value) || 820 })
                    }
                    className="w-full rounded border border-border bg-canvas px-2 py-1 font-mono text-xs text-foreground outline-none focus:border-cyan"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Colors */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Colors
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {COLOR_FIELDS.map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-md border border-border bg-canvas px-2 py-1.5 text-xs"
                >
                  <input
                    type="color"
                    value={settings.colors[key]}
                    onChange={(e) => updateColor(key, e.target.value)}
                    className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs text-muted">{label}</div>
                    <input
                      type="text"
                      value={settings.colors[key]}
                      onChange={(e) => updateColor(key, e.target.value)}
                      className="w-full bg-transparent font-mono text-xs text-foreground outline-none"
                    />
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* Cache */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Cache
            </h3>
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Orders Cache TTL</span>
                <span className="font-mono text-foreground">
                  {settings.ordersCacheTtlSec}s
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={300}
                step={15}
                value={settings.ordersCacheTtlSec}
                onChange={(e) =>
                  update({ ordersCacheTtlSec: Number(e.target.value) })
                }
                className="w-full accent-cyan"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearOrdersCache();
                  onNotify("Orders cache cleared.", "info");
                }}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Orders Cache
              </button>
              <button
                type="button"
                onClick={handleClearImages}
                disabled={clearingImages}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Image Cache
                {imageStats && (
                  <span className="font-mono text-muted">
                    ({imageStats.fileCount} • {formatBytes(imageStats.totalBytes)})
                  </span>
                )}
              </button>
            </div>
          </section>

          {/* Export / Import */}
          <section className="space-y-2.5 border-t border-border pt-4">
            <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
              Export &amp; Import
            </h3>
            <p className="text-xs text-muted">
              Copy your settings JSON to share or paste back so it can be applied
              as the final default theme.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyJson}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 bg-gold px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied JSON" : "Copy Settings JSON"}
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
              >
                <Download className="h-3.5 w-3.5" />
                Download JSON
              </button>
              <button
                type="button"
                onClick={() => setImportOpen((v) => !v)}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
              <button
                type="button"
                onClick={handleReset}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex items-center gap-1.5 border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-red-500/50 hover:text-red-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
            </div>

            {importOpen && (
              <div className="space-y-2 pt-1">
                <textarea
                  rows={5}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder="Paste exported UI settings JSON here..."
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="w-full border border-border bg-canvas p-2.5 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
                />
                <button
                  type="button"
                  onClick={handleApplyImport}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="bg-cyan px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
                >
                  Apply JSON
                </button>
              </div>
            )}
          </section>
        </div>
        )}
      </aside>
    </div>
  );
}
