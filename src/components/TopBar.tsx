import { ClipboardList, LogIn, LogOut, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import type { UserPrivate, UserStatus, WsConnectionState } from "../types/wfm";

export type AppTab = "market" | "orders" | "rivens";

interface TopBarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activeSniperCount?: number;
  authenticated: boolean;
  user: UserPrivate | null;
  status: UserStatus;
  wsState: WsConnectionState;
  statusBusy: boolean;
  onStatusChange: (status: UserStatus) => void;
  onSignInClick: () => void;
  onSignOutClick: () => void;
  onSettingsClick: () => void;
  onWsClick: () => void;
}

const STATUS_OPTIONS: { value: UserStatus; label: string; dot: string; active: string }[] = [
  {
    value: "ingame",
    label: "In-Game",
    dot: "bg-ingame",
    active: "border-ingame/60 bg-ingame/15 text-[#86efac]",
  },
  {
    value: "online",
    label: "Online",
    dot: "bg-online",
    active: "border-online/60 bg-online/15 text-[#fcd34d]",
  },
  {
    value: "invisible",
    label: "Invisible",
    dot: "bg-invisible",
    active: "border-invisible/60 bg-invisible/20 text-foreground",
  },
];

function getWsIndicator(wsState: WsConnectionState): { color: string; title: string } {
  switch (wsState.state) {
    case "connected":
      return { color: "bg-ingame", title: "Live status connected" };
    case "connecting":
    case "authenticating":
      return {
        color: "bg-online animate-pulse",
        title:
          wsState.state === "connecting"
            ? "Connecting WebSocket..."
            : "Authenticating WebSocket...",
      };
    case "error":
      return { color: "bg-red-500", title: `WebSocket error: ${wsState.message}` };
    default:
      return { color: "bg-invisible", title: "WebSocket disconnected" };
  }
}

export function TopBar({
  activeTab,
  onTabChange,
  activeSniperCount = 0,
  authenticated,
  user,
  status,
  wsState,
  statusBusy,
  onStatusChange,
  onSignInClick,
  onSignOutClick,
  onSettingsClick,
  onWsClick,
}: TopBarProps) {
  const ws = getWsIndicator(wsState);

  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface px-4 py-2.5">
      <div className="flex items-center gap-3.5">
        <div className="flex items-center gap-2">
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex h-7 w-7 items-center justify-center border border-gold/50 bg-gold/10 text-sm font-bold text-gold"
          >
            W
          </div>
          <span className="text-base font-semibold tracking-tight text-foreground">
            WFM Helper
          </span>
        </div>

        <nav
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1 border border-border bg-canvas p-1"
        >
          <button
            type="button"
            onClick={() => onTabChange("market")}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === "market"
                ? "bg-elevated text-gold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Search className="h-4 w-4" />
            Market
          </button>
          <button
            type="button"
            onClick={() => onTabChange("orders")}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === "orders"
                ? "bg-elevated text-gold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            My Orders
          </button>
          <button
            type="button"
            onClick={() => onTabChange("rivens")}
            className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors ${
              activeTab === "rivens"
                ? "bg-elevated text-gold"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Rivens
            {activeSniperCount > 0 && (
              <span
                className="h-2 w-2 rounded-full bg-ingame"
                title={`${activeSniperCount} active Riven sniper${activeSniperCount === 1 ? "" : "s"}`}
              />
            )}
          </button>
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onWsClick}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1.5 border border-border bg-canvas px-2.5 py-1.5 text-xs text-muted transition-colors hover:border-cyan/60 hover:text-foreground"
          title={`${ws.title} — Click to view Debug logs`}
          aria-label="WebSocket status and debug logs"
        >
          <span className={`h-2 w-2 rounded-full ${ws.color}`} />
          <span className="hidden sm:inline">WS</span>
        </button>

        {authenticated && (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-0.5 border border-border bg-canvas p-1"
            role="group"
            aria-label="Trader status"
          >
            {STATUS_OPTIONS.map((opt) => {
              const isActive = status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={statusBusy}
                  onClick={() => onStatusChange(opt.value)}
                  className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-60 ${
                    isActive
                      ? opt.active
                      : "border-transparent text-muted hover:text-foreground"
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onSettingsClick}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex items-center gap-1.5 border border-border bg-elevated px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
          title="Customize UI & Cache Settings"
          aria-label="UI Settings"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span className="hidden md:inline">Settings</span>
        </button>

        {authenticated ? (
          <div className="flex items-center gap-2">
            {user && (
              <span
                className="max-w-[140px] truncate text-sm text-foreground"
                title={user.ingameName}
              >
                {user.ingameName}
              </span>
            )}
            <button
              type="button"
              onClick={onSignOutClick}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-red-500/50 hover:text-red-300"
              title="Sign Out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignInClick}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-gold/60 bg-gold/15 px-3 py-1.5 text-xs font-medium text-gold transition-colors hover:bg-gold/25"
          >
            <LogIn className="h-4 w-4" />
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}
