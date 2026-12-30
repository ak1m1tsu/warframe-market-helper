import { LogIn, LogOut, Settings } from "lucide-react";
import type { UserPrivate } from "../../types/wfm";

interface AccountActionsProps {
  authenticated: boolean;
  user: UserPrivate | null;
  hasUpdateAvailable?: boolean;
  onSettingsClick: () => void;
  onSignInClick: () => void;
  onSignOutClick: () => void;
}

export function AccountActions({
  authenticated,
  user,
  hasUpdateAvailable = false,
  onSettingsClick,
  onSignInClick,
  onSignOutClick,
}: AccountActionsProps) {
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {authenticated && user && (
        <>
          <span
            className="max-w-[130px] truncate px-1 text-xs font-medium text-foreground"
            title={user.ingameName}
          >
            {user.ingameName}
          </span>
          <div className="h-4 w-px shrink-0 bg-border/60" aria-hidden="true" />
        </>
      )}

      <button
        type="button"
        onClick={onSettingsClick}
        style={{ borderRadius: "var(--ui-radius)" }}
        className="relative flex h-7 w-7 shrink-0 items-center justify-center border border-border bg-elevated/60 text-muted transition-colors hover:border-cyan/60 hover:bg-elevated hover:text-cyan focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
        title="Customize UI & Cache Settings"
        aria-label="UI Settings"
      >
        <Settings className="h-3.5 w-3.5" />
        {hasUpdateAvailable && (
          <span
            data-testid="settings-update-dot"
            className="pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-cyan ring-1 ring-surface"
            title="Update available"
          />
        )}
      </button>

      {authenticated ? (
        <button
          type="button"
          onClick={onSignOutClick}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex h-7 w-7 shrink-0 items-center justify-center text-muted transition-colors hover:bg-red-500/10 hover:text-red-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
          title="Sign Out"
          aria-label="Sign Out"
        >
          <LogOut className="h-3.5 w-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onSignInClick}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-gold/40 bg-gold/15 px-2.5 py-1 text-xs font-medium text-gold transition-colors hover:bg-gold/25 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
          aria-label="Sign In"
        >
          <LogIn className="h-3.5 w-3.5" />
          <span>Sign In</span>
        </button>
      )}
    </div>
  );
}
