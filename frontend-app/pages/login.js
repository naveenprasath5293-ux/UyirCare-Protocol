import { useState } from "react";
import { useRouter } from "next/router";
import WaterRippleBackground from "@/components/WaterRippleBackground";
import {
  ROLE_CONFIG,
  saveSession,
  verifyRoleCredentials,
} from "@/utils/authSession";

const ROLES_LIST = ["donor", "doctor", "patient"];

const ROLE_GLOW = {
  donor: {
    tabActive: "border-amber-400/70 bg-amber-400/15 text-amber-200 shadow-lg shadow-amber-500/10",
    badge: "border-amber-400/35 bg-amber-400/15 text-amber-200",
    button: "from-amber-500 to-yellow-500 text-slate-950",
    focus: "focus:border-amber-400/70",
  },
  doctor: {
    tabActive: "border-teal-400/70 bg-teal-400/15 text-teal-200 shadow-lg shadow-teal-500/10",
    badge: "border-teal-400/35 bg-teal-400/15 text-teal-200",
    button: "from-teal-500 to-cyan-500 text-slate-950",
    focus: "focus:border-teal-400/70",
  },
  patient: {
    tabActive: "border-orange-400/70 bg-orange-400/15 text-orange-200 shadow-lg shadow-orange-500/10",
    badge: "border-orange-400/35 bg-orange-400/15 text-orange-200",
    button: "from-orange-500 to-amber-500 text-slate-950",
    focus: "focus:border-orange-400/70",
  },
};

export default function LoginGateway() {
  const router = useRouter();
  const [activeRole, setActiveRole] = useState("doctor");
  const [enteredId, setEnteredId] = useState("");
  const [enteredSecret, setEnteredSecret] = useState("");
  const [error, setError] = useState("");

  const cfg = ROLE_CONFIG[activeRole];
  const glow = ROLE_GLOW[activeRole] || ROLE_GLOW.donor;

  function handleRoleChange(role) {
    setActiveRole(role);
    setEnteredId("");
    setEnteredSecret("");
    setError("");
  }

  function handleLogin(e) {
    e.preventDefault();
    setError("");
    const res = verifyRoleCredentials(activeRole, enteredId, enteredSecret);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    saveSession(res.session);
    router.push(cfg.route);
  }

  return (
    <>
      <WaterRippleBackground accent={activeRole} />

      <div className="relative z-10 mx-auto max-w-3xl space-y-6 py-6">
        <div className="text-center">
          <span className="inline-block rounded-full border border-white/15 bg-white/10 px-4 py-1 text-[11px] font-extrabold uppercase tracking-widest text-amber-200 backdrop-blur-md">
            UyirCare • Role-Based Portal Gateway
          </span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-white drop-shadow sm:text-4xl">
            Select Your UyirCare Portal
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            Authorized access for Corporate Donors, Verified Hospitals &amp; Rural Patients
          </p>
        </div>

        {/* Role Selector Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {ROLES_LIST.map((r) => {
            const selected = activeRole === r;
            const itemGlow = ROLE_GLOW[r];
            return (
              <button
                type="button"
                key={r}
                onClick={() => handleRoleChange(r)}
                className={`rounded-2xl border p-4 text-left backdrop-blur-xl transition ${
                  selected
                    ? itemGlow.tabActive
                    : "border-white/10 bg-[#0b1220]/65 text-slate-300 hover:border-white/25 hover:bg-[#111b2e]/80"
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-75">
                  Client Portal
                </p>
                <p className="mt-1 text-sm font-black capitalize">{r} Portal</p>
              </button>
            );
          })}
        </div>

        {/* Frosted Glass Login Form */}
        <form
          onSubmit={handleLogin}
          autoComplete="off"
          className="space-y-5 rounded-3xl border border-white/15 bg-[#090f1c]/75 p-7 text-slate-100 shadow-2xl backdrop-blur-2xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-xl font-extrabold text-white">{cfg.title}</h2>
              <p className="text-xs text-slate-300/85">{cfg.subtitle}</p>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-bold ${glow.badge}`}
            >
              {cfg.badge}
            </span>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-400/45 bg-rose-500/15 p-3 text-xs font-bold text-rose-200">
              ⚠ {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-300">
                {cfg.idLabel}
              </label>
              <input
                type="text"
                autoComplete="off"
                value={enteredId}
                onChange={(e) => setEnteredId(e.target.value)}
                placeholder={cfg.demoId}
                className={`mt-1.5 w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 py-2.5 text-sm font-semibold text-white placeholder-slate-500 focus:outline-none ${glow.focus}`}
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-300">
                {cfg.secretLabel}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={enteredSecret}
                onChange={(e) => setEnteredSecret(e.target.value)}
                placeholder="Enter passcode"
                className={`mt-1.5 w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 py-2.5 text-sm font-semibold text-white placeholder-slate-500 focus:outline-none ${glow.focus}`}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setEnteredId(cfg.demoId);
                setEnteredSecret(cfg.demoSecret);
                setError("");
              }}
              className="rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-white/15"
            >
              ⚡ Auto-Fill Demo Credentials
            </button>

            <button
              type="submit"
              className={`rounded-xl bg-gradient-to-r px-6 py-2.5 text-sm font-black shadow-lg transition hover:brightness-110 ${glow.button}`}
            >
              Authenticate &amp; Open Portal →
            </button>
          </div>

          <p className="rounded-xl border border-white/10 bg-black/35 p-3 font-mono text-xs text-slate-300">
            Demo ID: <strong className="text-white">{cfg.demoId}</strong> • Passcode:{" "}
            <strong className="text-white">{cfg.demoSecret}</strong>
          </p>
        </form>
      </div>
    </>
  );
}
