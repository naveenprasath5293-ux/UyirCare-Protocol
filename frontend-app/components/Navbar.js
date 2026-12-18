import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { getSession, clearSession } from "@/utils/authSession";

const PUBLIC_NAV_ITEMS = [
  { href: "/", label: "Overview" },
  { href: "/corporate-vault", label: "Donor Vault" },
  { href: "/hospital-dashboard", label: "Medical Portal" },
  { href: "/patient-portal", label: "Patient Sanctuary" },
];

export default function Navbar() {
  const router = useRouter();
  const [session, setSession] = useState(null);
  const logoClicksRef = useRef(0);
  const clickTimerRef = useRef(null);

  const isDarkRoute =
    router.pathname === "/corporate-vault" || router.pathname === "/admin-console" || router.pathname === "/login";

  useEffect(() => {
    const sync = () => setSession(getSession());
    sync();
    window.addEventListener("uyircare-auth-change", sync);
    return () => window.removeEventListener("uyircare-auth-change", sync);
  }, []);

  // Hidden Keyboard Shortcut: Ctrl + Shift + A -> Internal Admin Console
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        router.push("/admin-console");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [router]);

  function handleLogoClick(e) {
    logoClicksRef.current += 1;
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);

    if (logoClicksRef.current >= 5) {
      e.preventDefault();
      logoClicksRef.current = 0;
      router.push("/admin-console");
      return;
    }

    clickTimerRef.current = setTimeout(() => {
      logoClicksRef.current = 0;
    }, 1500);
  }

  function handleLogout() {
    clearSession();
    setSession(null);
    router.push("/login");
  }

  const navItems =
    session?.role === "admin"
      ? [...PUBLIC_NAV_ITEMS, { href: "/admin-console", label: "Admin Console" }]
      : PUBLIC_NAV_ITEMS;

  return (
    <header
      className={`sticky top-0 z-50 border-b backdrop-blur-xl transition-colors duration-300 ${
        isDarkRoute
          ? "border-amber-400/20 bg-[#0b1322]/90 text-amber-50"
          : "border-amber-200/70 bg-white/85 text-slate-900"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          onClick={handleLogoClick}
          title="UyirCare Protocol"
          className="flex select-none items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#c85a32] to-[#d97706] text-base font-black text-white shadow-md">
            U
          </div>
          <div>
            <p className="text-sm font-black leading-tight tracking-tight">UyirCare</p>
            <p
              className={`text-[10px] font-bold uppercase tracking-wider ${
                isDarkRoute ? "text-amber-300/80" : "text-[#9c4221]"
              }`}
            >
              AramTrust Protocol
            </p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-1.5">
          {navItems.map((item) => {
            const active = router.pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? isDarkRoute
                      ? "bg-amber-400 text-slate-950 shadow"
                      : "bg-gradient-to-r from-[#c85a32] to-[#d97742] text-white shadow"
                    : isDarkRoute
                    ? "text-slate-200 hover:bg-white/10"
                    : "text-stone-700 hover:bg-amber-100/70"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {session ? (
            <>
              <span
                className={`hidden rounded-full px-3 py-1 text-[11px] font-bold sm:inline-block ${
                  isDarkRoute
                    ? "border border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                    : "border border-emerald-200 bg-emerald-50 text-emerald-800"
                }`}
              >
                ● {session.role.toUpperCase()}
              </span>
              <button
                onClick={handleLogout}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  isDarkRoute
                    ? "border-rose-400/40 text-rose-200 hover:bg-rose-500/20"
                    : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                }`}
              >
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                isDarkRoute
                  ? "border border-amber-400/40 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
                  : "border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
              }`}
            >
              Portal Login →
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
