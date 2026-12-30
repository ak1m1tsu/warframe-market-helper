// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { formatVersionDisplay } from "../lib/appInfo";
import { DEFAULT_UI_SETTINGS } from "../lib/uiSettings";
import type {
  UpdateCheckResult,
  UpdateProgressEvent,
  UpdateSettings,
} from "../types/wfm";
import { SettingsDrawer, type SettingsTab } from "./SettingsDrawer";

const getVersionMock = vi.fn();
vi.mock("@tauri-apps/api/app", () => ({
  getVersion: () => getVersionMock(),
}));

const getImageCacheStatsMock = vi.fn();
vi.mock("../lib/ipc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/ipc")>();
  return {
    ...actual,
    getImageCacheStats: () => getImageCacheStatsMock(),
  };
});

beforeEach(() => {
  getVersionMock.mockResolvedValue("0.1.0");
  getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

interface DrawerOverrides {
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
  onNotify?: (text: string, tone?: "success" | "error" | "info") => void;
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

function buildDrawer(overrides: DrawerOverrides = {}) {
  return (
    <SettingsDrawer
      open={true}
      activeTab={overrides.activeTab ?? "updates"}
      onTabChange={overrides.onTabChange ?? vi.fn()}
      settings={DEFAULT_UI_SETTINGS}
      proxySettings={{ mode: "system", url: "" }}
      discordConfig={{
        enabled: false,
        notifyTradeClosed: true,
        notifyAuthExpired: true,
        notifyWsDisconnect: true,
        notifyRivenSniper: true,
        hasWebhookUrl: false,
        delivery: {},
      }}
      wsState={{ state: "disconnected" }}
      authenticated={false}
      userStatus="invisible"
      userName={null}
      logs={[]}
      onChange={vi.fn()}
      onSaveProxySettings={vi.fn()}
      onSaveDiscordSettings={vi.fn()}
      onTestDiscordWebhook={vi.fn()}
      onClose={vi.fn()}
      onClearOrdersCache={vi.fn()}
      onClearImageCache={vi.fn()}
      onCopyJson={vi.fn()}
      onReconnectWs={vi.fn()}
      onClearLogs={vi.fn()}
      onCopyLogs={vi.fn()}
      onNotify={overrides.onNotify ?? vi.fn()}
      updateSettings={overrides.updateSettings}
      lastUpdateCheck={overrides.lastUpdateCheck}
      updateChecking={overrides.updateChecking}
      updateInstalling={overrides.updateInstalling}
      updateProgress={overrides.updateProgress}
      updateError={overrides.updateError}
      onSaveUpdateSettings={overrides.onSaveUpdateSettings}
      onCheckForUpdate={overrides.onCheckForUpdate}
      onInstallUpdate={overrides.onInstallUpdate}
    />
  );
}

describe("SettingsDrawer Updates tab", () => {
  it("formats stable and dev SemVer runtime versions", () => {
    expect(formatVersionDisplay("0.1.0")).toEqual({
      displayTag: "v0.1.0",
      channel: "stable",
    });
    expect(formatVersionDisplay("0.1.0-dev.42.ga1b2c3d")).toEqual({
      displayTag: "v0.1.0-a1b2c3d",
      channel: "dev",
    });
    expect(formatVersionDisplay("0.1.0-dev.7.g0123456")).toEqual({
      displayTag: "v0.1.0-0123456",
      channel: "dev",
    });
  });

  it("renders current version badge and persists both update toggles", async () => {
    getVersionMock.mockResolvedValue("0.1.0-dev.42.ga1b2c3d");
    getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });
    const onSaveUpdateSettings = vi.fn(async (next: UpdateSettings) => next);

    const { rerender } = render(
      buildDrawer({
        activeTab: "updates",
        updateSettings: { autoCheckEnabled: true, includeDevBuilds: false },
        onSaveUpdateSettings,
      }),
    );

    await waitFor(() => {
      expect(screen.getByText("v0.1.0-a1b2c3d")).toBeTruthy();
      expect(screen.getByText("Dev")).toBeTruthy();
    });

    fireEvent.click(
      screen.getByRole("checkbox", { name: /Automatic Update Checks/i }),
    );
    expect(onSaveUpdateSettings).toHaveBeenCalledWith({
      autoCheckEnabled: false,
      includeDevBuilds: false,
    });

    rerender(
      buildDrawer({
        activeTab: "updates",
        updateSettings: { autoCheckEnabled: false, includeDevBuilds: false },
        onSaveUpdateSettings,
      }),
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: /Include Dev Builds/i }),
    );
    expect(onSaveUpdateSettings).toHaveBeenCalledWith({
      autoCheckEnabled: false,
      includeDevBuilds: true,
    });
  });

  it("runs manual update check and shows up-to-date state", () => {
    const upToDateResult: UpdateCheckResult = {
      status: "up_to_date",
      currentVersion: "0.1.0",
      currentDisplayTag: "v0.1.0",
      currentChannel: "stable",
      checkedAtMs: 1700000000000,
    };
    const onCheckForUpdate = vi.fn().mockResolvedValue(upToDateResult);

    const { rerender } = render(
      buildDrawer({
        activeTab: "updates",
        onCheckForUpdate,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: /Check for Updates/i }));
    expect(onCheckForUpdate).toHaveBeenCalledTimes(1);

    rerender(
      buildDrawer({
        activeTab: "updates",
        updateChecking: true,
        onCheckForUpdate,
      }),
    );
    expect(
      (
        screen.getByRole("button", {
          name: /Check for Updates/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    rerender(
      buildDrawer({
        activeTab: "updates",
        updateChecking: false,
        lastUpdateCheck: upToDateResult,
        onCheckForUpdate,
      }),
    );
    expect(screen.getByText(/Up to date/i)).toBeTruthy();
    expect(screen.getByText(/Last checked/i)).toBeTruthy();
  });

  it("renders available update card, triggers install, and displays progress bar", () => {
    const availableCheck: UpdateCheckResult = {
      status: "available",
      currentVersion: "0.1.0",
      currentDisplayTag: "v0.1.0",
      currentChannel: "stable",
      checkedAtMs: 1700000000000,
      update: {
        version: "0.2.0-dev.12.gb2c3d4e",
        displayTag: "v0.2.0-b2c3d4e",
        channel: "dev",
        pubDate: "2026-12-30T18:00:00Z",
        notes: "Riven sniper fixes",
      },
    };
    const onInstallUpdate = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      buildDrawer({
        activeTab: "updates",
        lastUpdateCheck: availableCheck,
        onInstallUpdate,
      }),
    );

    expect(screen.getByText("v0.2.0-b2c3d4e")).toBeTruthy();
    expect(screen.getByText("Riven sniper fixes")).toBeTruthy();
    expect(screen.getByTestId("updates-tab-dot")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Download & Install/i }));
    expect(onInstallUpdate).toHaveBeenCalledTimes(1);

    rerender(
      buildDrawer({
        activeTab: "updates",
        lastUpdateCheck: availableCheck,
        updateInstalling: true,
        updateProgress: {
          stage: "downloading",
          percent: 65,
          downloadedBytes: 6_500_000,
          totalBytes: 10_000_000,
        },
        onInstallUpdate,
      }),
    );

    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "65",
    );
    expect(screen.getByText(/65%/)).toBeTruthy();
  });

  it("displays error banner when update check or install fails", () => {
    render(
      buildDrawer({
        activeTab: "updates",
        updateError: "Network error: connection refused",
      }),
    );

    expect(
      screen.getByText("Network error: connection refused"),
    ).toBeTruthy();
    expect(
      (
        screen.getByRole("button", {
          name: /Check for Updates/i,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });
});
