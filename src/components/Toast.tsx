import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type ToastTone = "success" | "error" | "info";

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}

const TONE_STYLES: Record<ToastTone, string> = {
  success: "border-ingame/50 bg-surface text-[#dcfce7]",
  error: "border-red-500/50 bg-surface text-red-200",
  info: "border-cyan/50 bg-surface text-[#e0f2fe]",
};

const TONE_ICON = {
  success: <CheckCircle2 className="h-4 w-4 shrink-0 text-ingame" />,
  error: <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />,
  info: <Info className="h-4 w-4 shrink-0 text-cyan" />,
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-3 bottom-3 z-50 flex max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          style={{ borderRadius: "var(--ui-radius)" }}
          className={`pointer-events-auto flex items-start gap-2 border px-3.5 py-2.5 text-sm shadow-lg backdrop-blur ${TONE_STYLES[toast.tone]}`}
        >
          {TONE_ICON[toast.tone]}
          <span className="flex-1 leading-snug break-words">{toast.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="text-muted transition-colors hover:text-foreground"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
