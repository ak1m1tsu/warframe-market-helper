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
      <div className="w-full max-w-md rounded-xl border border-[#263147] bg-[#121826] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#263147] px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-100">
            Sign in to warframe.market
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded p-1 text-slate-400 transition-colors hover:bg-[#1a2335] hover:text-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-4 pt-3">
          <div className="flex gap-1 rounded-md border border-[#263147] bg-[#0b0f17] p-0.5">
            <button
              type="button"
              onClick={() => {
                setMode("password");
                setValidationError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition-colors ${
                mode === "password"
                  ? "bg-[#1a2335] text-[#d4af37]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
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
                  ? "bg-[#1a2335] text-[#d4af37]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Paste JWT
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-4">
          {mode === "password" ? (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Email
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tenno@example.com"
                  disabled={busy}
                  className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#38bdf8]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Password
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  disabled={busy}
                  className="w-full rounded-md border border-[#263147] bg-[#0b0f17] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#38bdf8]"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                warframe.market JWT Cookie
              </label>
              <textarea
                rows={4}
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste your JWT value from browser cookies (JWT=...)"
                disabled={busy}
                className="w-full resize-none rounded-md border border-[#263147] bg-[#0b0f17] px-3 py-2 font-mono text-[11px] text-slate-100 placeholder-slate-500 outline-none focus:border-[#38bdf8]"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Tip: Copy only the token value stored in the{" "}
                <code className="rounded bg-[#1a2335] px-1 text-[#38bdf8]">JWT</code>{" "}
                cookie. Your token is stored securely by the OS keyring.
              </p>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-md border border-[#263147] bg-[#0b0f17]/70 px-2.5 py-2 text-[11px] text-slate-400">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#d4af37]" />
            <span>
              For safety, startup always sets your trader status to{" "}
              <strong className="text-slate-200">Invisible</strong> until you
              switch it manually.
            </span>
          </div>

          {displayError && (
            <div className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {displayError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-md border border-[#263147] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-[#1a2335]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 rounded-md bg-[#d4af37] px-3.5 py-1.5 text-xs font-semibold text-[#0b0f17] transition-opacity hover:opacity-90 disabled:opacity-60"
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
