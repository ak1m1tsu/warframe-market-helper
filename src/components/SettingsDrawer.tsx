import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bell,
  Bug,
  Download,
  Globe,
  Info,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { UiSettings } from "../lib/uiSettings";
import type {
  AppLogEntry,
  DiscordConfigView,
  ImageCacheStats,
  ProxySettings,
  SaveDiscordSettingsRequest,
  UpdateCheckResult,
  UpdateProgressEvent,
  UpdateSettings,
  UserStatus,
  WsConnectionState,
} from "../types/wfm";
import { AboutSection } from "./settings/AboutSection";
import { AppearanceSection } from "./settings/AppearanceSection";
import { DebugSection, getWsBadge } from "./settings/DebugSection";
import { DiscordSection } from "./settings/DiscordSection";
import { NetworkSection } from "./settings/NetworkSection";
import { UpdatesSection } from "./settings/UpdatesSection";

export type SettingsTab =
  | "appearance"
  | "network"
  | "discord"
  | "updates"
  | "debug"
  | "about";

const DEFAULT_UPDATE_SETTINGS: UpdateSettings = {
  autoCheckEnabled: true,
  includeDevBuilds: false,
};

export interface SettingsDrawerProps {
  open: boolean;
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  settings: UiSettings;
  savedSettings?: UiSettings;
  uiSettingsSaving?: boolean;
  proxySettings: ProxySettings;
  discordConfig: DiscordConfigView;
  wsState: WsConnectionState;
  authenticated: boolean;
  userStatus: UserStatus;
  userName: string | null;
  logs: AppLogEntry[];
  onChange: (next: UiSettings) => void;
  onSaveUiSettings?: (next: UiSettings) => Promise<void>;
  onSaveProxySettings: (next: ProxySettings) => Promise<ProxySettings>;
  onSaveDiscordSettings: (
    req: SaveDiscordSettingsRequest,
  ) => Promise<DiscordConfigView>;
  onTestDiscordWebhook: () => Promise<DiscordConfigView>;
  onClose: () => void;
  onClearOrdersCache: () => void;
  onClearImageCache: () => Promise<ImageCacheStats>;
  onCopyJson: (json: string) => Promise<void>;
  onReconnectWs: () => Promise<void>;
  onClearLogs: () => Promise<void>;
  onCopyLogs: (text: string) => Promise<void>;
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
  updateSettings?: UpdateSettings;
  lastUpdateCheck?: UpdateCheckResult | null;
  updateChecking?: boolean;
  updateInstalling?: boolean;
  updateProgress?: UpdateProgressEvent | null;
  updateError?: string | null;
  onSaveUpdateSettings?: (next: UpdateSettings) => Promise<UpdateSettings>;
  onCheckForUpdate?: () => Promise<UpdateCheckResult>;
  onInstallUpdate?: () => Promise<void>;
}

interface NavItemMeta {
  id: SettingsTab;
  label: string;
  title: string;
  description: string;
  keywords: string;
  group: "General" | "Integrations" | "System";
  icon: (className: string) => ReactNode;
}

const NAV_ITEMS: NavItemMeta[] = [
  {
    id: "appearance",
    label: "Appearance",
    title: "UI Settings",
    description: "Changes preview live — save to keep across restarts",
    keywords: "theme presets colors font scale density layout radius cache export import json",
    group: "General",
    icon: (cls) => <SlidersHorizontal className={cls} />,
  },
  {
    id: "network",
    label: "Network",
    title: "Network & Proxy",
    description: "Configure proxy for API requests, images, and WebSocket",
    keywords: "proxy http https system custom direct connection api websocket",
    group: "Integrations",
    icon: (cls) => <Globe className={cls} />,
  },
  {
    id: "discord",
    label: "Discord",
    title: "Discord Webhook",
    description: "Send trade logs and connection alerts to a Discord channel",
    keywords: "webhook notifications alerts trade closed riven sniper mention",
    group: "Integrations",
    icon: (cls) => <Bell className={cls} />,
  },
  {
    id: "updates",
    label: "Updates",
    title: "Updates",
    description: "Automatic update checks, release channels, and signed installer updates",
    keywords: "version release dev stable channel download install check",
    group: "System",
    icon: (cls) => <Download className={cls} />,
  },
  {
    id: "debug",
    label: "Debug",
    title: "Settings & Debug",
    description: "Live WebSocket diagnostics and application logs",
    keywords: "logs console websocket ws reconnect error diagnostics",
    group: "System",
    icon: (cls) => <Bug className={cls} />,
  },
  {
    id: "about",
    label: "About",
    title: "About",
    description: "Application version, credits, and repository",
    keywords: "version github credits author license repository",
    group: "System",
    icon: (cls) => <Info className={cls} />,
  },
];

