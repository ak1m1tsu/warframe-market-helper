import type { WsConnectionState } from "../../types/wfm";

interface WsIndicatorProps {
  wsState: WsConnectionState;
  onClick: () => void;
}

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

export function WsIndicator({ wsState, onClick }: WsIndicatorProps) {
  const ws = getWsIndicator(wsState);

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ borderRadius: "var(--ui-radius)" }}
      className="flex shrink-0 items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:bg-elevated/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
      title={`${ws.title} — Click to view Debug logs`}
      aria-label="WebSocket status and debug logs"
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${ws.color}`} />
      <span className="hidden sm:inline">WS</span>
    </button>
  );
}
