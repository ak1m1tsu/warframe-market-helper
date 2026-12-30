// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { APP_INFO } from "../lib/appInfo";
import { DEFAULT_UI_SETTINGS } from "../lib/uiSettings";
import { SettingsDrawer, type SettingsTab } from "./SettingsDrawer";

const getVersionMock = vi.fn();
vi.mock("@tauri-apps/api/app", () => ({
  getVersion: () => getVersionMock(),
}));

const openExternalUrlMock = vi.fn();
const copyToClipboardMock = vi.fn();
const getImageCacheStatsMock = vi.fn();
vi.mock("../lib/ipc", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/ipc")>();
  return {
    ...actual,
    getImageCacheStats: () => getImageCacheStatsMock(),
    openExternalUrl: (url: string) => openExternalUrlMock(url),
    copyToClipboard: (text: string) => copyToClipboardMock(text),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderDrawer(
  activeTab: SettingsTab,
  overrides: {
    onTabChange?: (tab: SettingsTab) => void;
    onNotify?: (text: string, tone?: "success" | "error" | "info") => void;
  } = {},
) {
  const onTabChange = overrides.onTabChange ?? vi.fn();
  const onNotify = overrides.onNotify ?? vi.fn();

  return render(
    <SettingsDrawer
      open={true}
      activeTab={activeTab}
      onTabChange={onTabChange}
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
      onNotify={onNotify}
    />,
  );
}

describe("SettingsDrawer About tab", () => {
  it("switches to About tab and renders runtime version, credits, and GitHub link", async () => {
    getVersionMock.mockResolvedValue("0.2.5");
    getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });
    const onTabChange = vi.fn();

    const { rerender } = renderDrawer("appearance", { onTabChange });

    fireEvent.click(screen.getByRole("tab", { name: "About" }));
    expect(onTabChange).toHaveBeenCalledWith("about");

    rerender(
      <SettingsDrawer
        open={true}
        activeTab="about"
        onTabChange={onTabChange}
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
        onNotify={vi.fn()}
      />,
    );

    expect(screen.getByRole("heading", { name: "About" })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("v0.2.5")).toBeTruthy());
    expect(screen.getByText("ak1m1tsu")).toBeTruthy();
    expect(screen.getByText(/warframe\.market/)).toBeTruthy();
    expect(screen.getByText(/riven\.market/)).toBeTruthy();
    expect(screen.getByText(/Digital Extremes/)).toBeTruthy();
    expect(screen.getByText(APP_INFO.repositoryUrl)).toBeTruthy();
  });

  it("falls back to static version when getVersion rejects", async () => {
    getVersionMock.mockRejectedValue(new Error("not in tauri"));
    getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });

    renderDrawer("about");

    await waitFor(() => expect(getVersionMock).toHaveBeenCalledTimes(1));
    expect(screen.getByText(`v${APP_INFO.fallbackVersion}`)).toBeTruthy();
  });

  it("opens GitHub repository URL via ipc.openExternalUrl", async () => {
    getVersionMock.mockResolvedValue("0.1.0");
    getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });
    openExternalUrlMock.mockResolvedValue(undefined);

    renderDrawer("about");

    fireEvent.click(screen.getByRole("button", { name: "Open on GitHub" }));
    await waitFor(() =>
      expect(openExternalUrlMock).toHaveBeenCalledWith(APP_INFO.repositoryUrl),
    );
  });

  it("notifies error when opening GitHub repository URL fails", async () => {
    getVersionMock.mockResolvedValue("0.1.0");
    getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });
    openExternalUrlMock.mockRejectedValue({
      code: "VALIDATION",
      message: "Blocked URL",
    });
    const onNotify = vi.fn();

    renderDrawer("about", { onNotify });

    fireEvent.click(screen.getByRole("button", { name: "Open on GitHub" }));
    await waitFor(() =>
      expect(onNotify).toHaveBeenCalledWith("Blocked URL", "error"),
    );
  });

  it("copies GitHub repository URL to clipboard", async () => {
    getVersionMock.mockResolvedValue("0.1.0");
    getImageCacheStatsMock.mockResolvedValue({ fileCount: 0, totalBytes: 0 });
    copyToClipboardMock.mockResolvedValue(undefined);

    renderDrawer("about");

    fireEvent.click(screen.getByRole("button", { name: "Copy repository URL" }));
    await waitFor(() =>
      expect(copyToClipboardMock).toHaveBeenCalledWith(APP_INFO.repositoryUrl),
    );
    await waitFor(() => expect(screen.getByText("Copied")).toBeTruthy());
  });
});
