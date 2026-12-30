import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, RefreshCw, Trash2 } from "lucide-react";
import type {
  AppLogEntry,
  AppLogLevel,
  UserStatus,
  WsConnectionState,
} from "../../types/wfm";

interface DebugSectionProps {
  open: boolean;
  active: boolean;
  wsState: WsConnectionState;
  authenticated: boolean;
  userStatus: UserStatus;
  userName: string | null;
  logs: AppLogEntry[];
  onReconnectWs: () => Promise<void>;
  onClearLogs: () => Promise<void>;
  onCopyLogs: (text: string) => Promise<void>;
}

function formatLogTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `${hh}:${mm}:${ss}.${ms}`;
}

function getLogLevelClass(level: AppLogLevel): string {
  switch (level) {
    case "error":
      return "text-red-400";
    case "warn":
      return "text-amber-300";
    case "info":
      return "text-cyan";
    default:
      return "text-muted";
  }
}

export function getWsBadge(wsState: WsConnectionState): { dot: string; label: string } {
  switch (wsState.state) {
    case "connected":
      return { dot: "bg-ingame", label: "Connected" };
    case "connecting":
      return { dot: "bg-online animate-pulse", label: "Connecting" };
    case "authenticating":
      return { dot: "bg-online animate-pulse", label: "Authenticating" };
    case "error":
      return { dot: "bg-red-500", label: "Error" };
    default:
      return { dot: "bg-invisible", label: "Disconnected" };
  }
}

export function DebugSection({
  open,
  active,
  wsState,
  authenticated,
  userStatus,
  userName,
  logs,
  onReconnectWs,
  onClearLogs,
  onCopyLogs,
}: DebugSectionProps) {
  const [logLevelFilter, setLogLevelFilter] = useState<"all" | AppLogLevel>("all");
  const [logSourceFilter, setLogSourceFilter] = useState<string>("all");
  const [logSearch, setLogSearch] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const logContainerRef = useRef<HTMLDivElement | null>(null);

  const logSources = useMemo(() => {
    const set = new Set<string>();
    for (const entry of logs) {
      set.add(entry.source);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (logLevelFilter !== "all" && entry.level !== logLevelFilter) return false;
      if (logSourceFilter !== "all" && entry.source !== logSourceFilter) return false;
      if (q) {
        return (
          entry.message.toLowerCase().includes(q) ||
          entry.source.toLowerCase().includes(q) ||
          entry.level.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [logs, logLevelFilter, logSourceFilter, logSearch]);

  useEffect(() => {
    if (!open || !active || !autoScroll) return;
    const el = logContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [open, active, autoScroll, filteredLogs.length]);

  async function handleReconnect() {
    setReconnecting(true);
    try {
      await onReconnectWs();
    } finally {
      setReconnecting(false);
    }
  }

  async function handleCopyLogs() {
    const text = filteredLogs
      .map(
        (entry) =>
          `[${formatLogTime(entry.timestampMs)}] [${entry.level.toUpperCase()}] [${entry.source}] ${entry.message}`,
      )
      .join("\n");
    await onCopyLogs(text);
    setCopiedLogs(true);
    window.setTimeout(() => setCopiedLogs(false), 1500);
  }

  const wsBadge = getWsBadge(wsState);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5 text-sm">
      {/* Connection Diagnostics */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full ${wsBadge.dot}`} />
            <span className="text-sm font-semibold text-foreground">
              WebSocket: {wsBadge.label}
            </span>
          </div>
          <button
            type="button"
            onClick={handleReconnect}
            disabled={reconnecting || !authenticated}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${reconnecting ? "animate-spin" : ""}`}
            />
            Reconnect WS
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs text-muted sm:grid-cols-3">
          <div>
            Session:{" "}
            <span className="font-medium text-foreground">
              {authenticated ? userName ?? "Signed in" : "Not signed in"}
            </span>
          </div>
          <div>
            Status:{" "}
            <span className="font-mono font-medium text-foreground">
              {authenticated ? userStatus : "invisible"}
            </span>
          </div>
          <div>
            Entries:{" "}
            <span className="font-mono font-medium text-foreground">
              {logs.length}
            </span>
          </div>
        </div>

        {wsState.state === "error" && (
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="break-words border border-red-500/40 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300"
          >
            {wsState.message}
          </div>
        )}
      </section>

      {/* App Logs */}
      <section className="flex min-h-0 flex-1 flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
            App Logs ({filteredLogs.length}/{logs.length})
          </h3>
          <div className="flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="accent-cyan"
              />
              Auto-scroll
            </label>
            <button
              type="button"
              onClick={handleCopyLogs}
              disabled={filteredLogs.length === 0}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-50"
            >
              {copiedLogs ? (
                <Check className="h-3 w-3" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copiedLogs ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={() => onClearLogs()}
              disabled={logs.length === 0}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1 border border-border bg-elevated px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={logLevelFilter}
            onChange={(e) =>
              setLogLevelFilter(e.target.value as "all" | AppLogLevel)
            }
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-cyan"
            aria-label="Filter logs by level"
          >
            <option value="all">All levels</option>
            <option value="debug">Debug</option>
            <option value="info">Info</option>
            <option value="warn">Warn</option>
            <option value="error">Error</option>
          </select>
          <select
            value={logSourceFilter}
            onChange={(e) => setLogSourceFilter(e.target.value)}
            style={{ borderRadius: "var(--ui-radius)" }}
            className="border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-cyan"
            aria-label="Filter logs by source"
          >
            <option value="all">All sources</option>
            {logSources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={logSearch}
            onChange={(e) => setLogSearch(e.target.value)}
            placeholder="Filter text..."
            style={{ borderRadius: "var(--ui-radius)" }}
            className="min-w-[160px] flex-1 border border-border bg-surface px-2.5 py-1.5 text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
          />
        </div>

        <div
          ref={logContainerRef}
          style={{ borderRadius: "var(--ui-radius)" }}
          className="min-h-[300px] flex-1 overflow-y-auto border border-border bg-surface p-3 font-mono text-xs leading-relaxed"
        >
          {filteredLogs.length === 0 ? (
            <div className="py-10 text-center text-muted">
              No matching logs yet.
            </div>
          ) : (
            filteredLogs.map((entry) => (
              <div
                key={entry.id}
                className="break-words border-b border-border/30 py-1 last:border-b-0"
              >
                <span className="text-muted">
                  [{formatLogTime(entry.timestampMs)}]
                </span>{" "}
                <span className={`font-semibold ${getLogLevelClass(entry.level)}`}>
                  [{entry.level.toUpperCase()}]
                </span>{" "}
                <span className="text-gold">[{entry.source}]</span>{" "}
                <span className="text-foreground">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
