// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DEFAULT_UI_SETTINGS, type UiSettings } from "../lib/uiSettings";
import { SettingsDrawer } from "./SettingsDrawer";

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

function renderAppearance(overrides: {
  open?: boolean;
  settings?: UiSettings;
  savedSettings?: UiSettings;
  uiSettingsSaving?: boolean;
  onChange?: (next: UiSettings) => void;
  onSaveUiSettings?: (next: UiSettings) => Promise<void>;
  onNotify?: (text: string, tone?: "success" | "error" | "info") => void;
} = {}) {
  return render(
    <SettingsDrawer
      open={overrides.open ?? true}
      activeTab="appearance"
      onTabChange={vi.fn()}
      settings={overrides.settings ?? DEFAULT_UI_SETTINGS}
      savedSettings={overrides.savedSettings ?? DEFAULT_UI_SETTINGS}
      uiSettingsSaving={overrides.uiSettingsSaving ?? false}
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
      onChange={overrides.onChange ?? vi.fn()}
      onSaveUiSettings={overrides.onSaveUiSettings ?? vi.fn(async () => {})}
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
    />,
  );
}

describe("SettingsDrawer Appearance tab & sidebar", () => {
  it("resets defaults with scale 1.0 (100%)", () => {
    const onChange = vi.fn();
    const modified: UiSettings = { ...DEFAULT_UI_SETTINGS, scale: 1.3 };

    renderAppearance({ settings: modified, savedSettings: modified, onChange });

    const [firstReset] = screen.getAllByRole("button", { name: /Reset Defaults/i });
    fireEvent.click(firstReset);

    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ scale: 1.0 }),
    );
  });

  it("shows Saved when clean, enables Save Appearance when dirty, and calls onSaveUiSettings", async () => {
    const onSaveUiSettings = vi.fn(async () => {});
    const modified: UiSettings = { ...DEFAULT_UI_SETTINGS, scale: 1.15 };

    const { rerender } = renderAppearance({
      settings: DEFAULT_UI_SETTINGS,
      savedSettings: DEFAULT_UI_SETTINGS,
      onSaveUiSettings,
    });

    expect(screen.getByText("Saved")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: /Save Appearance/i }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    rerender(
      <SettingsDrawer
        open={true}
        activeTab="appearance"
        onTabChange={vi.fn()}
        settings={modified}
        savedSettings={DEFAULT_UI_SETTINGS}
        uiSettingsSaving={false}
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
        onSaveUiSettings={onSaveUiSettings}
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

    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    const saveBtn = screen.getByRole("button", {
      name: /Save Appearance/i,
    }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(false);

    fireEvent.click(saveBtn);
    await waitFor(() => expect(onSaveUiSettings).toHaveBeenCalledWith(modified));
  });

  it("keeps dirty state when onSaveUiSettings rejects", async () => {
    const onSaveUiSettings = vi.fn(async () => {
      throw new Error("disk full");
    });
    const modified: UiSettings = { ...DEFAULT_UI_SETTINGS, scale: 1.2 };

    renderAppearance({
      settings: modified,
      savedSettings: DEFAULT_UI_SETTINGS,
      onSaveUiSettings,
    });

    fireEvent.click(screen.getByRole("button", { name: /Save Appearance/i }));
    await waitFor(() => expect(onSaveUiSettings).toHaveBeenCalledTimes(1));
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
  });

  it("filters sidebar sections with the search input", () => {
    renderAppearance();

    const input = screen.getByLabelText("Filter settings");
    fireEvent.change(input, { target: { value: "proxy" } });

    expect(screen.getByRole("tab", { name: "Network" })).toBeTruthy();
    expect(screen.queryByRole("tab", { name: "Discord" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "About" })).toBeNull();
  });
});
