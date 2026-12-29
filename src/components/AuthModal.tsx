import { useState, type FormEvent } from "react";
import { KeyRound, Loader2, Mail, ShieldAlert, X } from "lucide-react";

type AuthMode = "password" | "token";

interface AuthModalProps {
  open: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSignInPassword: (email: string, password: string) => Promise<void>;
  onSignInToken: (token: string) => Promise<void>;
}

export function AuthModal({
  open,
  busy,
  error,
  onClose,
  onSignInPassword,
  onSignInToken,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  if (!open) return null;

  const displayError = validationError ?? error;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setValidationError(null);

    if (mode === "password") {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setValidationError("Please enter a valid email address.");
        return;
      }
      if (!password) {
        setValidationError("Please enter your password.");
        return;
      }
      await onSignInPassword(trimmedEmail, password);
    } else {
      const trimmedToken = token.trim();
      if (trimmedToken.length < 16) {
        setValidationError("Please paste a valid JWT token from warframe.market.");
        return;
      }
      await onSignInToken(trimmedToken);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to warframe.market"
    >
      <div
        style={{ borderRadius: "var(--ui-radius)" }}
        className="w-full max-w-md border border-border bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-base font-semibold text-foreground">
            Sign in to warframe.market
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-foreground"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 pt-3">
          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex gap-1 border border-border bg-canvas p-1"
          >
            <button
              type="button"
              onClick={() => {
                setMode("password");
                setValidationError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors ${
                mode === "password"
                  ? "bg-elevated text-gold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <Mail className="h-4 w-4" />
              Email &amp; Password
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("token");
                setValidationError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors ${
                mode === "token"
                  ? "bg-elevated text-gold"
                  : "text-muted hover:text-foreground"
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Paste JWT
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 p-4">
          {mode === "password" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Email
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tenno@example.com"
                  disabled={busy}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="w-full border border-border bg-canvas px-3 py-2 text-sm text-foreground placeholder-muted outline-none focus:border-cyan"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted">
                  Password
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={busy}
                  style={{ borderRadius: "var(--ui-radius)" }}
                  className="w-full border border-border bg-canvas px-3 py-2 text-sm text-foreground placeholder-muted outline-none focus:border-cyan"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                warframe.market JWT Cookie
              </label>
              <textarea
                rows={4}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste your JWT value from browser cookies (JWT=...)"
                disabled={busy}
                style={{ borderRadius: "var(--ui-radius)" }}
                className="w-full resize-none border border-border bg-canvas px-3 py-2 font-mono text-xs text-foreground placeholder-muted outline-none focus:border-cyan"
              />
              <p className="mt-1.5 text-xs text-muted">
                Tip: Copy only the token value stored in the{" "}
                <code className="rounded bg-elevated px-1 text-cyan">JWT</code>{" "}
                cookie. Your token is stored securely by the OS keyring.
              </p>
            </div>
          )}

          <div
            style={{ borderRadius: "var(--ui-radius)" }}
            className="flex items-start gap-2 border border-border bg-canvas/70 px-3 py-2 text-xs text-muted"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            <span>
              For safety, startup always sets your trader status to{" "}
              <strong className="text-foreground">Invisible</strong> until you
              switch it manually.
            </span>
          </div>

          {displayError && (
            <div
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {displayError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="border border-border px-3.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-elevated hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              style={{ borderRadius: "var(--ui-radius)" }}
              className="flex items-center gap-1.5 bg-gold px-4 py-1.5 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Sign In
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