const NAV_GROUPS: Array<"General" | "Integrations" | "System"> = [
  "General",
  "Integrations",
  "System",
];

function highlightMatch(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded-sm bg-gold/25 text-gold">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function SettingsDrawer({
  open,
  activeTab,
  onTabChange,
  settings,
  savedSettings,
  uiSettingsSaving,
  proxySettings,
  discordConfig,
  wsState,
  authenticated,
  userStatus,
  userName,
  logs,
  onChange,
  onSaveUiSettings,
  onSaveProxySettings,
  onSaveDiscordSettings,
  onTestDiscordWebhook,
  onClose,
  onClearOrdersCache,
  onClearImageCache,
  onCopyJson,
  onReconnectWs,
  onClearLogs,
  onCopyLogs,
  onNotify,
  updateSettings,
  lastUpdateCheck,
  updateChecking,
  updateInstalling,
  updateProgress,
  updateError,
  onSaveUpdateSettings,
  onCheckForUpdate,
  onInstallUpdate,
}: SettingsDrawerProps) {
  const [navSearch, setNavSearch] = useState("");

  useEffect(() => {
    if (!open) {
      setNavSearch("");
    }
  }, [open]);

  const filteredItems = useMemo(() => {
    const q = navSearch.trim().toLowerCase();
    if (!q) return NAV_ITEMS;
    return NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [navSearch]);

  if (!open) return null;

  const currentMeta =
    NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const wsBadge = getWsBadge(wsState);
  const hasUpdate =
    lastUpdateCheck?.status === "available" && Boolean(lastUpdateCheck.update);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="UI Settings"
    >
      {/* Blurred dark backdrop */}
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Centered sidebar modal */}
      <aside
        style={{ borderRadius: "calc(var(--ui-radius) + 3px)" }}
        className="relative z-10 flex h-[min(680px,86vh)] w-full max-w-[920px] overflow-hidden border border-border bg-surface text-foreground shadow-2xl"
      >
        {/* Left Sidebar */}
        <nav className="flex w-[220px] shrink-0 flex-col border-r border-border bg-canvas/60">
          <div className="space-y-3 border-b border-border/70 px-3.5 pt-4 pb-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wider text-muted uppercase">
                Settings
              </span>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Filter settings..."
                aria-label="Filter settings"
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full border border-border bg-surface/80 py-1.5 pr-2 pl-8 text-xs text-foreground placeholder-muted outline-none transition-colors focus:border-cyan"
              />
            </div>
          </div>

          <div
            className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3"
            role="tablist"
            aria-orientation="vertical"
            aria-label="Settings sections"
          >
            {filteredItems.length === 0 ? (
              <div className="px-2 py-4 text-center text-xs text-muted">
                No matching sections
              </div>
            ) : (
              NAV_GROUPS.map((group) => {
                const items = filteredItems.filter((i) => i.group === group);
                if (items.length === 0) return null;
                return (
                  <div key={group} className="space-y-1">
                    <div className="px-2 pb-0.5 text-[10px] font-semibold tracking-wider text-muted/80 uppercase">
                      {group}
                    </div>
                    {items.map((item) => {
                      const selected = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() => onTabChange(item.id)}
                          style={{ borderRadius: "var(--ui-radius)" }}
                          className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                            selected
                              ? "bg-elevated text-gold shadow-sm ring-1 ring-border/80"
                              : "text-muted hover:bg-elevated/50 hover:text-foreground"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {item.icon(
                              `h-3.5 w-3.5 shrink-0 ${
                                selected ? "text-gold" : "text-muted"
                              }`,
                            )}
                            <span className="truncate">
                              {highlightMatch(item.label, navSearch)}
                            </span>
                          </span>

                          {item.id === "discord" &&
                            discordConfig.enabled &&
                            discordConfig.hasWebhookUrl && (
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  discordConfig.delivery.lastError
                                    ? "bg-red-500"
                                    : "bg-ingame"
                                }`}
                                title={
                                  discordConfig.delivery.lastError
                                    ? "Last Discord delivery failed"
                                    : "Discord notifications enabled"
                                }
                              />
                            )}

                          {item.id === "updates" && hasUpdate && (
                            <span
                              data-testid="updates-tab-dot"
                              className="h-2 w-2 shrink-0 rounded-full bg-cyan"
                              title="Update available"
                            />
                          )}

                          {item.id === "debug" && wsState.state === "error" && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-red-500"
                              title="WebSocket error"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>

          {/* Sidebar Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-border/70 px-3 py-2.5 text-[11px]">
            <span
              style={{ borderRadius: "var(--ui-radius)" }}
              className="inline-flex items-center gap-1.5 border border-border/70 bg-surface/80 px-2 py-0.5 text-muted"
              title={`WebSocket: ${wsBadge.label}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${wsBadge.dot}`} />
              <span className="truncate">{wsBadge.label}</span>
            </span>
          </div>
        </nav>

        {/* Right Content Pane */}
        <div className="flex min-w-0 flex-1 flex-col bg-surface">
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                {currentMeta.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {currentMeta.description}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="shrink-0 p-1.5 text-muted transition-colors hover:bg-elevated hover:text-foreground"
              aria-label="Close settings"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {activeTab === "about" ? (
            <AboutSection onNotify={onNotify} />
          ) : activeTab === "updates" ? (
            <UpdatesSection
              settings={updateSettings ?? DEFAULT_UPDATE_SETTINGS}
              lastUpdateCheck={lastUpdateCheck ?? null}
              updateChecking={updateChecking ?? false}
              updateInstalling={updateInstalling ?? false}
              updateProgress={updateProgress ?? null}
              updateError={updateError ?? null}
              onSaveSettings={onSaveUpdateSettings ?? (async (next) => next)}
              onCheckForUpdate={
                onCheckForUpdate ??
                (async () => ({
                  status: "up_to_date",
                  currentVersion: "0.1.0",
                  currentDisplayTag: "v0.1.0",
                  currentChannel: "stable",
                  checkedAtMs: Date.now(),
                }))
              }
              onInstallUpdate={onInstallUpdate ?? (async () => {})}
            />
          ) : activeTab === "network" ? (
            <NetworkSection
              open={open}
              proxySettings={proxySettings}
              onSaveProxySettings={onSaveProxySettings}
              onNotify={onNotify}
            />
          ) : activeTab === "discord" ? (
            <DiscordSection
              open={open}
              discordConfig={discordConfig}
              onSaveDiscordSettings={onSaveDiscordSettings}
              onTestDiscordWebhook={onTestDiscordWebhook}
              onNotify={onNotify}
            />
          ) : activeTab === "debug" ? (
            <DebugSection
              open={open}
              active={activeTab === "debug"}
              wsState={wsState}
              authenticated={authenticated}
              userStatus={userStatus}
              userName={userName}
              logs={logs}
              onReconnectWs={onReconnectWs}
              onClearLogs={onClearLogs}
              onCopyLogs={onCopyLogs}
            />
          ) : (
            <AppearanceSection
              open={open}
              settings={settings}
              savedSettings={savedSettings}
              saving={uiSettingsSaving}
              onChange={onChange}
              onSave={onSaveUiSettings}
              onClearOrdersCache={onClearOrdersCache}
              onClearImageCache={onClearImageCache}
              onCopyJson={onCopyJson}
              onNotify={onNotify}
            />
          )}
        </div>
      </aside>
    </div>
  );
}
