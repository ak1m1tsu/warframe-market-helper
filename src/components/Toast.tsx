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
  success: "border-[#22c55e]/50 bg-[#121826] text-[#dcfce7]",
  error: "border-red-500/50 bg-[#121826] text-red-200",
  info: "border-[#38bdf8]/50 bg-[#121826] text-[#e0f2fe]",
};

const TONE_ICON = {
  success: <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22c55e]" />,
  error: <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />,
  info: <Info className="h-4 w-4 shrink-0 text-[#38bdf8]" />,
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
          className={`pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2 text-xs shadow-lg backdrop-blur ${TONE_STYLES[toast.tone]}`}
        >
          {TONE_ICON[toast.tone]}
          <span className="flex-1 leading-snug break-words">{toast.text}</span>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="text-slate-400 transition-colors hover:text-slate-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
