import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { APP_INFO, resolveAppVersion } from "../../lib/appInfo";
import * as ipc from "../../lib/ipc";

interface AboutSectionProps {
  onNotify: (text: string, tone?: "success" | "error" | "info") => void;
}

export function AboutSection({ onNotify }: AboutSectionProps) {
  const [version, setVersion] = useState<string>(APP_INFO.fallbackVersion);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    let active = true;
    resolveAppVersion().then((resolved) => {
      if (active) setVersion(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleOpenUrl(url: string) {
    try {
      await ipc.openExternalUrl(url);
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    }
  }

  async function handleCopyRepoUrl() {
    try {
      await ipc.copyToClipboard(APP_INFO.repositoryUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1500);
    } catch (err) {
      onNotify(ipc.formatIpcError(err), "error");
    }
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm">
      {/* Application */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-2 border border-border bg-canvas/50 p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            {APP_INFO.name}
          </h3>
          <span
            style={{ borderRadius: "var(--ui-radius)" }}
            className="shrink-0 border border-gold/40 bg-gold/10 px-2 py-0.5 font-mono text-xs font-medium text-gold"
          >
            v{version}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-muted">
          {APP_INFO.description}
        </p>
      </section>

      {/* Repository */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-canvas/50 p-4"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Repository
        </h3>
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="space-y-3 border border-border/70 bg-canvas p-3.5"
        >
          <div className="break-all font-mono text-xs text-foreground">
            {APP_INFO.repositoryUrl}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenUrl(APP_INFO.repositoryUrl)}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 bg-gold px-3 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open on GitHub
            </button>
            <button
              type="button"
              onClick={handleCopyRepoUrl}
              aria-label="Copy repository URL"
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 border border-border bg-elevated px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-cyan/60 hover:text-cyan"
            >
              {copiedUrl ? (
                <Check className="h-3.5 w-3.5 text-ingame" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedUrl ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      </section>

      {/* Credits */}
      <section
        style={{ borderRadius: "var(--ui-radius)" }}
        className="space-y-3 border border-border bg-canvas/50 p-4"
      >
        <h3 className="text-xs font-semibold tracking-wider text-muted uppercase">
          Credits
        </h3>
        <div
          style={{ borderRadius: "var(--ui-radius)" }}
          className="space-y-3 border border-border/70 bg-canvas p-3.5"
        >
          {APP_INFO.credits.map((group) => (
            <div key={group.role} className="space-y-1">
              <div className="text-[11px] font-medium text-muted">
                {group.role}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {group.entries.map((entry) =>
                  entry.url ? (
                    <button
                      key={entry.label}
                      type="button"
                      onClick={() => handleOpenUrl(entry.url!)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan hover:underline"
                    >
                      <span>{entry.label}</span>
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  ) : (
                    <span
                      key={entry.label}
                      style={{ borderRadius: "var(--ui-radius)" }}
                      className="border border-border/70 bg-elevated/60 px-2 py-0.5 text-xs text-foreground"
                    >
                      {entry.label}
                    </span>
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted">
          {APP_INFO.disclaimer}
        </p>
      </section>
    </div>
  );
}
