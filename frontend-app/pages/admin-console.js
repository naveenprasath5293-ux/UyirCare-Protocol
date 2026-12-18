import { useEffect, useState } from "react";
import {
  getReadContracts,
  getWriteContracts,
  formatUSDC,
  shortenAddress,
} from "@/utils/web3";

const ADMIN_SIGNERS = [
  { label: "Account #0 — Protocol Deployer / Admin (Authorized Owner)", index: 0 },
  { label: "Account #3 — Non-Admin Wallet (Test Ownable Security Guard)", index: 3 },
];

const QUICK_HARDHAT_WALLETS = [
  { label: "Hardhat Account #5 (Unused Clinic Wallet)", address: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc", index: 5 },
  { label: "Hardhat Account #6 (Unused Clinic Wallet)", address: "0x976EA74026E726554dB657fA54763abd0C3a0aa9", index: 6 },
  { label: "Hardhat Account #7 (Unused Clinic Wallet)", address: "0x14dC79964da2C08b23698B3D3cc7Ca32193d9955", index: 7 },
  { label: "Hardhat Account #8 (Unused Clinic Wallet)", address: "0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f", index: 8 },
  { label: "Hardhat Account #9 (Unused Clinic Wallet)", address: "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720", index: 9 },
];

export default function AdminConsole() {
  const [signerIndex, setSignerIndex] = useState(0);
  const [telemetry, setTelemetry] = useState({
    blockNumber: 0,
    ownerAddress: "",
    adminFeeBalance: 0n,
    totalPrincipal: 0n,
    availableYield: 0n,
    totalBillsSettled: 0n,
    billCount: 0,
    investorCount: 0,
  });
  const [hospitalStates, setHospitalStates] = useState([]);
  const [researchData, setResearchData] = useState({
    count: 0,
    totals: { totalCommissionInr: 0, poolShareInr: 0, hospitalIncentiveInr: 0 },
    records: [],
  });
  const [emergencyLogs, setEmergencyLogs] = useState([]);
  const [dbPatientCount, setDbPatientCount] = useState(0);

  // Add New Hospital Form State
  const [newName, setNewName] = useState("");
  const [newHfrId, setNewHfrId] = useState("");
  const [newCity, setNewCity] = useState("Coimbatore, Tamil Nadu");
  const [newAddress, setNewAddress] = useState(QUICK_HARDHAT_WALLETS[0].address);
  const [autoApproveOnChain, setAutoApproveOnChain] = useState(true);

  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadAdminState() {
    try {
      setErrorMsg("");
      const { vault, core } = getReadContracts();

      const [
        ownerAddr,
        totalPrincipal,
        availableYield,
        totalBillsSettled,
        invCount,
        billCount,
      ] = await Promise.all([
        vault.owner(),
        vault.totalPrincipal(),
        vault.getAvailableYield(),
        vault.totalBillsSettled(),
        vault.getInvestorCount(),
        core.getTotalBills(),
      ]);

      const adminFeeBal = (totalBillsSettled * 100n) / 10000n;

      let blockNumber = 0;
      try {
        blockNumber = await vault.runner.provider.getBlockNumber();
      } catch {
        blockNumber = 0;
      }

      // Fetch Hospitals + Analytics from Persistent Server DB
      const [resHospitals, resResearch, resEmergency, resPatients] = await Promise.all([
        fetch("/api/hospitals").then((r) => r.json()),
        fetch("/api/research").then((r) => r.json()),
        fetch("/api/emergency").then((r) => r.json()),
        fetch("/api/reports").then((r) => r.json()),
      ]);

      const dbHospitals = resHospitals?.ok ? resHospitals.hospitals : [];
      const hospList = await Promise.all(
        dbHospitals.map(async (h) => {
          const [vaultOk, coreOk] = await Promise.all([
            vault.verifiedHospitals(h.address),
            core.verifiedHospitals(h.address),
          ]);
          return {
            ...h,
            vaultApproved: vaultOk,
            coreApproved: coreOk,
            isActive: vaultOk && coreOk,
          };
        })
      );

      setTelemetry({
        blockNumber,
        ownerAddress: ownerAddr,
        adminFeeBalance: adminFeeBal,
        totalPrincipal,
        availableYield,
        totalBillsSettled,
        billCount: Number(billCount),
        investorCount: Number(invCount),
      });
      setHospitalStates(hospList);
      if (resResearch?.ok) setResearchData(resResearch);
      if (resEmergency?.ok) setEmergencyLogs(resEmergency.logs || []);
      if (resPatients?.ok) setDbPatientCount((resPatients.patients || []).length);
    } catch (err) {
      setErrorMsg(
        `Admin Telemetry Sync Failed: ${err?.shortMessage || err?.message || String(err)}`
      );
    }
  }

  useEffect(() => {
    loadAdminState();
  }, []);

  async function handleToggleHospital(hospital, targetStatus) {
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const { vault, core } = await getWriteContracts(signerIndex);
      const actionLabel = targetStatus ? "Approving (Whitelisting)" : "Revoking (Blacklisting)";

      setStatusMsg(`${actionLabel} ${hospital.name} on AramTrustVault...`);
      await (await vault.setHospitalStatus(hospital.address, targetStatus)).wait();

      setStatusMsg(`${actionLabel} ${hospital.name} on UyirCareCore...`);
      await (await core.setHospital(hospital.address, targetStatus)).wait();

      setStatusMsg(
        `Success! ${hospital.name} is now ${
          targetStatus ? "APPROVED & WHITELISTED" : "BLOCKED / BLACKLISTED"
        } across both smart contracts.`
      );
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Smart Contract Owner Guard Triggered: ${
          err?.reason || err?.shortMessage || err?.message
        }`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAddHospital(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");

    try {
      setBusy(true);
      const res = await fetch("/api/hospitals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          hfrId: newHfrId,
          city: newCity,
          address: newAddress,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "Could not add hospital.");
        return;
      }

      if (autoApproveOnChain) {
        const { vault, core } = await getWriteContracts(signerIndex);
        setStatusMsg(`Hospital saved to DB. Whitelisting ${newName} on-chain...`);
        await (await vault.setHospitalStatus(newAddress.trim(), true)).wait();
        await (await core.setHospital(newAddress.trim(), true)).wait();
        setStatusMsg(
          `Success! ${newName} (${newHfrId.toUpperCase()}) saved to DB and WHITELISTED on both smart contracts.`
        );
      } else {
        setStatusMsg(
          `Success! ${newName} (${newHfrId.toUpperCase()}) added to DB (Currently Unverified — click Approve below when ready).`
        );
      }

      setNewName("");
      setNewHfrId("");
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Hospital On-Chain Approval Error: ${err?.reason || err?.shortMessage || err?.message}`
      );
      await loadAdminState();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Executive Management Header */}
      <section className="rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-[#0f172a] via-[#171d3a] to-[#1e1b4b] p-7 text-slate-100 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-200">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Server &amp; Management Side • Owner-Only Console
            </span>
            <h1 className="text-3xl font-black tracking-tight text-white">
              UyirCare Protocol Admin Console
            </h1>
            <p className="text-sm text-indigo-100/85">
              Onboard new ABDM HFR hospitals, manage on-chain whitelisting/blacklisting, monitor
              dual-stream treasury revenue, and audit trauma overrides.
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-400/30 bg-slate-950/60 px-5 py-3.5 text-right font-mono text-xs">
            <p className="text-indigo-300">HARDHAT RPC: 127.0.0.1:8545</p>
            <p className="mt-1 text-lg font-black text-emerald-400">
              Block #{telemetry.blockNumber}
            </p>
            <p className="text-[11px] text-slate-400">
              Owner: {shortenAddress(telemetry.ownerAddress)}
            </p>
          </div>
        </div>
      </section>

      {/* Signer Guard Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
        <div className="w-full sm:max-w-lg">
          <label className="block text-xs font-extrabold uppercase text-indigo-950">
            Active Management Signer (Switch to Account #3 to Demo Unauthorized Block)
          </label>
          <select
            value={signerIndex}
            onChange={(e) => setSignerIndex(Number(e.target.value))}
            className="mt-1.5 w-full rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
          >
            {ADMIN_SIGNERS.map((s) => (
              <option key={s.index} value={s.index}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={loadAdminState}
          className="rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-950 hover:bg-indigo-100"
        >
          ↻ Refresh Server Telemetry
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
          ✔ {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-bold text-rose-900">
          ⚠ {errorMsg}
        </div>
      )}

      {/* Dual Revenue & System KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">1% Protocol Fee Treasury</p>
          <p className="mt-2 text-2xl font-black text-indigo-900">
            {formatUSDC(telemetry.adminFeeBalance)}{" "}
            <span className="text-xs font-bold text-indigo-600">mUSDC</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">From {telemetry.billCount} on-chain settled bills</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">Research Data Commission</p>
          <p className="mt-2 text-2xl font-black text-emerald-700">
            ₹{Number(researchData.totals?.totalCommissionInr || 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-emerald-800">
            50% Pool: ₹{researchData.totals?.poolShareInr || 0} • 50% Hospital: ₹
            {researchData.totals?.hospitalIncentiveInr || 0}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">Registered Hospitals</p>
          <p className="mt-2 text-2xl font-black text-amber-900">{hospitalStates.length} Clinics</p>
          <p className="mt-1 text-xs text-stone-500">{dbPatientCount} Persistent DB Patients</p>
        </div>

        <div className="rounded-2xl border border-rose-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-bold uppercase text-slate-500">Trauma Break-Glass Audits</p>
          <p className="mt-2 text-2xl font-black text-rose-700">{emergencyLogs.length} Event(s)</p>
          <p className="mt-1 text-xs text-slate-500">15-min emergency overrides logged</p>
        </div>
      </div>

      {/* NEW: Add New Hospital Onboarding Form */}
      <section className="rounded-3xl border border-indigo-200 bg-white p-6 shadow-sm">
        <div className="border-b border-indigo-100 pb-4">
          <h2 className="text-base font-extrabold text-slate-900">
            ➕ Onboard New Hospital to Network (Persistent DB + On-Chain Whitelist)
          </h2>
          <p className="text-xs text-slate-500">
            Add new verified hospitals anytime using their ABDM HFR ID and Ethereum settlement wallet
          </p>
        </div>

        <form onSubmit={handleAddHospital} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700">Hospital Name *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. KMCH Rural Trauma Care"
                className="mt-1 w-full rounded-xl border border-indigo-200 px-3.5 py-2 text-sm font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">ABDM HFR ID *</label>
              <input
                type="text"
                required
                value={newHfrId}
                onChange={(e) => setNewHfrId(e.target.value)}
                placeholder="e.g. HFR-TN-CBE-005"
                className="mt-1 w-full rounded-xl border border-indigo-200 px-3.5 py-2 font-mono text-sm font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">City / District</label>
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="e.g. Erode, Tamil Nadu"
                className="mt-1 w-full rounded-xl border border-indigo-200 px-3.5 py-2 text-sm font-semibold text-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Quick-Pick Unused Hardhat Wallet (For Live Testing)
              </label>
              <select
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                className="mt-1 w-full rounded-xl border border-indigo-200 bg-indigo-50/40 px-3.5 py-2 text-xs font-bold text-slate-800"
              >
                {QUICK_HARDHAT_WALLETS.map((w) => (
                  <option key={w.address} value={w.address}>
                    {w.label} — {shortenAddress(w.address)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Hospital Settlement Wallet Address (0x...) *
              </label>
              <input
                type="text"
                required
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="0x..."
                className="mt-1 w-full rounded-xl border border-indigo-200 px-3.5 py-2 font-mono text-xs font-bold text-slate-900"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-indigo-950">
              <input
                type="checkbox"
                checked={autoApproveOnChain}
                onChange={(e) => setAutoApproveOnChain(e.target.checked)}
                className="h-4 w-4 accent-indigo-700"
              />
              Approve &amp; Whitelist on Blockchain immediately (AramTrustVault + UyirCareCore)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-black text-white shadow-md hover:brightness-105 disabled:opacity-50"
            >
              {busy ? "Processing..." : "+ Register New Hospital"}
            </button>
          </div>
        </form>
      </section>

      {/* Live Hospital Whitelisting & Blacklisting Panel */}
      <section className="overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-sm">
        <div className="border-b border-indigo-100 px-6 py-4">
          <h2 className="text-base font-extrabold text-slate-900">
            On-Chain Hospital Registry Governance ({hospitalStates.length} Registered Hospitals)
          </h2>
          <p className="text-xs text-slate-500">
            No hospital staking required — fraudulent clinics are instantly blacklisted on-chain and
            reported via ABDM HFR ID
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-indigo-50/70 text-xs uppercase text-indigo-950">
              <tr>
                <th className="px-6 py-3">Hospital &amp; HFR ID</th>
                <th className="px-6 py-3">Wallet Address</th>
                <th className="px-6 py-3">On-Chain Status</th>
                <th className="px-6 py-3 text-right">Governance Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-indigo-100">
              {hospitalStates.map((h) => (
                <tr key={h.hfrId}>
                  <td className="px-6 py-4">
                    <p className="font-bold text-slate-900">{h.name}</p>
                    <p className="font-mono text-xs text-indigo-700">
                      {h.hfrId} {h.city ? `• ${h.city}` : ""}
                    </p>
                  </td>
                  <td className="px-6 py-4 font-mono text-xs text-slate-600">
                    {shortenAddress(h.address)}
                  </td>
                  <td className="px-6 py-4">
                    {h.isActive ? (
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-800">
                        ✔ Approved &amp; Whitelisted
                      </span>
                    ) : (
                      <span className="rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-800">
                        ✖ Blocked / Unverified
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right">
                    {h.isActive ? (
                      <button
                        disabled={busy}
                        onClick={() => handleToggleHospital(h, false)}
                        className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-600 hover:text-white disabled:opacity-50"
                      >
                        Revoke / Blacklist
                      </button>
                    ) : (
                      <button
                        disabled={busy}
                        onClick={() => handleToggleHospital(h, true)}
                        className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Approve &amp; Whitelist
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Anonymized Medical Research Dataset Table */}
      <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 px-6 py-4">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Anonymized Medical Research Dataset ({researchData.count} Consented Records)
            </h2>
            <p className="text-xs text-emerald-700">
              DPDP Privacy Compliant: 100% PII Stripped (Zero Name, Zero ABHA ID, Zero Village stored here)
            </p>
          </div>
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
            Optional DeSci Revenue
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-emerald-50/70 text-xs uppercase text-emerald-950">
              <tr>
                <th className="px-6 py-3">Anon ID</th>
                <th className="px-6 py-3">Demographics (No PII)</th>
                <th className="px-6 py-3">Structured Condition</th>
                <th className="px-6 py-3">Major Cost (INR)</th>
                <th className="px-6 py-3 text-right">Research Commission</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-100">
              {(researchData.records || []).map((r) => (
                <tr key={r.anonId}>
                  <td className="px-6 py-3.5 font-mono text-xs font-bold text-emerald-800">
                    {r.anonId}
                  </td>
                  <td className="px-6 py-3.5 text-xs font-semibold text-slate-700">
                    Age {r.ageBracket} • {r.gender}
                  </td>
                  <td className="px-6 py-3.5">
                    <p className="font-bold text-slate-900">{r.subProblemLabel}</p>
                    <p className="text-xs text-slate-500">{r.categoryLabel}</p>
                  </td>
                  <td className="px-6 py-3.5 font-bold text-slate-800">
                    ₹{Number(r.treatmentCostInr).toLocaleString("en-IN")}
                  </td>
                  <td className="px-6 py-3.5 text-right font-extrabold text-emerald-700">
                    +₹{r.commissionInr}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Emergency Break-Glass Audit Log */}
      <section className="overflow-hidden rounded-3xl border border-rose-200 bg-white shadow-sm">
        <div className="border-b border-rose-100 px-6 py-4">
          <h2 className="text-base font-extrabold text-slate-900">
            15-Minute Trauma Emergency Break-Glass Audit Log ({emergencyLogs.length})
          </h2>
        </div>
        {emergencyLogs.length > 0 ? (
          <div className="divide-y divide-rose-100">
            {emergencyLogs.map((log) => (
              <div
                key={log.logId}
                className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-rose-700">{log.logId}</span> •{" "}
                  <strong>{log.patientId}</strong> accessed by <strong>{log.doctorName}</strong> (
                  {log.hospitalName})
                  <p className="mt-0.5 text-slate-600">Reason: {log.reason}</p>
                </div>
                <span className="rounded-full bg-rose-100 px-2.5 py-1 font-bold text-rose-800">
                  15-Min Lock • Family SMS Sent
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-6 py-5 text-xs text-slate-500">
            No Trauma Break-Glass overrides triggered yet. Trigger one in Medical Portal to audit it
            here in real time.
          </p>
        )}
      </section>
    </div>
  );
}
