import { useEffect, useState } from "react";
import { Crosshair, X } from "lucide-react";
import type {
  RivenAttributeMeta,
  RivenSearchFilter,
  RivenSniperConfig,
  RivenSource,
  RivenWeapon,
} from "../types/wfm";
import { DEFAULT_RIVEN_FILTER } from "../lib/riven";
import { RivenFilterPanel } from "./RivenFilterPanel";

interface RivenSniperModalProps {
  open: boolean;
  initialConfig: RivenSniperConfig | null;
  initialFilter?: RivenSearchFilter;
  weapons: RivenWeapon[];
  attributes: RivenAttributeMeta[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (config: RivenSniperConfig) => Promise<void> | void;
}

function makeDefaultName(
  filter: RivenSearchFilter,
  weapons: RivenWeapon[],
): string {
  if (filter.weaponSlug) {
    const weapon = weapons.find((w) => w.slug === filter.weaponSlug);
    return `${weapon ? weapon.name : filter.weaponSlug} Sniper`;
  }
  return "New Riven Sniper";
}

function cloneFilter(filter: RivenSearchFilter): RivenSearchFilter {
  return {
    ...filter,
    positiveStats: filter.positiveStats.map((s) => ({ ...s })),
    negativeStat: filter.negativeStat ? { ...filter.negativeStat } : undefined,
    sources:
      filter.sources.length > 0
        ? [...filter.sources]
        : ["warframe_market", "riven_market"],
  };
}

export function RivenSniperModal({
  open,
  initialConfig,
  initialFilter,
  weapons,
  attributes,
  busy = false,
  error = null,
  onClose,
  onSave,
}: RivenSniperModalProps) {
  const [name, setName] = useState("");
  const [pollIntervalSecs, setPollIntervalSecs] = useState(60);
  const [enabled, setEnabled] = useState(true);
  const [notifyDiscord, setNotifyDiscord] = useState(true);
  const [mentionUser, setMentionUser] = useState(false);
  const [filter, setFilter] = useState<RivenSearchFilter>(DEFAULT_RIVEN_FILTER);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    if (initialConfig) {
      setName(initialConfig.name);
      setPollIntervalSecs(Math.max(30, initialConfig.pollIntervalSecs));
      setEnabled(initialConfig.enabled);
      setNotifyDiscord(initialConfig.notifyDiscord);
      setMentionUser(initialConfig.mentionUser);
      setFilter(cloneFilter(initialConfig.filter));
    } else {
      const seedFilter = cloneFilter(initialFilter ?? DEFAULT_RIVEN_FILTER);
      setName(makeDefaultName(seedFilter, weapons));
      setPollIntervalSecs(60);
      setEnabled(true);
      setNotifyDiscord(true);
      setMentionUser(false);
      setFilter(seedFilter);
    }
  }, [open, initialConfig, initialFilter, weapons]);

  if (!open) return null;

  function toggleSource(source: RivenSource) {
    const exists = filter.sources.includes(source);
    const next = exists
      ? filter.sources.filter((s) => s !== source)
      : [...filter.sources, source];
    setFilter({ ...filter, sources: next });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setLocalError("Please enter a sniper name.");
      return;
    }
    if (filter.sources.length === 0) {
      setLocalError("Select at least one platform.");
      return;
    }
    const clampedPoll = Math.max(30, Math.floor(pollIntervalSecs || 60));
    setLocalError(null);

    const config: RivenSniperConfig = {
      id:
        initialConfig?.id ??
        (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `sniper-${Date.now()}-${Math.floor(Math.random() * 10000)}`),
      name: trimmedName,
      enabled,
      pollIntervalSecs: clampedPoll,
      filter: cloneFilter(filter),
      notifyDiscord,
      mentionUser,
      createdAtMs: initialConfig?.createdAtMs ?? Date.now(),
    };

    await onSave(config);
  }

  const displayError = localError ?? error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={initialConfig ? "Edit Riven Sniper" : "Create Riven Sniper"}
    >
      <div
        style={{ borderRadius: "var(--ui-radius)" }}
        className="flex max-h-[90vh] w-full max-w-lg flex-col border border-border bg-surface text-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-gold" />
            <h2 className="text-sm font-semibold text-foreground">
              {initialConfig ? "Edit Riven Sniper" : "New Riven Sniper"}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-foreground disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
                  Sniper Name
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Torid CC+MS+CD"
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="w-full border border-border bg-canvas px-2.5 py-1.5 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
                  Poll Interval (s)
                </span>
                <input
                  type="number"
                  min={30}
                  step={5}
                  value={pollIntervalSecs}
                  onChange={(e) => setPollIntervalSecs(Number(e.target.value))}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="w-full border border-border bg-canvas px-2.5 py-1.5 font-mono text-xs text-foreground outline-none focus:border-cyan"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold tracking-wider text-muted uppercase">
                Platforms
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded border border-border bg-canvas px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    checked={filter.sources.includes("warframe_market")}
                    onChange={() => toggleSource("warframe_market")}
                    className="h-3.5 w-3.5 accent-cyan"
                  />
                  <span className="text-cyan">warframe.market</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 rounded border border-border bg-canvas px-2.5 py-1.5">
                  <input
                    type="checkbox"
                    checked={filter.sources.includes("riven_market")}
                    onChange={() => toggleSource("riven_market")}
                    className="h-3.5 w-3.5 accent-purple-400"
                  />
                  <span className="text-purple-300">riven.market</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex cursor-pointer items-center justify-between gap-2 border border-border bg-canvas px-2.5 py-2"
              >
                <span className="text-foreground">Notify via Discord</span>
                <input
                  type="checkbox"
                  checked={notifyDiscord}
                  onChange={(e) => setNotifyDiscord(e.target.checked)}
                  className="h-3.5 w-3.5 accent-gold"
                />
              </label>

              <label
                style={{ borderRadius: "var(--ui-radius)" }}
                className="flex cursor-pointer items-center justify-between gap-2 border border-border bg-canvas px-2.5 py-2"
              >
                <span className="text-foreground">Mention Discord User ID</span>
                <input
                  type="checkbox"
                  checked={mentionUser}
                  onChange={(e) => setMentionUser(e.target.checked)}
                  className="h-3.5 w-3.5 accent-gold"
                />
              </label>
            </div>

            <div className="border-t border-border pt-3">
              <RivenFilterPanel
                filter={filter}
                weapons={weapons}
                attributes={attributes}
                onChange={setFilter}
                showActions={false}
                compact
              />
            </div>

            {displayError && (
              <div
                style={{ borderRadius: "var(--ui-radius)" }}
                className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
              >
                {displayError}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="bg-gold px-4 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy
                ? "Saving..."
                : initialConfig
                  ? "Save Changes"
                  : "Create Sniper"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
