import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { UserStatus } from "../../types/wfm";

interface StatusControlProps {
  status: UserStatus;
  busy: boolean;
  onStatusChange: (status: UserStatus) => void;
}

const STATUS_OPTIONS: {
  value: UserStatus;
  label: string;
  dot: string;
  text: string;
}[] = [
  {
    value: "ingame",
    label: "In-Game",
    dot: "bg-ingame",
    text: "text-[#86efac]",
  },
  {
    value: "online",
    label: "Online",
    dot: "bg-online",
    text: "text-[#fcd34d]",
  },
  {
    value: "invisible",
    label: "Invisible",
    dot: "bg-invisible",
    text: "text-foreground",
  },
];

export function StatusControl({ status, busy, onStatusChange }: StatusControlProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const current = STATUS_OPTIONS.find((opt) => opt.value === status) ?? STATUS_OPTIONS[2];

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSelect = (next: UserStatus) => {
    setOpen(false);
    if (next !== status) {
      onStatusChange(next);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        disabled={busy}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Trader status: ${current.label}`}
        title={`Status: ${current.label}`}
        style={{ borderRadius: "var(--ui-radius)" }}
        className="flex items-center gap-1.5 whitespace-nowrap px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-elevated/70 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${current.dot}`} />
        <span className={current.text}>{current.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Trader status"
          style={{ borderRadius: "var(--ui-radius)" }}
          className="absolute right-0 top-full z-50 mt-1.5 min-w-[140px] border border-border bg-elevated p-1 shadow-lg"
        >
          {STATUS_OPTIONS.map((opt) => {
            const isSelected = opt.value === status;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={busy}
                onClick={() => handleSelect(opt.value)}
                style={{ borderRadius: "calc(var(--ui-radius) - 1px)" }}
                className={`flex w-full items-center justify-between gap-2 px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan ${
                  isSelected
                    ? "bg-canvas/70 text-foreground"
                    : "text-muted hover:bg-canvas/50 hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className={`h-2 w-2 shrink-0 rounded-full ${opt.dot}`} />
                  <span className={isSelected ? opt.text : undefined}>{opt.label}</span>
                </span>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-gold" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
