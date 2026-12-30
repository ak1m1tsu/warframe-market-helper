import type { UserPrivate, UserStatus, WsConnectionState } from "../types/wfm";
import { AccountActions } from "./topbar/AccountActions";
import { BrandMark } from "./topbar/BrandMark";
import { NavTabs } from "./topbar/NavTabs";
import { StatusControl } from "./topbar/StatusControl";
import { WsIndicator } from "./topbar/WsIndicator";

export type AppTab = "market" | "orders" | "rivens";

export interface TopBarProps {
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
  hasUpdateAvailable?: boolean;
}

function Hairline() {
  return <div className="h-4 w-px shrink-0 bg-border/60" aria-hidden="true" />;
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
  hasUpdateAvailable = false,
}: TopBarProps) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3.5 py-1.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <BrandMark />
        <Hairline />
        <NavTabs
          activeTab={activeTab}
          onTabChange={onTabChange}
          activeSniperCount={activeSniperCount}
        />
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <WsIndicator wsState={wsState} onClick={onWsClick} />
        {authenticated && (
          <>
            <Hairline />
            <StatusControl
              status={status}
              busy={statusBusy}
              onStatusChange={onStatusChange}
            />
          </>
        )}
        <Hairline />
        <AccountActions
          authenticated={authenticated}
          user={user}
          hasUpdateAvailable={hasUpdateAvailable}
          onSettingsClick={onSettingsClick}
          onSignInClick={onSignInClick}
          onSignOutClick={onSignOutClick}
        />
      </div>
    </header>
  );
}
