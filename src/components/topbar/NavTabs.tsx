import { ClipboardList, Search, Sparkles } from "lucide-react";
import type { AppTab } from "../TopBar";

interface NavTabsProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activeSniperCount?: number;
}

const NAV_ITEMS: { id: AppTab; label: string; Icon: typeof Search }[] = [
  { id: "market", label: "Market", Icon: Search },
  { id: "orders", label: "My Orders", Icon: ClipboardList },
  { id: "rivens", label: "Rivens", Icon: Sparkles },
];

export function NavTabs({ activeTab, onTabChange, activeSniperCount = 0 }: NavTabsProps) {
  return (
    <nav className="flex shrink-0 items-center gap-0.5" aria-label="Primary navigation">
      {NAV_ITEMS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        const showSniperBadge = id === "rivens" && activeSniperCount > 0;

        return (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id)}
            aria-current={isActive ? "page" : undefined}
            style={{ borderRadius: "var(--ui-radius)" }}
            className={`flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan ${
              isActive
                ? "bg-elevated/90 text-gold"
                : "text-muted hover:bg-elevated/50 hover:text-foreground"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
            {showSniperBadge && (
              <span
                className="ml-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-ingame"
                title={`${activeSniperCount} active Riven sniper${activeSniperCount === 1 ? "" : "s"}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-ingame" />
                {activeSniperCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
