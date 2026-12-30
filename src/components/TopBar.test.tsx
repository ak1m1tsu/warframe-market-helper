// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { UserPrivate } from "../types/wfm";
import { TopBar, type TopBarProps } from "./TopBar";

afterEach(cleanup);

const MOCK_USER: UserPrivate = {
  id: "user-1",
  ingameName: "TennoPrime",
  slug: "tennoprime",
  reputation: 10,
  platform: "pc",
  crossplay: true,
  status: "ingame",
};

function makeProps(overrides: Partial<TopBarProps> = {}): TopBarProps {
  return {
    activeTab: "market",
    onTabChange: vi.fn(),
    activeSniperCount: 0,
    authenticated: false,
    user: null,
    status: "invisible",
    wsState: { state: "disconnected" },
    statusBusy: false,
    onStatusChange: vi.fn(),
    onSignInClick: vi.fn(),
    onSignOutClick: vi.fn(),
    onSettingsClick: vi.fn(),
    onWsClick: vi.fn(),
    ...overrides,
  };
}

describe("TopBar", () => {
  it("renders Warframe Market Helper brand text without yellow W icon", () => {
    render(<TopBar {...makeProps()} />);

    expect(screen.getByText("Warframe Market Helper")).toBeTruthy();
    expect(screen.queryByText("WFM")).toBeNull();
    expect(screen.queryByText("W")).toBeNull();
  });

  it("switches tabs and displays active sniper count badge on Rivens tab", () => {
    const onTabChange = vi.fn();
    render(
      <TopBar
        {...makeProps({
          activeTab: "market",
          activeSniperCount: 3,
          onTabChange,
        })}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Market" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(screen.getByTitle("3 active Riven snipers").textContent).toContain("3");

    fireEvent.click(screen.getByRole("button", { name: "My Orders" }));
    expect(onTabChange).toHaveBeenCalledWith("orders");

    fireEvent.click(screen.getByRole("button", { name: /Rivens/ }));
    expect(onTabChange).toHaveBeenCalledWith("rivens");
  });

  it("hides sniper badge when activeSniperCount is 0", () => {
    render(<TopBar {...makeProps({ activeSniperCount: 0 })} />);

    expect(screen.queryByTitle(/active Riven sniper/i)).toBeNull();
  });

  it("displays WebSocket states and invokes onWsClick", () => {
    const onWsClick = vi.fn();
    const { rerender } = render(
      <TopBar
        {...makeProps({
          wsState: { state: "connected" },
          onWsClick,
        })}
      />,
    );

    const wsBtn = screen.getByRole("button", {
      name: "WebSocket status and debug logs",
    });
    expect(wsBtn.getAttribute("title")).toContain("Live status connected");

    rerender(
      <TopBar
        {...makeProps({
          wsState: { state: "connecting" },
          onWsClick,
        })}
      />,
    );
    expect(wsBtn.getAttribute("title")).toContain("Connecting WebSocket...");

    rerender(
      <TopBar
        {...makeProps({
          wsState: { state: "error", message: "timeout" },
          onWsClick,
        })}
      />,
    );
    expect(wsBtn.getAttribute("title")).toContain("WebSocket error: timeout");

    rerender(
      <TopBar
        {...makeProps({
          wsState: { state: "disconnected" },
          onWsClick,
        })}
      />,
    );
    expect(wsBtn.getAttribute("title")).toContain("WebSocket disconnected");

    fireEvent.click(wsBtn);
    expect(onWsClick).toHaveBeenCalledTimes(1);
  });

  it("opens status dropdown, changes status, and closes on Escape or outside click", () => {
    const onStatusChange = vi.fn();
    render(
      <TopBar
        {...makeProps({
          authenticated: true,
          user: MOCK_USER,
          status: "ingame",
          statusBusy: false,
          onStatusChange,
        })}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: "Trader status: In-Game",
    });
    fireEvent.click(trigger);

    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("listbox", { name: "Trader status" })).toBeTruthy();

    fireEvent.click(screen.getByRole("option", { name: "Online" }));
    expect(onStatusChange).toHaveBeenCalledWith("online");
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox", { name: "Trader status" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox", { name: "Trader status" })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("ignores re-selecting current status and disables trigger when statusBusy", () => {
    const onStatusChange = vi.fn();
    const { rerender } = render(
      <TopBar
        {...makeProps({
          authenticated: true,
          user: MOCK_USER,
          status: "ingame",
          statusBusy: false,
          onStatusChange,
        })}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Trader status: In-Game" }),
    );
    fireEvent.click(screen.getByRole("option", { name: "In-Game" }));
    expect(onStatusChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();

    rerender(
      <TopBar
        {...makeProps({
          authenticated: true,
          user: MOCK_USER,
          status: "ingame",
          statusBusy: true,
          onStatusChange,
        })}
      />,
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Trader status: In-Game",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("renders authenticated vs unauthenticated account actions", () => {
    const onSettingsClick = vi.fn();
    const onSignOutClick = vi.fn();
    const onSignInClick = vi.fn();

    const { rerender } = render(
      <TopBar
        {...makeProps({
          authenticated: true,
          user: MOCK_USER,
          status: "ingame",
          onSettingsClick,
          onSignOutClick,
          onSignInClick,
        })}
      />,
    );

    expect(screen.getByText("TennoPrime")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Trader status: In-Game" }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sign In" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "UI Settings" }));
    expect(onSettingsClick).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));
    expect(onSignOutClick).toHaveBeenCalledTimes(1);

    rerender(
      <TopBar
        {...makeProps({
          authenticated: false,
          user: null,
          onSettingsClick,
          onSignOutClick,
          onSignInClick,
        })}
      />,
    );

    expect(screen.queryByText("TennoPrime")).toBeNull();
    expect(screen.queryByRole("button", { name: /Trader status/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign Out" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    expect(onSignInClick).toHaveBeenCalledTimes(1);
  });

  it("renders subtle update indicator dot on Settings button only when hasUpdateAvailable is true", () => {
    const onSettingsClick = vi.fn();
    const { rerender } = render(
      <TopBar {...makeProps({ onSettingsClick })} />,
    );

    expect(screen.queryByTestId("settings-update-dot")).toBeNull();

    rerender(
      <TopBar
        {...makeProps({
          hasUpdateAvailable: false,
          onSettingsClick,
        })}
      />,
    );
    expect(screen.queryByTestId("settings-update-dot")).toBeNull();

    rerender(
      <TopBar
        {...makeProps({
          hasUpdateAvailable: true,
          onSettingsClick,
        })}
      />,
    );
    expect(screen.getByTestId("settings-update-dot")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "UI Settings" }));
    expect(onSettingsClick).toHaveBeenCalledTimes(1);
  });
});
