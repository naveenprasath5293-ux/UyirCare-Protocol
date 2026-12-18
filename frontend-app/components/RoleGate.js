import { useEffect, useState } from "react";
import Link from "next/link";
import WaterRippleBackground from "@/components/WaterRippleBackground";
import {
  ROLE_CONFIG,
  getSession,
  saveSession,
  clearSession,
  verifyRoleCredentials,
} from "@/utils/authSession";

const THEME_STYLES = {
  vault: {
    card: "border-amber-400/30 bg-[#090f1d]/75 text-amber-50",
    header: "from-[#111c32]/90 to-[#1e2f52]/80 border-b border-amber-400/20 text-amber-100",
    input: "border-amber-400/25 bg-slate-950/75 text-white placeholder-slate-500 focus:border-amber-400",
    button: "bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950",
    pill: "bg-amber-400/15 text-amber-200 border border-amber-400/35",
  },
  medical: {
    card: "border-teal-400/30 bg-[#08131a]/75 text-teal-50",
    header: "from-[#0a3c42]/90 to-[#0e5c6e]/80 border-b border-teal-400/20 text-teal-50",
    input: "border-teal-400/25 bg-slate-950/75 text-white placeholder-slate-500 focus:border-teal-400",
    button: "bg-gradient-to-r from-teal-500 to-cyan-500 text-slate-950",
    pill: "bg-teal-400/15 text-teal-200 border border-teal-400/35",
  },
  warm: {
    card: "border-orange-400/30 bg-[#140d0a]/75 text-orange-50",
    header: "from-[#5c2512]/90 to-[#8a4522]/80 border-b border-orange-400/20 text-orange-50",
    input: "border-orange-400/25 bg-slate-950/75 text-white placeholder-slate-500 focus:border-orange-400",
    button: "bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950",
    pill: "bg-orange-400/15 text-orange-200 border border-orange-400/35",
  },
  admin: {
    card: "border-indigo-400/30 bg-[#0b1022]/80 text-slate-100",
    header: "from-[#171d3a]/90 to-[#272659]/80 border-b border-indigo-400/20 text-indigo-100",
    input: "border-indigo-400/25 bg-slate-950/80 text-white placeholder-slate-500 focus:border-indigo-400",
    button: "bg-gradient-to-r from-indigo-500 to-violet-500 text-white",
    pill: "bg-indigo-400/15 text-indigo-200 border border-indigo-400/35",
  },
};

export default function RoleGate({ requiredRole, children }) {
  const [session, setSession] = useState(null);
  const [checked, setChecked] = useState(false);
  const [enteredId, setEnteredId] = useState("");
  const [enteredSecret, setEnteredSecret] = useState("");
  const [error, setError] = useState("");

  const config = ROLE_CONFIG[requiredRole];
  const isAdmin = requiredRole === "admin";

  useEffect(() => {
    const sync = () => {
      setSession(getSession());
      setChecked(true);
    };
    sync();
    window.addEventListener("uyircare-auth-change", sync);
    return () => window.removeEventListener("uyircare-auth-change", sync);
  }, [requiredRole]);

  useEffect(() => {
    setEnteredId("");
    setEnteredSecret("");
    setError("");
  }, [requiredRole]);

  if (!requiredRole || !config) return children;
  if (!checked) return null;

  if (session && session.role === requiredRole) {
    return children;
  }

  const theme = THEME_STYLES[config.accent] || THEME_STYLES.vault;

  function handleSubmit(e) {
    e.preventDefault();
    setError("");
    const result = verifyRoleCredentials(requiredRole, enteredId, enteredSecret);
    if (!result.ok) {
      setError(
        isAdmin
          ? "Access Denied: Invalid Protocol Admin credentials."
          : result.error
      );
      return;
    }
    saveSession(result.session);
    setSession(result.session);
  }

  function handleAutoFill() {
    setEnteredId(config.demoId);
    setEnteredSecret(config.demoSecret);
    setError("");
  }

  return (
    <>
      <WaterRippleBackground accent={config.accent} />

      <div className="relative z-10 mx-auto my-8 max-w-lg">
        <div className={`overflow-hidden rounded-3xl border shadow-2xl backdrop-blur-2xl ${theme.card}`}>
          <div className={`bg-gradient-to-r px-7 py-6 ${theme.header}`}>
            <span className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.pill}`}>
              {config.badge}
            </span>
            <h1 className="mt-2.5 text-2xl font-black tracking-tight text-white">
              {config.title}
            </h1>
            <p className="mt-1 text-xs opacity-85">{config.subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4 p-7">
            {session && session.role !== requiredRole && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100">
                <p className="font-semibold">
                  Currently signed in as <strong>{session.displayName}</strong> ({session.role}).
                </p>
                <p className="mt-0.5 opacity-85">
                  Strict Role Separation: Sign in with <strong>{requiredRole.toUpperCase()}</strong> credentials to unlock this portal.
                </p>
                <button
                  type="button"
                  onClick={() => clearSession()}
                  className="mt-2 font-bold text-amber-300 underline"
                >
                  Clear previous session
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 p-3 text-xs font-semibold text-rose-200">
                ⚠ {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-300">
                {config.idLabel}
              </label>
              <input
                type="text"
                name="uyircare_portal_id"
                autoComplete="off"
                value={enteredId}
                onChange={(e) => setEnteredId(e.target.value)}
                placeholder={isAdmin ? "Enter internal operator ID" : config.demoId}
                className={`mt-1.5 w-full rounded-xl border px-4 py-2.5 text-sm font-semibold focus:outline-none ${theme.input}`}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-300">
                {config.secretLabel}
              </label>
              <input
                type="password"
                name="uyircare_portal_secret"
                autoComplete="new-password"
                value={enteredSecret}
                onChange={(e) => setEnteredSecret(e.target.value)}
                placeholder="Enter passcode"
                className={`mt-1.5 w-full rounded-xl border px-4 py-2.5 text-sm font-semibold focus:outline-none ${theme.input}`}
              />
            </div>

            <button
              type="submit"
              className={`w-full rounded-xl py-3 text-sm font-black shadow-lg transition hover:brightness-110 ${theme.button}`}
            >
              Sign In to {config.title.replace(" Login", "")} →
            </button>

            {!isAdmin ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs">
                  <button
                    type="button"
                    onClick={handleAutoFill}
                    className="rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 font-bold text-slate-200 transition hover:bg-white/15"
                  >
                    ⚡ Auto-Fill Demo Credentials
                  </button>
                  <Link href="/login" className="font-bold text-slate-300 hover:text-white hover:underline">
                    Switch Portal Role →
                  </Link>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/35 p-3 font-mono text-[11px] text-slate-300">
                  Demo ID: <strong className="text-white">{config.demoId}</strong> | Passcode:{" "}
                  <strong className="text-white">{config.demoSecret}</strong>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-between rounded-xl border border-indigo-400/20 bg-indigo-950/50 p-3 text-[11px] text-indigo-200/85">
                <span>🔒 Unlisted Internal Console — Credentials are not publicly displayed.</span>
                <Link href="/" className="ml-2 shrink-0 font-bold text-indigo-300 hover:underline">
                  Exit →
                </Link>
              </div>
            )}
          </form>
        </div>
      </div>
    </>
  );
}
