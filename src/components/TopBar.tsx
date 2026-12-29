import { LogIn, LogOut, Search, ClipboardList } from "lucide-react";
import type { UserPrivate, UserStatus, WsConnectionState } from "../types/wfm";

export type AppTab = "market" | "orders";

interface TopBarProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  authenticated: boolean;
  user: UserPrivate | null;
  status: UserStatus;
  wsState: WsConnectionState;
  statusBusy: boolean;
  onStatusChange: (status: UserStatus) => void;
  onSignInClick: () => void;
  onSignOutClick: () => void;
}

const STATUS_OPTIONS: { value: UserStatus; label: string; dot: string; active: string }[] = [
  {
    value: "ingame",
    label: "In-Game",
    dot: "bg-[#22c55e]",
    active: "border-[#22c55e]/60 bg-[#22c55e]/15 text-[#86efac]",
  },
  {
    value: "online",
    label: "Online",
    dot: "bg-[#f59e0b]",
    active: "border-[#f59e0b]/60 bg-[#f59e0b]/15 text-[#fcd34d]",
  },
  {
    value: "invisible",
    label: "Invisible",
    dot: "bg-[#64748b]",
    active: "border-[#64748b]/60 bg-[#64748b]/20 text-slate-200",
  },
];

function getWsIndicator(wsState: WsConnectionState): { color: string; title: string } {
  switch (wsState.state) {
    case "connected":
      return { color: "bg-[#22c55e]", title: "Live status connected" };
    case "connecting":
    case "authenticating":
      return {
        color: "bg-[#f59e0b] animate-pulse",
        title: wsState.state === "connecting" ? "Connecting WebSocket..." : "Authenticating WebSocket...",
      };
    case "error":
      return { color: "bg-red-500", title: `WebSocket error: ${wsState.message}` };
    default:
      return { color: "bg-[#64748b]", title: "WebSocket disconnected" };
  }
}

export function TopBar({
  activeTab,
  onTabChange,
  authenticated,
  user,
  status,
  wsState,
  statusBusy,
  onStatusChange,
  onSignInClick,
  onSignOutClick,
}: TopBarProps) {
  const ws = getWsIndicator(wsState);

  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#263147] bg-[#121826] px-3 py-2">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded border border-[#d4af37]/50 bg-[#d4af37]/10 text-[11px] font-bold text-[#d4af37]">
            W
          </div>
          <span className="text-sm font-semibold tracking-tight text-slate-100">
            WFM Helper
          </span>
        </div>

        <nav className="flex items-center gap-1 rounded-md border border-[#263147] bg-[#0b0f17] p-0.5">
          <button
            type="button"
            onClick={() => onTabChange("market")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "market"
                ? "bg-[#1a2335] text-[#d4af37]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Search className="h-3.5 w-3.5" />
            Market
          </button>
          <button
            type="button"
            onClick={() => onTabChange("orders")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              activeTab === "orders"
                ? "bg-[#1a2335] text-[#d4af37]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            My Orders
          </button>
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-1.5 rounded border border-[#263147] bg-[#0b0f17] px-2 py-1 text-[11px] text-slate-400"
          title={ws.title}
        >
          <span className={`h-2 w-2 rounded-full ${ws.color}`} />
          <span className="hidden sm:inline">WS</span>
        </div>

        {authenticated && (
          <div
            className="flex items-center gap-0.5 rounded-md border border-[#263147] bg-[#0b0f17] p-0.5"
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
                  className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                    isActive
                      ? opt.active
                      : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${opt.dot}`} />
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {authenticated ? (
          <div className="flex items-center gap-1.5">
            {user && (
              <span className="max-w-[120px] truncate text-xs text-slate-300" title={user.ingameName}>
                {user.ingameName}
              </span>
            )}
            <button
              type="button"
              onClick={onSignOutClick}
              className="flex items-center gap-1 rounded-md border border-[#263147] bg-[#1a2335] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-red-500/50 hover:text-red-300"
              title="Sign Out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignInClick}
            className="flex items-center gap-1.5 rounded-md border border-[#d4af37]/60 bg-[#d4af37]/15 px-2.5 py-1 text-xs font-medium text-[#d4af37] transition-colors hover:bg-[#d4af37]/25"
          >
            <LogIn className="h-3.5 w-3.5" />
            Sign In
          </button>
        )}
      </div>
    </header>
  );
}
