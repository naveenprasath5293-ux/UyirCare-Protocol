import { useEffect, useState } from "react";
import Link from "next/link";
import { getReadContracts, formatUSDC, shortenAddress } from "@/utils/web3";
import DetailModal from "@/components/DetailModal";

export default function Home() {
  const [stats, setStats] = useState({
    totalPrincipal: 0n,
    availableYield: 0n,
    totalYieldGenerated: 0n,
    totalBillsSettled: 0n,
    investorCount: 0,
    billCount: 0,
  });
  const [resilience, setResilience] = useState({
    healingPool: 0n,
    fearReserve: 0n,
    devMaintenance: 0n,
    taxEscrow: 0n,
    fearReserveCap: 0n,
    taxEscrowBps: 0,
    bearMarketMode: false,
    emergencyDepegMode: false,
    lastUsdcPrice8Dec: 100_000_000,
  });
  const [addresses, setAddresses] = useState(null);
  const [recentBills, setRecentBills] = useState([]);
  const [selectedContract, setSelectedContract] = useState(null);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadOverview() {
    try {
      setLoading(true);
      setError("");
      setErrorDetail("");
      const { vault, core, addresses: addrs } = getReadContracts();
      setAddresses(addrs);

      const [
        principal,
        availYield,
        totalYield,
        billsSettled,
        invCount,
        totalBills,
        allBills,
      ] = await Promise.all([
        vault.totalPrincipal(),
        vault.getAvailableYield(),
        vault.totalYieldGenerated(),
        vault.totalBillsSettled(),
        vault.getInvestorCount(),
        core.getTotalBills(),
        core.getAllBills(),
      ]);

      setStats({
        totalPrincipal: principal,
        availableYield: availYield,
        totalYieldGenerated: totalYield,
        totalBillsSettled: billsSettled,
        investorCount: Number(invCount),
        billCount: Number(totalBills),
      });

      // Load AramTrustVault v2 60/35/5 Resilience Summary safely
      try {
        const [summary, taxBps] = await Promise.all([
          vault.getResilienceSummary(),
          vault.taxEscrowBps(),
        ]);
        setResilience({
          healingPool: summary._healingPool ?? summary[1] ?? availYield,
          fearReserve: summary._fearReserve ?? summary[2] ?? 0n,
          devMaintenance: summary._devMaintenance ?? summary[3] ?? 0n,
          taxEscrow: summary._taxEscrow ?? summary[4] ?? 0n,
          fearReserveCap: summary._fearReserveCap ?? summary[5] ?? 0n,
          bearMarketMode: Boolean(summary._bearMarketMode ?? summary[6]),
          emergencyDepegMode: Boolean(summary._emergencyDepegMode ?? summary[7]),
          lastUsdcPrice8Dec: Number(summary._lastUsdcPrice8Dec ?? summary[8] ?? 100_000_000),
          taxEscrowBps: Number(taxBps || 0),
        });
      } catch {
        setResilience((prev) => ({ ...prev, healingPool: availYield }));
      }

      setRecentBills(
        Array.from(allBills)
          .slice(-3)
          .reverse()
          .map((b) => ({
            id: Number(b.billId),
            patientId: b.patientId,
            treatment: b.treatmentDetails,
            amount: b.amount,
          }))
      );
    } catch (err) {
      console.warn("UyirCare Blockchain Offline:", err?.message || err);
      const code = err?.code ? `[${err.code}] ` : "";
      const rawMsg =
        err?.shortMessage || err?.reason || err?.message || String(err);

      setError(
        "லோக்கல் பிளாக்செயின் (Hardhat Node) இணைக்கப்படவில்லை அல்லது கான்ட்ராக்ட் டேட்டாவைப் படிக்க முடியவில்லை."
      );
      setErrorDetail(`${code}${rawMsg}`);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  const capNum = Number(resilience.fearReserveCap) / 1e6;
  const reserveNum = Number(resilience.fearReserve) / 1e6;
  const reserveFillPct =
    capNum > 0 ? Math.min(100, Math.round((reserveNum / capNum) * 100)) : 0;
  const usdcPriceFormatted = (resilience.lastUsdcPrice8Dec / 1e8).toFixed(3);

  const contractCards = addresses
    ? [
        {
          name: "MockUSDC (ERC-20)",
          address: addresses.MockUSDC,
          badge: "6-Decimal Test Stablecoin",
          summary:
            "Simulates institutional USDC liquidity and deterministic DeFi yield minting for instant Viva demonstrations.",
          guarantees: [
            "OpenZeppelin ERC-20 standard compliance",
            "6-decimal precision matching real USDC",
            "Zero real-money risk on local test network",
          ],
        },
        {
          name: "AramTrustVault (v2)",
          address: addresses.AramTrustVault,
          badge: "Zero-Loss Resilient DeFi Vault",
          summary:
            "Locks corporate CSR deposits with 100% principal protection while splitting monthly DeFi yield across 60% Medical Healing, 35% Fear-Market Reserve, and 5% Dev & Maintenance.",
          guarantees: [
            "100% Zero-Loss Principal withdrawable anytime — even during De-Peg Pause",
            "Automated 60/35/5 split with Reserve Cap overflow (up to 95% Healing) & 0% extra bill fee",
            "ReentrancyGuard + De-Peg Circuit Breaker (<$0.985) & Tax-First Dual-Rail Escrow",
          ],
        },
        {
          name: "UyirCareCore",
          address: addresses.UyirCareCore,
          badge: "Clinical Registry & Settlement Engine",
          summary:
            "Manages rural ABHA demo patient records, hospital whitelisting, and tamper-proof medical bill settlements.",
          guarantees: [
            "Blocks all claims from unverified/fake hospital wallets",
            "Stores immutable IPFS report & receipt hashes",
            "Zero crypto wallet or gas fee required for patients",
          ],
        },
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* Warm Sunrise Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#8c2f1b] via-[#c85a32] to-[#d9822b] p-8 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-orange-200/15 blur-3xl" />

        <div className="relative z-10 max-w-3xl space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-200/35 bg-white/15 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-amber-50 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-amber-300" />
            Lossless DeFi Healthcare Protocol • Live Ecosystem
          </span>
          <h1 className="text-3xl font-black tracking-tight sm:text-5xl">
            UyirCare &amp; AramTrust Vault
          </h1>
          <p className="text-sm leading-relaxed text-amber-50/95 sm:text-base">
            Where corporate generosity never depletes and every rural patient receives
            dignified, zero-cost care. Donor principal stays <strong>100% protected</strong>,
            while automated DeFi yield settles verified hospital bills in real time.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/corporate-vault"
              className="rounded-xl bg-[#111c32] px-5 py-2.5 text-sm font-bold text-amber-200 shadow-lg transition hover:-translate-y-0.5 hover:bg-[#1a2947]"
            >
              Confidential Donor Vault →
            </Link>
            <Link
              href="/hospital-dashboard"
              className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#8c2f1b] shadow-md transition hover:-translate-y-0.5 hover:bg-amber-50"
            >
              Open Medical Portal
            </Link>
            <Link
              href="/patient-portal"
              className="rounded-xl border border-white/45 bg-white/15 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/25"
            >
              Patient Care Sanctuary
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm">
          <p className="font-medium">
            <strong>Connection Notice:</strong> {error}
          </p>
          {errorDetail && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/90 p-3 font-mono text-xs text-rose-900">
              <p className="font-bold uppercase tracking-wide text-rose-700">
                Technical Error Detail:
              </p>
              <p className="mt-1 break-all">{errorDetail}</p>
            </div>
          )}
        </div>
      )}

      {/* Live On-Chain Ecosystem Metrics */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold text-[#2c1e16]">
              Live On-Chain Vault Metrics
            </h2>
            <p className="text-xs text-stone-600">
              Real-time state fetched directly from local Ethereum Hardhat smart contracts
            </p>
          </div>
          <button
            onClick={loadOverview}
            className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-900 shadow-sm hover:bg-amber-50"
          >
            {loading ? "Syncing..." : "↻ Refresh Live Chain"}
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
              Protected CSR Principal
            </p>
            <p className="mt-2 text-2xl font-black text-[#2c1e16]">
              {formatUSDC(stats.totalPrincipal)}{" "}
              <span className="text-xs font-bold text-amber-700">mUSDC</span>
            </p>
            <p className="mt-1.5 text-xs font-semibold text-amber-800">
              {stats.investorCount} Verified Corporate Endowment(s)
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
              Available Healing Pool (60%)
            </p>
            <p className="mt-2 text-2xl font-black text-emerald-700">
              {formatUSDC(stats.availableYield)}{" "}
              <span className="text-xs font-bold text-emerald-600">mUSDC</span>
            </p>
            <p className="mt-1.5 text-xs font-semibold text-stone-500">
              Ready 24×7 for instant hospital payouts
            </p>
          </div>

          <div className="rounded-2xl border border-orange-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
              Total Yield Generated
            </p>
            <p className="mt-2 text-2xl font-black text-[#c85a32]">
              {formatUSDC(stats.totalYieldGenerated)}{" "}
              <span className="text-xs font-bold text-orange-600">mUSDC</span>
            </p>
            <p className="mt-1.5 text-xs font-semibold text-stone-500">
              Split 60% Healing / 35% Reserve / 5% Dev
            </p>
          </div>

          <div className="rounded-2xl border border-teal-200/80 bg-white p-5 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
              Hospital Bills Settled
            </p>
            <p className="mt-2 text-2xl font-black text-teal-800">
              {formatUSDC(stats.totalBillsSettled)}{" "}
              <span className="text-xs font-bold text-teal-600">mUSDC</span>
            </p>
            <p className="mt-1.5 text-xs font-semibold text-teal-700">
              {stats.billCount} Patient Treatment(s) Funded (₹0 Co-Pay)
            </p>
          </div>
        </div>

        {/* Live 60/35/5 Resilience & Full Audit Reconciliation Strip */}
        <div className="rounded-2xl border border-amber-200/80 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 pb-3">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#8c2f1b]">
                On-Chain 60 / 35 / 5 Resilience Allocation (100% Yield Accounted)
              </h3>
              <p className="text-[11px] text-stone-500">
                Total Yield ({formatUSDC(stats.totalYieldGenerated)}) = Settled Bills (
                {formatUSDC(stats.totalBillsSettled)}) + Healing Pool (
                {formatUSDC(resilience.healingPool)}) + Fear Reserve (
                {formatUSDC(resilience.fearReserve)}) + Dev (
                {formatUSDC(resilience.devMaintenance)})
                {resilience.taxEscrow > 0n
                  ? ` + Tax Escrow (${formatUSDC(resilience.taxEscrow)})`
                  : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {resilience.bearMarketMode && (
                <span className="rounded-full bg-orange-100 px-2.5 py-1 text-[11px] font-extrabold text-orange-900">
                  🐻 Bear Mode (95% Healing)
                </span>
              )}
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                  resilience.emergencyDepegMode
                    ? "bg-rose-100 text-rose-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                USDC Oracle: ${usdcPriceFormatted} •{" "}
                {resilience.emergencyDepegMode ? "DE-PEG PAUSED" : "HEALTHY"}
              </span>
            </div>
          </div>

          <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-amber-900">
                <span>35% Fear-Market Reserve</span>
                <span>{capNum > 0 ? `${reserveFillPct}% Cap` : "Active"}</span>
              </div>
              <p className="mt-1 text-lg font-black text-amber-950">
                {formatUSDC(resilience.fearReserve)}{" "}
                <span className="text-xs font-bold text-amber-700">mUSDC</span>
              </p>
              <p className="text-[11px] text-stone-600">
                Saved for bear-market APY drops (Cap: {formatUSDC(resilience.fearReserveCap)} mUSDC)
              </p>
            </div>

            <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-indigo-900">
                <span>5% Dev &amp; Maintenance</span>
                <span>Single CSR Cap</span>
              </div>
              <p className="mt-1 text-lg font-black text-indigo-950">
                {formatUSDC(resilience.devMaintenance)}{" "}
                <span className="text-xs font-bold text-indigo-700">mUSDC</span>
              </p>
              <p className="text-[11px] text-stone-600">
                0% extra hospital bill fee (no double-charging)
              </p>
            </div>

            <div className="rounded-xl border border-cyan-200/70 bg-cyan-50/60 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase text-cyan-900">
                <span>Tax-First Escrow Rail</span>
                <span>{resilience.taxEscrowBps / 100}% Rate</span>
              </div>
              <p className="mt-1 text-lg font-black text-cyan-950">
                {formatUSDC(resilience.taxEscrow)}{" "}
                <span className="text-xs font-bold text-cyan-700">mUSDC</span>
              </p>
              <p className="text-[11px] text-stone-600">
                {resilience.taxEscrowBps > 0
                  ? "Global USDC VDA + FIU-IND Off-Ramp Escrow"
                  : "Domestic INR 12A / 0% Crypto Tax Demo"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Verified Impact Strip */}
      {recentBills.length > 0 && (
        <section className="rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#8c2f1b]">
              Latest Treatments Funded by AramTrust Yield
            </h3>
            <Link
              href="/patient-portal"
              className="text-xs font-bold text-[#c85a32] hover:underline"
            >
              View Full Public Audit →
            </Link>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {recentBills.map((b) => (
              <div
                key={b.id}
                className="rounded-xl border border-orange-100 bg-orange-50/60 p-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-[#9c4221]">
                    {b.patientId}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                    {formatUSDC(b.amount)} mUSDC
                  </span>
                </div>
                <p className="mt-2 text-xs font-semibold text-stone-800">
                  {b.treatment}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Clickable Deployed Smart Contracts (Opens Center Pop-Up Modal) */}
      {contractCards.length > 0 && (
        <section className="rounded-2xl border border-amber-200/80 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#2c1e16]">
              Verified Smart Contract Architecture (Click Any Card to Inspect)
            </h3>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
              Solidity 0.8.34
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {contractCards.map((c) => (
              <button
                type="button"
                key={c.name}
                onClick={() => setSelectedContract(c)}
                className="group rounded-2xl border border-amber-200/80 bg-[#fffaf3] p-4 text-left transition hover:-translate-y-1 hover:border-[#c85a32] hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-[#8c2f1b]">{c.name}</p>
                  <span className="text-[11px] font-bold text-amber-700 group-hover:translate-x-0.5">
                    Inspect ↗
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-xs font-semibold text-stone-700">
                  {shortenAddress(c.address)}
                </p>
                <p className="mt-2 text-[11px] text-stone-500">{c.badge}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Center Pop-up Modal for Smart Contract Details */}
      <DetailModal
        open={Boolean(selectedContract)}
        onClose={() => setSelectedContract(null)}
        title={selectedContract?.name}
        subtitle={selectedContract?.badge}
        badge="On-Chain Verified Contract"
        accent="warm"
      >
        {selectedContract && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl bg-amber-50 p-4">
              <p className="text-xs font-bold uppercase text-amber-900">
                Deployed Contract Address
              </p>
              <p className="mt-1 break-all font-mono text-xs font-bold text-stone-800">
                {selectedContract.address}
              </p>
            </div>
            <p className="leading-relaxed text-stone-700">
              {selectedContract.summary}
            </p>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-stone-500">
                Security &amp; Protocol Guarantees
              </p>
              <ul className="mt-2 space-y-2">
                {selectedContract.guarantees.map((g, i) => (
                  <li
                    key={i}
                    className="flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-xs font-semibold text-stone-800"
                  >
                    <span className="text-emerald-600">✔</span>
                    <span>{g}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </DetailModal>
    </div>
  );
}