import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { getReadContracts } from "@/utils/web3";

export default function LiveMarketBanner() {
  const router = useRouter();
  const [rateInfo, setRateInfo] = useState({
    usdToInr: 85.0,
    live: false,
    source: "Syncing Live FX...",
  });
  const [blockNumber, setBlockNumber] = useState(null);
  const [clockText, setClockText] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const isDarkRoute =
    router.pathname === "/corporate-vault" || router.pathname === "/admin-console" || router.pathname === "/login";

  async function loadFxRate(force = false) {
    try {
      setRefreshing(true);
      const res = await fetch(`/api/live-rates${force ? "?refresh=1" : ""}`);
      const data = await res.json();
      if (data?.ok) {
        setRateInfo({
          usdToInr: data.usdToInr,
          live: data.live,
          source: data.source,
        });
        if (typeof window !== "undefined") {
          window.__UYIRCARE_USD_INR = data.usdToInr;
          window.dispatchEvent(
            new CustomEvent("uyircare-rate-change", { detail: data.usdToInr })
          );
        }
      }
    } catch {
      // Keep last known rate
    } finally {
      setRefreshing(false);
    }
  }

  async function loadBlock() {
    try {
      const { vault } = getReadContracts();
      const num = await vault.runner.provider.getBlockNumber();
      setBlockNumber(num);
    } catch {
      setBlockNumber(null);
    }
  }

  useEffect(() => {
    loadFxRate(false);
    loadBlock();

    const blockTimer = setInterval(loadBlock, 5000);
    const fxTimer = setInterval(() => loadFxRate(false), 10 * 60 * 1000);

    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      );
    };
    updateClock();
    const clockTimer = setInterval(updateClock, 1000);

    return () => {
      clearInterval(blockTimer);
      clearInterval(fxTimer);
      clearInterval(clockTimer);
    };
  }, []);

  return (
    <div
      className={`relative z-40 border-b text-[11px] font-semibold transition-colors ${
        isDarkRoute
          ? "border-amber-400/15 bg-[#070d18]/90 text-slate-300"
          : "border-amber-200/60 bg-amber-50/80 text-stone-700"
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-extrabold">
            <span
              className={`h-2 w-2 rounded-full ${
                rateInfo.live ? "animate-pulse bg-emerald-500" : "bg-amber-500"
              }`}
            />
            <span className={isDarkRoute ? "text-emerald-300" : "text-emerald-800"}>
              {rateInfo.live ? "LIVE FX ORACLE" : "ORACLE FALLBACK"}
            </span>
          </span>

          <span className="font-mono font-bold">
            1 mUSDC (USD) ={" "}
            <strong className={isDarkRoute ? "text-amber-300" : "text-[#9c4221]"}>
              ₹{Number(rateInfo.usdToInr).toFixed(2)} INR
            </strong>
          </span>

          <span className="hidden opacity-75 md:inline">• {rateInfo.source}</span>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono">
          <span>
            Chain:{" "}
            {blockNumber !== null ? (
              <strong className={isDarkRoute ? "text-cyan-300" : "text-teal-800"}>
                Block #{blockNumber}
              </strong>
            ) : (
              <strong className="text-rose-500">Node Offline</strong>
            )}
          </span>

          {clockText && (
            <span className="hidden sm:inline opacity-85">🕒 {clockText} IST</span>
          )}

          <button
            type="button"
            onClick={() => {
              loadFxRate(true);
              loadBlock();
            }}
            disabled={refreshing}
            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
              isDarkRoute
                ? "border-amber-400/30 text-amber-200 hover:bg-amber-400/15"
                : "border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
            }`}
          >
            {refreshing ? "Syncing..." : "↻ Live Sync"}
          </button>
        </div>
      </div>
    </div>
  );
}
