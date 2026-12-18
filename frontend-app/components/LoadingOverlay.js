import { useEffect, useState } from "react";
import { useRouter } from "next/router";

export default function LoadingOverlay() {
  const router = useRouter();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    // Initial sleek intro pulse
    const initTimer = setTimeout(() => setVisible(false), 750);

    const handleStart = () => setVisible(true);
    const handleDone = () => setTimeout(() => setVisible(false), 320);

    router.events.on("routeChangeStart", handleStart);
    router.events.on("routeChangeComplete", handleDone);
    router.events.on("routeChangeError", handleDone);

    return () => {
      clearTimeout(initTimer);
      router.events.off("routeChangeStart", handleStart);
      router.events.off("routeChangeComplete", handleDone);
      router.events.off("routeChangeError", handleDone);
    };
  }, [router]);

  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950/70 backdrop-blur-md transition-opacity duration-300">
      <div className="relative flex flex-col items-center rounded-3xl border border-emerald-400/30 bg-slate-900/90 px-10 py-8 shadow-2xl">
        {/* Glowing Double Spinner Ring */}
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-500/20" />
          <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-emerald-400 border-r-teal-300" />
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-xl font-black text-white shadow-lg shadow-emerald-500/30">
            U
          </span>
        </div>

        {/* Animated Healthcare ECG Heartbeat Line */}
        <svg viewBox="0 0 220 48" className="mt-5 h-10 w-48">
          <path
            d="M0 26 L55 26 L68 26 L78 8 L90 42 L102 14 L112 30 L124 26 L220 26"
            fill="none"
            stroke="#34d399"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-ecg"
          />
        </svg>

        <p className="mt-2 text-sm font-bold tracking-wider text-white">
          UYIRCARE PROTOCOL
        </p>
        <p className="mt-1 text-xs font-medium text-emerald-300/90">
          Syncing AramTrust DeFi Vault...
        </p>
      </div>
    </div>
  );
}
