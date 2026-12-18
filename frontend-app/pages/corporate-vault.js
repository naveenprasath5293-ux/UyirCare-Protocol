import { useEffect, useState } from "react";
import {
  getReadContracts,
  getWriteContracts,
  formatUSDC,
  parseUSDC,
  shortenAddress,
} from "@/utils/web3";
import DetailModal from "@/components/DetailModal";

const INVESTOR_WALLETS = [
  { label: "Vault Account #0 — Tata Demo CSR Trust (10,000 mUSDC)", index: 0 },
  { label: "Vault Account #2 — Zoho Rural Care Fund (50,000 mUSDC)", index: 2 },
  { label: "Vault Account #4 — L&T Health Endowment (25,000 mUSDC)", index: 4 },
];

export default function CorporateVault() {
  const [selectedWalletIndex, setSelectedWalletIndex] = useState(2);
  const [investorName, setInvestorName] = useState("External Demo Corp");
  const [depositAmount, setDepositAmount] = useState("78000");

  const [apyPercent, setApyPercent] = useState("8");
  const [monthsCount, setMonthsCount] = useState("1");

  const [totalPrincipal, setTotalPrincipal] = useState(0n);
  const [availableYield, setAvailableYield] = useState(0n);
  const [totalBillsSettled, setTotalBillsSettled] = useState(0n);
  const [investors, setInvestors] = useState([]);
  const [yieldLogs, setYieldLogs] = useState([]);
  const [impactBills, setImpactBills] = useState([]);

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
  const previewYield =
    principalNum > 0 && Number(apyPercent) > 0 && Number(monthsCount) > 0
      ? ((principalNum * Number(apyPercent) * Number(monthsCount)) / (100 * 12)).toFixed(2)
      : "0.00";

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
      setStatusMsg(`Computing & minting ${apyPercent}% APY yield for ${months} month(s)...`);
      await (await vault.accrueSimulatedYield(apyBps, months)).wait();
      setStatusMsg(
        `Yield Credited! +${Number(previewYield).toLocaleString()} mUSDC added to Patient Care Pool while 100% principal remains untouched.`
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

  return (
    <div className="space-y-8 text-amber-50">
      {/* Confidential Sovereign Header Banner */}
      <section className="rounded-3xl border border-amber-400/35 bg-gradient-to-br from-[#101c34]/95 via-[#152542]/90 to-[#0e2629]/95 p-7 shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Confidential CSR Custody • 100% Auditable Transparency
            </span>
            <h1 className="text-3xl font-black tracking-tight text-amber-100">
              AramTrust Sovereign Donor Vault
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Your corporate capital never leaves cryptographic custody. Only DeFi yield flows to
              verified hospitals—and every single rupee of impact is auditable below in real time.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-amber-400/30 bg-[#0b1322]/85 px-4 py-3 text-right">
              <p className="text-[11px] font-bold uppercase text-amber-300/80">
                Protected Principal
              </p>
              <p className="mt-1 text-lg font-black text-amber-100">
                {formatUSDC(totalPrincipal)}
              </p>
              <p className="text-[10px] text-amber-300/70">mUSDC • 100% Safe</p>
            </div>
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-950/60 px-4 py-3 text-right">
              <p className="text-[11px] font-bold uppercase text-emerald-300">
                Healing Yield Pool
              </p>
              <p className="mt-1 text-lg font-black text-emerald-200">
                {formatUSDC(availableYield)}
              </p>
              <p className="text-[10px] text-emerald-300/80">mUSDC Ready</p>
            </div>
            <div className="rounded-2xl border border-teal-400/30 bg-teal-950/60 px-4 py-3 text-right">
              <p className="text-[11px] font-bold uppercase text-teal-200">
                Lives Impacted
              </p>
              <p className="mt-1 text-lg font-black text-white">
                {impactBills.length} Care
              </p>
              <p className="text-[10px] text-teal-300">
                {formatUSDC(totalBillsSettled)} mUSDC Paid
              </p>
            </div>
          </div>
        </div>
      </section>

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
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <strong className="block text-emerald-300">Zero-Loss Cryptographic Guarantee</strong>
          Only the original depositor wallet can unlock principal. Hospitals can never touch principal.
        </div>
      </div>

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

      {/* Two Sovereign Action Panels */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleDeposit}
          className="space-y-4 rounded-3xl border border-amber-400/30 bg-[#111c32]/88 p-6 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-amber-200">
              1. New Corporate CSR Endowment
            </h2>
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
            disabled={busy}
            className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 disabled:opacity-50"
          >
            {busy ? "Securing On-Chain..." : "Lock Principal in AramTrust Vault"}
          </button>
        </form>

        <form
          onSubmit={handleGenerateYield}
          className="space-y-4 rounded-3xl border border-emerald-400/30 bg-[#111c32]/88 p-6 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-emerald-300">
              2. Auto % DeFi Yield Engine
            </h2>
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

          <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/60 p-3.5 text-sm text-emerald-100">
            Projected Healing Yield:{" "}
            <strong className="text-base font-black text-emerald-300">
              +{Number(previewYield).toLocaleString()} mUSDC
            </strong>{" "}
            <span className="text-xs text-slate-300">
              (generated on {formatUSDC(totalPrincipal)} mUSDC total principal)
            </span>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 py-3 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-105 disabled:opacity-50"
          >
            {busy ? "Accruing Yield..." : "Generate Yield for Patient Care"}
          </button>
        </form>
      </div>

      {/* Corporate Investor Custody Ledger (Click Row for Pop-up Certificate) */}
      <section className="overflow-hidden rounded-3xl border border-amber-400/30 bg-[#111c32]/90 shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/20 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-amber-200">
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

      {/* Live Patient Impact Transparency Ledger (Builds 100% Donor Trust & Positivity!) */}
      <section className="overflow-hidden rounded-3xl border border-emerald-400/30 bg-[#0d1f24]/90 shadow-2xl backdrop-blur-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/20 px-6 py-4">
          <div>
            <h3 className="text-base font-extrabold text-emerald-300">
              Live Patient Impact Transparency Feed ({impactBills.length} Verified Treatments)
            </h3>
            <p className="text-xs text-slate-300">
              Direct cryptographic proof showing how your generated yield saved real daily-wage lives
              — click any row to inspect receipt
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

      {/* Yield History Log */}
      <section className="overflow-hidden rounded-3xl border border-amber-400/25 bg-[#111c32]/85 shadow-xl backdrop-blur-xl">
        <div className="border-b border-amber-400/15 px-6 py-4">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-200">
            On-Chain DeFi Yield Accrual History ({yieldLogs.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#0b1322]/90 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-6 py-3">Log #</th>
                <th className="px-6 py-3">Principal Base</th>
                <th className="px-6 py-3">APY Rate</th>
                <th className="px-6 py-3">Duration</th>
                <th className="px-6 py-3">Yield Minted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-400/10">
              {yieldLogs.map((log) => (
                <tr key={log.id}>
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
                Status: {activeModal.data.withdrawn ? "100% Returned to Owner" : "Actively Generating Healing Yield"}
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
    </div>
  );
}
