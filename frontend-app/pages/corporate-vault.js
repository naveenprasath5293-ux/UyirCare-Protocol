import { useEffect, useRef, useState } from "react";
import {
  getReadContracts,
  getWriteContracts,
  formatUSDC,
  parseUSDC,
  shortenAddress,
} from "@/utils/web3";
import DetailModal from "@/components/DetailModal";
import FloatingCommandDock, { SmoothPanel } from "@/components/FloatingCommandDock";

const INVESTOR_WALLETS = [
  { label: "Vault Account #0 — Tata Demo CSR Trust (10,000 mUSDC)", index: 0 },
  { label: "Vault Account #2 — Zoho Rural Care Fund (50,000 mUSDC)", index: 2 },
  { label: "Vault Account #4 — L&T Health Endowment (25,000 mUSDC)", index: 4 },
];

const TAB_ORDER = ["endowment", "custody", "impact", "logs"];

export default function CorporateVault() {
  const [selectedWalletIndex, setSelectedWalletIndex] = useState(2);
  const [investorName, setInvestorName] = useState("External Demo Corp");
  const [depositAmount, setDepositAmount] = useState("78000");

  // Direction-aware iOS Floating Dock State
  const [tabState, setTabState] = useState({ id: "endowment", dir: 1 });
  const activeTab = tabState.id;
  const tabDirection = tabState.dir;
  const workspaceRef = useRef(null);

  function switchTab(nextId) {
    setTabState((prev) => {
      if (prev.id === nextId) return prev;
      const prevIdx = TAB_ORDER.indexOf(prev.id);
      const nextIdx = TAB_ORDER.indexOf(nextId);
      return { id: nextId, dir: nextIdx >= prevIdx ? 1 : -1 };
    });
  }

  const [apyPercent, setApyPercent] = useState("8");
  const [monthsCount, setMonthsCount] = useState("1");

  const [totalPrincipal, setTotalPrincipal] = useState(0n);
  const [availableYield, setAvailableYield] = useState(0n);
  const [totalBillsSettled, setTotalBillsSettled] = useState(0n);
  const [investors, setInvestors] = useState([]);
  const [yieldLogs, setYieldLogs] = useState([]);
  const [impactBills, setImpactBills] = useState([]);

  // AramTrustVault v2 Resilience State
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

  const [activeModal, setActiveModal] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadVaultData() {
    try {
      const { vault, core } = getReadContracts();
      const [principal, availYield, settled, invList, logs, bills] =
        await Promise.all([
          vault.totalPrincipal(),
          vault.getAvailableYield(),
          vault.totalBillsSettled(),
          vault.getAllInvestors(),
          vault.getAllYieldLogs(),
          core.getAllBills(),
        ]);

      setTotalPrincipal(principal);
      setAvailableYield(availYield);
      setTotalBillsSettled(settled);

      // Load v2 60/35/5 Resilience Summary safely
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

      setInvestors(
        invList.map((r) => ({
          id: Number(r.investorId),
          name: r.investorName,
          wallet: r.wallet,
          principal: r.principalAmount,
          depositedAt: Number(r.depositedAt),
          withdrawn: r.withdrawn,
        }))
      );
      setYieldLogs(
        logs.map((l) => ({
          id: Number(l.logId),
          principalBase: l.principalBase,
          apyBps: Number(l.apyBps),
          months: Number(l.monthsCount),
          yieldAmount: l.yieldAmount,
          timestamp: Number(l.timestamp),
        }))
      );
      setImpactBills(
        bills.map((b) => ({
          id: Number(b.billId),
          patientId: b.patientId,
          hospital: b.hospital,
          treatment: b.treatmentDetails,
          amount: b.amount,
          cid: b.billIpfsCid,
        }))
      );
    } catch (err) {
      setErrorMsg("Unable to connect to Hardhat local node (http://127.0.0.1:8545).");
    }
  }

  useEffect(() => {
    loadVaultData();
  }, []);

  const principalNum = Number(totalPrincipal) / 1e6;
  const previewGrossYield =
    principalNum > 0 && Number(apyPercent) > 0 && Number(monthsCount) > 0
      ? (principalNum * Number(apyPercent) * Number(monthsCount)) / (100 * 12)
      : 0;

  const previewTax = previewGrossYield * (resilience.taxEscrowBps / 10000);
  const previewNet = previewGrossYield - previewTax;
  const previewDev = previewNet * 0.05;
  const previewReserveRaw = resilience.bearMarketMode ? 0 : previewNet * 0.35;
  const capNum = Number(resilience.fearReserveCap) / 1e6;
  const reserveNum = Number(resilience.fearReserve) / 1e6;
  const previewReserve =
    capNum > 0
      ? Math.max(0, Math.min(previewReserveRaw, capNum - reserveNum))
      : previewReserveRaw;
  const previewHealing = Math.max(0, previewNet - previewDev - previewReserve);

  const reserveFillPct =
    capNum > 0 ? Math.min(100, Math.round((reserveNum / capNum) * 100)) : 0;
  const usdcPriceFormatted = (resilience.lastUsdcPrice8Dec / 1e8).toFixed(3);

  async function handleDeposit(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    if (!investorName.trim() || !depositAmount || Number(depositAmount) <= 0) {
      setErrorMsg("Please enter a valid Investor Name and Deposit Amount.");
      return;
    }

    try {
      setBusy(true);
      const { mockUSDC, vault, signerAddress, addresses } =
        await getWriteContracts(selectedWalletIndex);
      const rawAmount = parseUSDC(depositAmount);

      setStatusMsg("Step 1/3: Minting Demo mUSDC tokens for investor wallet...");
      await (await mockUSDC.mintDemoTokens(signerAddress, rawAmount)).wait();

      setStatusMsg("Step 2/3: Approving AramTrustVault to lock principal...");
      await (await mockUSDC.approve(addresses.AramTrustVault, rawAmount)).wait();

      setStatusMsg("Step 3/3: Recording confidential endowment & locking principal...");
      await (await vault.depositCorporateFund(investorName.trim(), rawAmount)).wait();

      setStatusMsg(
        `Endowment Confirmed! ${investorName} deposited ${Number(depositAmount).toLocaleString()} mUSDC (100% Principal Protected).`
      );
      await loadVaultData();
    } catch (err) {
      setErrorMsg(err?.reason || err?.shortMessage || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateYield(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    const apyBps = Math.round(Number(apyPercent) * 100);
    const months = parseInt(monthsCount, 10);

    if (apyBps <= 0 || apyBps > 5000 || !months || months <= 0) {
      setErrorMsg("APY must be between 0.01% and 50%, and months must be >= 1.");
      return;
    }

    try {
      setBusy(true);
      const { vault } = await getWriteContracts(0);
      setStatusMsg(`Harvesting ${apyPercent}% APY yield for ${months} month(s) with 60/35/5 split...`);
      await (await vault.accrueSimulatedYield(apyBps, months)).wait();
      setStatusMsg(
        `Yield Harvested! +${previewGrossYield.toFixed(2)} mUSDC split automatically (+${previewHealing.toFixed(2)} Healing, +${previewReserve.toFixed(2)} Fear Reserve, +${previewDev.toFixed(2)} Dev). 100% Principal untouched.`
      );
      await loadVaultData();
    } catch (err) {
      setErrorMsg(err?.reason || err?.shortMessage || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdraw(record) {
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const { vault } = await getWriteContracts(selectedWalletIndex);
      setStatusMsg(`Returning 100% Principal to ${record.name}...`);
      await (await vault.withdrawFromDeposit(record.id, record.principal)).wait();
      setStatusMsg(
        `Zero-Loss Withdrawal Complete! ${formatUSDC(record.principal)} mUSDC returned in full to ${record.name}.`
      );
      setActiveModal(null);
      await loadVaultData();
    } catch (err) {
      setErrorMsg(
        `Smart Contract Vault Guard: ${err?.reason || err?.shortMessage || err.message} (Select the exact owner wallet above to withdraw.)`
      );
    } finally {
      setBusy(false);
    }
  }

  const vaultMenu = [
    {
      id: "endowment",
      step: "01",
      icon: "🏛️",
      label: "Deposit & APY",
      shortLabel: "Vault",
    },
    {
      id: "custody",
      step: "02",
      icon: "🔐",
      label: "Custody Ledger",
      shortLabel: "Custody",
      badge: investors.length,
    },
    {
      id: "impact",
      step: "03",
      icon: "💚",
      label: "Patient Impact",
      shortLabel: "Impact",
      badge: impactBills.length,
    },
    {
      id: "logs",
      step: "04",
      icon: "📈",
      label: "Yield History",
      shortLabel: "Yield",
      badge: yieldLogs.length,
    },
  ];

  const currentTabIndex = TAB_ORDER.indexOf(activeTab);
  const prevMenu = currentTabIndex > 0 ? vaultMenu[currentTabIndex - 1] : null;
  const nextMenu =
    currentTabIndex < vaultMenu.length - 1 ? vaultMenu[currentTabIndex + 1] : null;

  return (
    <div className="space-y-6 pb-28 text-amber-50">
      {/* Confidential Sovereign Header Banner */}
      <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#101c34]/95 via-[#152542]/90 to-[#0e2629]/95 p-7 shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Confidential CSR Custody • 60/35/5 Resilience Vault
              </span>
              {resilience.bearMarketMode && (
                <span className="rounded-full border border-orange-400/50 bg-orange-500/20 px-3 py-1 text-xs font-extrabold text-orange-200">
                  🐻 Bear Mode Active (95% Healing)
                </span>
              )}
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  resilience.emergencyDepegMode
                    ? "border border-rose-400/60 bg-rose-500/25 text-rose-200"
                    : "border border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                }`}
              >
                USDC Oracle: ${usdcPriceFormatted} •{" "}
                {resilience.emergencyDepegMode ? "DE-PEG PAUSED" : "HEALTHY"}
              </span>
            </div>
            <h1 className="text-3xl font-black tracking-tight text-amber-100">
              AramTrust Sovereign Donor Vault
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Your corporate capital never leaves cryptographic custody. Harvested yield is
              transparently split 60% Medical Healing, 35% Fear-Market Reserve, and 5% Dev &amp;
              Maintenance (zero double-fee).
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => switchTab("custody")}
              className="rounded-2xl border border-amber-400/30 bg-[#0b1322]/85 px-4 py-3 text-right transition hover:border-amber-300/70 hover:bg-[#0f1b30] cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase text-amber-300/80">
                Protected Principal
              </p>
              <p className="mt-1 text-lg font-black text-amber-100">
                {formatUSDC(totalPrincipal)}
              </p>
              <p className="text-[10px] text-amber-300/70">mUSDC • 100% Safe</p>
            </button>
            <button
              type="button"
              onClick={() => switchTab("logs")}
              className="rounded-2xl border border-emerald-400/35 bg-emerald-950/60 px-4 py-3 text-right transition hover:border-emerald-300/70 hover:bg-emerald-950/80 cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase text-emerald-300">
                60% Healing Pool
              </p>
              <p className="mt-1 text-lg font-black text-emerald-200">
                {formatUSDC(availableYield)}
              </p>
              <p className="text-[10px] text-emerald-300/80">mUSDC Ready 24×7</p>
            </button>
            <button
              type="button"
              onClick={() => switchTab("impact")}
              className="rounded-2xl border border-teal-400/30 bg-teal-950/60 px-4 py-3 text-right transition hover:border-teal-300/70 hover:bg-teal-950/80 cursor-pointer"
            >
              <p className="text-[11px] font-bold uppercase text-teal-200">
                Lives Impacted
              </p>
              <p className="mt-1 text-lg font-black text-white">
                {impactBills.length} Care
              </p>
              <p className="text-[10px] text-teal-300">
                {formatUSDC(totalBillsSettled)} mUSDC Paid
              </p>
            </button>
          </div>
        </div>

        {/* Live 60 / 35 / 5 & Tax-First Escrow Breakdown Strip */}
        <div className="mt-6 grid gap-3 border-t border-amber-400/20 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-emerald-400/25 bg-[#091521]/80 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase text-emerald-300">
              <span>Medical Healing Pool</span>
              <span>{resilience.bearMarketMode ? "95%" : "60%"}</span>
            </div>
            <p className="mt-1 text-base font-black text-white">
              {formatUSDC(resilience.healingPool)} mUSDC
            </p>
            <p className="text-[10px] text-slate-400">Active 24×7 hospital bill payout pool</p>
          </div>

          <div className="rounded-2xl border border-amber-400/30 bg-[#0d1629]/85 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase text-amber-300">
              <span>Fear-Market Reserve</span>
              <span>{resilience.bearMarketMode ? "0% (Bear)" : "35%"}</span>
            </div>
            <p className="mt-1 text-base font-black text-amber-200">
              {formatUSDC(resilience.fearReserve)} mUSDC
            </p>
            {capNum > 0 ? (
              <div className="mt-1.5">
                <div className="flex justify-between text-[10px] text-slate-300">
                  <span>Cap: {formatUSDC(resilience.fearReserveCap)}</span>
                  <span>{reserveFillPct}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all"
                    style={{ width: `${reserveFillPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-slate-400">Bear-market liquidity buffer</p>
            )}
          </div>

          <div className="rounded-2xl border border-indigo-400/25 bg-[#0e152b]/80 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase text-indigo-300">
              <span>Dev &amp; Maintenance</span>
              <span>5% Cap</span>
            </div>
            <p className="mt-1 text-base font-black text-indigo-100">
              {formatUSDC(resilience.devMaintenance)} mUSDC
            </p>
            <p className="text-[10px] text-slate-400">Single 5% CSR cap (0% extra bill fee)</p>
          </div>

          <div className="rounded-2xl border border-cyan-400/25 bg-[#091a24]/80 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase text-cyan-300">
              <span>Tax-First Escrow</span>
              <span>{(resilience.taxEscrowBps / 100).toFixed(0)}% Rail</span>
            </div>
            <p className="mt-1 text-base font-black text-cyan-100">
              {formatUSDC(resilience.taxEscrow)} mUSDC
            </p>
            <p className="text-[10px] text-slate-400">
              {resilience.taxEscrowBps > 0
                ? "Global USDC VDA + Off-Ramp Reserve"
                : "Domestic 12A / 0% Crypto Tax Demo"}
            </p>
          </div>
        </div>
      </section>

      {/* De-Peg Circuit Breaker Live Warning Banner */}
      {resilience.emergencyDepegMode && (
        <div className="rounded-2xl border-2 border-rose-400/70 bg-rose-950/90 p-5 text-sm text-rose-100 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-rose-300">
                🚨 3-Signal De-Peg Circuit Breaker Active (USDC Oracle: ${usdcPriceFormatted})
              </p>
              <p className="mt-1 text-xs leading-relaxed text-rose-100/90">
                New corporate deposits and DeFi yield allocations are automatically paused to
                protect capital.{" "}
                <strong className="text-emerald-300">
                  100% Zero-Loss Principal Withdrawals (Tab 02) &amp; Verified Hospital Settlements
                  remain fully active 24×7.
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => switchTab("custody")}
              className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow hover:brightness-105"
            >
              Open Custody Withdrawal →
            </button>
          </div>
        </div>
      )}

      {/* Active Custodian Wallet Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/25 bg-[#111c32]/85 p-5 shadow-xl backdrop-blur-xl">
        <div className="w-full sm:max-w-lg">
          <label className="block text-xs font-bold uppercase tracking-wider text-amber-300">
            Active Confidential Investor Signer (Switch Accounts for Viva Demo)
          </label>
          <select
            value={selectedWalletIndex}
            onChange={(e) => setSelectedWalletIndex(Number(e.target.value))}
            className="mt-2 w-full rounded-xl border border-amber-400/35 bg-[#09101d] px-3.5 py-2.5 text-sm font-semibold text-amber-100 focus:border-amber-400 focus:outline-none"
          >
            {INVESTOR_WALLETS.map((w) => (
              <option key={w.index} value={w.index}>
                {w.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col items-start sm:items-end gap-2">
          <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            <strong className="block text-emerald-300">Zero-Loss Cryptographic Guarantee</strong>
            Only the original depositor wallet can unlock principal — even during De-Peg Pause.
          </div>
          <span className="hidden lg:inline text-[11px] font-semibold text-amber-300/70">
            Press 1–4 to switch vault views
          </span>
        </div>
      </div>

      {/* Workspace Anchor for Smart Scroll */}
      <div ref={workspaceRef} className="scroll-mt-4 space-y-4">
        {statusMsg && (
          <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/85 p-4 text-sm font-semibold text-emerald-200 shadow-lg">
            ✔ {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-400/50 bg-rose-950/85 p-4 text-sm font-semibold text-rose-200 shadow-lg">
            ⚠ {errorMsg}
          </div>
        )}

        {/* Directional iOS Cross-Glide Section Switcher */}
        <SmoothPanel activeKey={activeTab} direction={tabDirection}>
          {/* TAB 01: Two Sovereign Action Panels */}
          {activeTab === "endowment" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleDeposit}
                className="space-y-4 rounded-3xl border border-amber-400/30 bg-[#111c32]/88 p-6 shadow-2xl backdrop-blur-xl"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                      01 • Endowment
                    </span>
                    <h2 className="mt-1 text-lg font-extrabold text-amber-200">
                      1. New Corporate CSR Endowment
                    </h2>
                  </div>
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    100% Principal Safe
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Corporate Trust / Investor Name
                  </label>
                  <input
                    type="text"
                    value={investorName}
                    onChange={(e) => setInvestorName(e.target.value)}
                    placeholder="e.g., Infosys Foundation Demo"
                    className="mt-1.5 w-full rounded-xl border border-amber-400/25 bg-[#09101d] px-3.5 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">
                    Principal Amount (mUSDC)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-amber-400/25 bg-[#09101d] px-3.5 py-2.5 text-sm font-bold text-amber-200 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy || resilience.emergencyDepegMode}
                  className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 disabled:opacity-50"
                >
                  {resilience.emergencyDepegMode
                    ? "Paused by De-Peg Circuit Breaker"
                    : busy
                    ? "Securing On-Chain..."
                    : "Lock Principal in AramTrust Vault"}
                </button>
              </form>

              <form
                onSubmit={handleGenerateYield}
                className="space-y-4 rounded-3xl border border-emerald-400/30 bg-[#111c32]/88 p-6 shadow-2xl backdrop-blur-xl"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emerald-300">
                      01 • Monthly Harvest Engine
                    </span>
                    <h2 className="mt-1 text-lg font-extrabold text-emerald-300">
                      2. Auto % DeFi Yield &amp; 60/35/5 Split
                    </h2>
                  </div>
                  <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    Aave V3 Model
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      Annual Yield Rate (APY %)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={apyPercent}
                      onChange={(e) => setApyPercent(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-emerald-400/25 bg-[#09101d] px-3.5 py-2.5 text-sm font-bold text-emerald-200 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300">
                      Duration (Months)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={monthsCount}
                      onChange={(e) => setMonthsCount(e.target.value)}
                      className="mt-1.5 w-full rounded-xl border border-emerald-400/25 bg-[#09101d] px-3.5 py-2.5 text-sm font-bold text-emerald-200 focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Real-Time 60/35/5 & Tax-First Preview */}
                <div className="space-y-2 rounded-xl border border-emerald-400/25 bg-emerald-950/60 p-3.5 text-xs text-emerald-100">
                  <div className="flex items-center justify-between text-sm">
                    <span>Gross Harvested Yield:</span>
                    <strong className="font-black text-emerald-300">
                      +{previewGrossYield.toFixed(2)} mUSDC
                    </strong>
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-emerald-400/20 pt-2 text-[11px]">
                    <div className="rounded-lg bg-[#081518]/80 px-2 py-1.5">
                      <span className="block text-emerald-300/80">Healing</span>
                      <strong className="text-emerald-200">+{previewHealing.toFixed(2)}</strong>
                    </div>
                    <div className="rounded-lg bg-[#081518]/80 px-2 py-1.5">
                      <span className="block text-amber-300/80">Fear Reserve</span>
                      <strong className="text-amber-200">+{previewReserve.toFixed(2)}</strong>
                    </div>
                    <div className="rounded-lg bg-[#081518]/80 px-2 py-1.5">
                      <span className="block text-indigo-300/80">5% Dev</span>
                      <strong className="text-indigo-200">+{previewDev.toFixed(2)}</strong>
                    </div>
                  </div>
                  {resilience.taxEscrowBps > 0 && (
                    <p className="text-[11px] text-cyan-200">
                      Tax-First Escrow ({(resilience.taxEscrowBps / 100).toFixed(0)}%):{" "}
                      <strong>+{previewTax.toFixed(2)} mUSDC</strong> deducted before 60/35/5 split.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={busy || resilience.emergencyDepegMode}
                  className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-105 disabled:opacity-50"
                >
                  {resilience.emergencyDepegMode
                    ? "Paused by De-Peg Circuit Breaker"
                    : busy
                    ? "Harvesting & Splitting Yield..."
                    : "Harvest Monthly Yield (60/35/5 Split)"}
                </button>
              </form>
            </div>
          )}

          {/* TAB 02: Corporate Investor Custody Ledger */}
          {activeTab === "custody" && (
            <section className="overflow-hidden rounded-3xl border border-amber-400/30 bg-[#111c32]/90 shadow-2xl backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/20 px-6 py-4">
                <div>
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                    02 • Principal Custody
                  </span>
                  <h3 className="mt-1 text-base font-extrabold text-amber-200">
                    Confidential Corporate Custody Records ({investors.length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Click any investor row to view Vault Custody Certificate in center screen
                  </p>
                </div>
                <span className="rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-300">
                  Zero-Loss Audited
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#0b1322]/90 text-xs uppercase text-amber-300/80">
                    <tr>
                      <th className="px-6 py-3.5">ID</th>
                      <th className="px-6 py-3.5">Corporate Endowment</th>
                      <th className="px-6 py-3.5">Custody Wallet</th>
                      <th className="px-6 py-3.5">Protected Principal</th>
                      <th className="px-6 py-3.5">Status</th>
                      <th className="px-6 py-3.5 text-right">Zero-Loss Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-400/15">
                    {investors.map((inv) => (
                      <tr
                        key={inv.id}
                        onClick={() =>
                          setActiveModal({
                            type: "investor",
                            title: `${inv.name} — Custody Certificate #${inv.id}`,
                            subtitle: `Wallet: ${shortenAddress(inv.wallet)}`,
                            badge: "100% Principal Protected",
                            data: inv,
                          })
                        }
                        className="cursor-pointer transition hover:bg-amber-400/10"
                      >
                        <td className="px-6 py-4 font-bold text-amber-300">#{inv.id}</td>
                        <td className="px-6 py-4 font-bold text-white">{inv.name}</td>
                        <td className="px-6 py-4 font-mono text-xs text-slate-300">
                          {shortenAddress(inv.wallet)}
                        </td>
                        <td className="px-6 py-4 font-black text-amber-200">
                          {formatUSDC(inv.principal)} mUSDC
                        </td>
                        <td className="px-6 py-4">
                          {inv.withdrawn ? (
                            <span className="rounded-full bg-slate-700 px-2.5 py-1 text-xs font-bold text-slate-200">
                              100% Returned
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                              Active &amp; Protected
                            </span>
                          )}
                        </td>
                        <td
                          className="px-6 py-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!inv.withdrawn && (
                            <button
                              onClick={() => handleWithdraw(inv)}
                              disabled={busy}
                              className="rounded-lg border border-amber-400/60 px-3 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-400 hover:text-slate-950 disabled:opacity-50"
                            >
                              Withdraw 100% Principal
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 03: Live Patient Impact Transparency Ledger */}
          {activeTab === "impact" && (
            <section className="overflow-hidden rounded-3xl border border-emerald-400/30 bg-[#0d1f24]/90 shadow-2xl backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/20 px-6 py-4">
                <div>
                  <span className="rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-emerald-300">
                    03 • Verified Social Impact
                  </span>
                  <h3 className="mt-1 text-base font-extrabold text-emerald-300">
                    Live Patient Impact Transparency Feed ({impactBills.length} Verified Treatments)
                  </h3>
                  <p className="text-xs text-slate-300">
                    Direct cryptographic proof showing how your generated yield saved real daily-wage
                    lives — click any row to inspect receipt
                  </p>
                </div>
                <span className="rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-bold text-emerald-300">
                  0% Leakage Verified
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#081518]/90 text-xs uppercase text-emerald-300/80">
                    <tr>
                      <th className="px-6 py-3">Impact #</th>
                      <th className="px-6 py-3">Beneficiary ABHA ID</th>
                      <th className="px-6 py-3">Verified Medical Care Funded</th>
                      <th className="px-6 py-3">Paid From Yield</th>
                      <th className="px-6 py-3 text-right">Audit Proof</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-emerald-400/15">
                    {impactBills.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() =>
                          setActiveModal({
                            type: "impact",
                            title: `Verified Patient Impact Proof #${b.id}`,
                            subtitle: `Beneficiary: ${b.patientId} • Funded by DeFi Yield`,
                            badge: "Donor Transparency Audit",
                            data: b,
                          })
                        }
                        className="cursor-pointer transition hover:bg-emerald-400/10"
                      >
                        <td className="px-6 py-3.5 font-bold text-emerald-300">#{b.id}</td>
                        <td className="px-6 py-3.5 font-mono text-xs font-bold text-amber-200">
                          {b.patientId}
                        </td>
                        <td className="px-6 py-3.5 text-slate-100">{b.treatment}</td>
                        <td className="px-6 py-3.5 font-extrabold text-emerald-300">
                          {formatUSDC(b.amount)} mUSDC
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <span className="rounded-lg bg-emerald-400/15 px-2.5 py-1 text-xs font-bold text-emerald-200">
                            Verify Proof ↗
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* TAB 04: On-Chain DeFi Yield Accrual History */}
          {activeTab === "logs" && (
            <section className="overflow-hidden rounded-3xl border border-amber-400/25 bg-[#111c32]/85 shadow-xl backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/15 px-6 py-4">
                <div>
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-300">
                    04 • On-Chain Yield Audit
                  </span>
                  <h3 className="mt-1 text-sm font-extrabold uppercase tracking-wider text-amber-200">
                    On-Chain DeFi Yield Accrual History ({yieldLogs.length})
                  </h3>
                </div>
                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                  60/35/5 Auto-Harvested
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#0b1322]/90 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-6 py-3">Log #</th>
                      <th className="px-6 py-3">Principal Base</th>
                      <th className="px-6 py-3">APY Rate</th>
                      <th className="px-6 py-3">Duration</th>
                      <th className="px-6 py-3">Gross Yield Minted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-400/10">
                    {yieldLogs.map((log) => (
                      <tr key={log.id} className="transition hover:bg-amber-400/5">
                        <td className="px-6 py-3 font-bold text-amber-300">#{log.id}</td>
                        <td className="px-6 py-3 text-slate-200">
                          {formatUSDC(log.principalBase)} mUSDC
                        </td>
                        <td className="px-6 py-3 text-amber-200">
                          {(log.apyBps / 100).toFixed(2)}%
                        </td>
                        <td className="px-6 py-3 text-slate-300">{log.months} month(s)</td>
                        <td className="px-6 py-3 font-extrabold text-emerald-300">
                          +{formatUSDC(log.yieldAmount)} mUSDC
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </SmoothPanel>

        {/* Guided Workflow Step Bar */}
        <div className="flex items-center justify-between pt-2">
          {prevMenu ? (
            <button
              type="button"
              onClick={() => switchTab(prevMenu.id)}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-[#111c32]/90 px-4 py-2 text-xs font-bold text-amber-200 shadow-md transition hover:border-amber-300 hover:bg-[#192948]"
            >
              ← {prevMenu.step} {prevMenu.label}
            </button>
          ) : (
            <span />
          )}

          {nextMenu ? (
            <button
              type="button"
              onClick={() => switchTab(nextMenu.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md shadow-amber-500/20 transition hover:brightness-105"
            >
              Next: {nextMenu.step} {nextMenu.label} →
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchTab("endowment")}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/30 bg-[#111c32]/90 px-4 py-2 text-xs font-bold text-amber-200 shadow-md transition hover:border-amber-300 hover:bg-[#192948]"
            >
              ↺ Back to 01 Deposit &amp; APY
            </button>
          )}
        </div>
      </div>

      {/* Center Pop-up Modal (Confidential Vault Theme) */}
      <DetailModal
        open={Boolean(activeModal)}
        onClose={() => setActiveModal(null)}
        title={activeModal?.title}
        subtitle={activeModal?.subtitle}
        badge={activeModal?.badge}
        accent="vault"
      >
        {activeModal?.type === "investor" && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <p className="text-xs font-bold uppercase text-amber-900">
                Protected Principal Balance
              </p>
              <p className="mt-1 text-3xl font-black text-slate-900">
                {formatUSDC(activeModal.data.principal)} mUSDC
              </p>
              <p className="mt-1 text-xs font-semibold text-emerald-700">
                Status:{" "}
                {activeModal.data.withdrawn
                  ? "100% Returned to Owner"
                  : "Actively Generating Healing Yield"}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Depositor Custody Address</p>
              <p className="break-all font-mono text-xs font-bold text-slate-800">
                {activeModal.data.wallet}
              </p>
            </div>
            {!activeModal.data.withdrawn && (
              <button
                onClick={() => handleWithdraw(activeModal.data)}
                disabled={busy}
                className="w-full rounded-xl bg-[#111c32] py-3 text-sm font-bold text-amber-200 hover:bg-[#1a2b4c]"
              >
                Execute 100% Zero-Loss Principal Withdrawal
              </button>
            )}
          </div>
        )}

        {activeModal?.type === "impact" && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs font-bold uppercase text-emerald-800">
                100% Yield-Funded Clinical Settlement
              </p>
              <p className="mt-1 text-lg font-extrabold text-slate-900">
                {activeModal.data.treatment}
              </p>
              <p className="mt-1 text-2xl font-black text-emerald-700">
                {formatUSDC(activeModal.data.amount)} mUSDC
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Beneficiary ABHA ID</p>
                <p className="font-mono font-bold text-slate-900">
                  {activeModal.data.patientId}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Principal Touched</p>
                <p className="font-extrabold text-emerald-700">0.00 mUSDC (0%)</p>
              </div>
              <div className="col-span-2 rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Whitelisted Hospital Wallet</p>
                <p className="break-all font-mono text-xs font-semibold">
                  {activeModal.data.hospital}
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">IPFS Clinical Bill Hash</p>
                <p className="break-all font-mono text-xs font-semibold">
                  {activeModal.data.cid}
                </p>
              </div>
            </div>
          </div>
        )}
      </DetailModal>

      {/* High-Contrast Pearl-Gold Floating Command Dock */}
      <FloatingCommandDock
        items={vaultMenu}
        activeId={activeTab}
        onChange={switchTab}
        accent="gold"
        dark={true}
        scrollTargetRef={workspaceRef}
      />
    </div>
  );
}