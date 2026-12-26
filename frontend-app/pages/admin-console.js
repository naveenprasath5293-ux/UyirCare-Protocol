import { useEffect, useRef, useState } from "react";
import {
  getReadContracts,
  getWriteContracts,
  formatUSDC,
  parseUSDC,
  shortenAddress,
} from "@/utils/web3";
import FloatingCommandDock, { SmoothPanel } from "@/components/FloatingCommandDock";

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

const TAB_ORDER = ["resilience", "onboard", "registry", "research", "audit"];

export default function AdminConsole() {
  const [signerIndex, setSignerIndex] = useState(0);

  // Direction-aware iOS Floating Dock State
  const [tabState, setTabState] = useState({ id: "resilience", dir: 1 });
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

  const [telemetry, setTelemetry] = useState({
    blockNumber: 0,
    ownerAddress: "",
    devMaintenance: 0n,
    healingPool: 0n,
    fearReserve: 0n,
    taxEscrow: 0n,
    fearReserveCap: 0n,
    taxEscrowBps: 0,
    bearMarketMode: false,
    emergencyDepegMode: false,
    lastUsdcPrice8Dec: 100_000_000,
    totalPrincipal: 0n,
    totalBillsSettled: 0n,
    billCount: 0,
    investorCount: 0,
  });

  // Resilience Control Form States
  const [unlockAmount, setUnlockAmount] = useState("150");
  const [reserveCapInput, setReserveCapInput] = useState("1500");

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

      // Fetch v2 Resilience Telemetry safely
      let resilienceData = {
        healingPool: availableYield,
        fearReserve: 0n,
        devMaintenance: (totalBillsSettled * 100n) / 10000n,
        taxEscrow: 0n,
        fearReserveCap: 0n,
        taxEscrowBps: 0,
        bearMarketMode: false,
        emergencyDepegMode: false,
        lastUsdcPrice8Dec: 100_000_000,
      };
      try {
        const [summary, taxBps] = await Promise.all([
          vault.getResilienceSummary(),
          vault.taxEscrowBps(),
        ]);
        resilienceData = {
          healingPool: summary._healingPool ?? summary[1] ?? availableYield,
          fearReserve: summary._fearReserve ?? summary[2] ?? 0n,
          devMaintenance: summary._devMaintenance ?? summary[3] ?? 0n,
          taxEscrow: summary._taxEscrow ?? summary[4] ?? 0n,
          fearReserveCap: summary._fearReserveCap ?? summary[5] ?? 0n,
          bearMarketMode: Boolean(summary._bearMarketMode ?? summary[6]),
          emergencyDepegMode: Boolean(summary._emergencyDepegMode ?? summary[7]),
          lastUsdcPrice8Dec: Number(summary._lastUsdcPrice8Dec ?? summary[8] ?? 100_000_000),
          taxEscrowBps: Number(taxBps || 0),
        };
      } catch {
        // Fallback for pre-v2 ABI if not yet redeployed
      }

      let blockNumber = 0;
      try {
        blockNumber = await vault.runner.provider.getBlockNumber();
      } catch {
        blockNumber = 0;
      }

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
        ...resilienceData,
        totalPrincipal,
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

  // --- v2 Resilience On-Chain Admin Actions ---

  async function handleToggleBearMode() {
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const nextState = !telemetry.bearMarketMode;
      const { vault } = await getWriteContracts(signerIndex);
      setStatusMsg(
        nextState
          ? "Activating Bear-Market Mode (routing 95% net yield straight to Healing Pool)..."
          : "Restoring Normal 60/35/5 Yield Split Mode..."
      );
      await (await vault.setBearMarketMode(nextState)).wait();
      setStatusMsg(
        nextState
          ? "Bear-Market Mode ACTIVE! Future harvests will route 95% to Medical Healing Pool."
          : "Normal Mode Restored! Future harvests follow 60% Healing / 35% Fear Reserve / 5% Dev."
      );
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Smart Contract Owner Guard: ${err?.reason || err?.shortMessage || err?.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlockReserve(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    if (!unlockAmount || Number(unlockAmount) <= 0) {
      setErrorMsg("Enter a valid Fear-Market Reserve amount to unlock.");
      return;
    }
    try {
      setBusy(true);
      const { vault } = await getWriteContracts(signerIndex);
      const rawAmt = parseUSDC(unlockAmount);
      setStatusMsg(`Unlocking ${unlockAmount} mUSDC from Fear Reserve to Medical Healing Pool...`);
      await (await vault.unlockFearReserve(rawAmt)).wait();
      setStatusMsg(
        `Unlocked! +${Number(unlockAmount).toLocaleString()} mUSDC moved from Fear-Market Reserve to active Medical Healing Pool.`
      );
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Reserve Unlock Guard: ${err?.reason || err?.shortMessage || err?.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateReserveCap(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const { vault } = await getWriteContracts(signerIndex);
      const rawCap = reserveCapInput && Number(reserveCapInput) > 0 ? parseUSDC(reserveCapInput) : 0n;
      setStatusMsg(`Updating Fear-Market Reserve Cap to ${reserveCapInput || 0} mUSDC...`);
      await (await vault.setFearReserveCap(rawCap)).wait();
      setStatusMsg(
        `Reserve Cap Updated! Excess 35% yield above ${reserveCapInput || 0} mUSDC will automatically overflow into Medical Healing Pool (up to 95%).`
      );
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Smart Contract Owner Guard: ${err?.reason || err?.shortMessage || err?.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSetTaxRail(bps, label) {
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const { vault } = await getWriteContracts(signerIndex);
      setStatusMsg(`Switching Tax-First Escrow Rail to ${label}...`);
      await (await vault.setTaxEscrowBps(bps)).wait();
      setStatusMsg(`Tax-First Escrow Rail updated to ${label} (${bps / 100}%).`);
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Smart Contract Owner Guard: ${err?.reason || err?.shortMessage || err?.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSimulateOracle(price8Dec, isStale, label) {
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const { vault } = await getWriteContracts(signerIndex);
      setStatusMsg(`Pushing Risk Oracle Signal: ${label}...`);
      await (await vault.updateUsdcPriceFeed(price8Dec, isStale)).wait();
      setStatusMsg(`Risk Oracle Updated (${label}). Circuit Breaker state synced on-chain.`);
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Smart Contract Owner Guard: ${err?.reason || err?.shortMessage || err?.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleWithdrawTreasuryBucket(type) {
    setErrorMsg("");
    setStatusMsg("");
    try {
      setBusy(true);
      const { vault, signerAddress } = await getWriteContracts(signerIndex);
      if (type === "dev") {
        if (telemetry.devMaintenance <= 0n) {
          setErrorMsg("No Dev & Maintenance balance available to withdraw.");
          return;
        }
        setStatusMsg("Withdrawing 5% Dev & Maintenance Treasury to Owner...");
        await (await vault.withdrawDevFunds(signerAddress, telemetry.devMaintenance)).wait();
        setStatusMsg(
          `Withdrawn ${formatUSDC(telemetry.devMaintenance)} mUSDC from Dev & Maintenance bucket.`
        );
      } else {
        if (telemetry.taxEscrow <= 0n) {
          setErrorMsg("No Tax-First Escrow balance available to withdraw.");
          return;
        }
        setStatusMsg("Withdrawing Tax-First Escrow for FIU-IND Statutory Tax Filing...");
        await (await vault.withdrawTaxEscrow(signerAddress, telemetry.taxEscrow)).wait();
        setStatusMsg(
          `Withdrawn ${formatUSDC(telemetry.taxEscrow)} mUSDC from Tax-First Escrow.`
        );
      }
      await loadAdminState();
    } catch (err) {
      setErrorMsg(
        `Treasury Withdrawal Guard: ${err?.reason || err?.shortMessage || err?.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  // --- Existing Hospital Governance Actions ---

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

  const adminMenu = [
    {
      id: "resilience",
      step: "01",
      icon: "🛡️",
      label: "Resilience Engine",
      shortLabel: "Vault",
      alert: telemetry.emergencyDepegMode,
    },
    {
      id: "onboard",
      step: "02",
      icon: "➕",
      label: "Onboard Hospital",
      shortLabel: "Add",
    },
    {
      id: "registry",
      step: "03",
      icon: "🏥",
      label: "Hospitals",
      shortLabel: "Clinics",
      badge: hospitalStates.length,
    },
    {
      id: "research",
      step: "04",
      icon: "🧬",
      label: "Research Pool",
      shortLabel: "DeSci",
      badge: researchData.count,
    },
    {
      id: "audit",
      step: "05",
      icon: "🚨",
      label: "Break-Glass",
      shortLabel: "Audits",
      alert: emergencyLogs.length > 0,
      badge: emergencyLogs.length,
    },
  ];

  const currentTabIndex = TAB_ORDER.indexOf(activeTab);
  const prevMenu = currentTabIndex > 0 ? adminMenu[currentTabIndex - 1] : null;
  const nextMenu =
    currentTabIndex < adminMenu.length - 1 ? adminMenu[currentTabIndex + 1] : null;

  const usdcPriceFormatted = (telemetry.lastUsdcPrice8Dec / 1e8).toFixed(3);
  const capNum = Number(telemetry.fearReserveCap) / 1e6;
  const reserveNum = Number(telemetry.fearReserve) / 1e6;
  const reserveFillPct = capNum > 0 ? Math.min(100, Math.round((reserveNum / capNum) * 100)) : 0;

  return (
    <div className="space-y-6 pb-28">
      {/* Executive Management Header */}
      <section className="rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-[#0f172a] via-[#171d3a] to-[#1e1b4b] p-7 text-slate-100 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-200">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Server &amp; Management Side • Owner-Only Console
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                  telemetry.emergencyDepegMode
                    ? "bg-rose-500/30 text-rose-200 border border-rose-400/60"
                    : "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40"
                }`}
              >
                USDC Oracle: ${usdcPriceFormatted} •{" "}
                {telemetry.emergencyDepegMode ? "EMERGENCY PAUSE" : "NORMAL"}
              </span>
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white">
              UyirCare Protocol Admin Console
            </h1>
            <p className="text-sm text-indigo-100/85">
              Control the 60/35/5 Bear-Market Resilience Engine, De-Peg Circuit Breaker, ABDM HFR
              hospital governance, anonymized research pool, and trauma break-glass audits.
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
        <div className="flex items-center gap-3">
          <span className="hidden lg:inline text-[11px] font-semibold text-indigo-800/70">
            Press 1–5 to switch views
          </span>
          <button
            onClick={loadAdminState}
            className="rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-950 hover:bg-indigo-100"
          >
            ↻ Refresh Server Telemetry
          </button>
        </div>
      </div>

      {/* Clickable Dual Revenue & System KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => switchTab("resilience")}
          className="rounded-2xl border border-indigo-200 bg-white p-5 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-md cursor-pointer"
        >
          <p className="text-xs font-bold uppercase text-slate-500">5% Dev &amp; 35% Fear Reserve</p>
          <p className="mt-2 text-2xl font-black text-indigo-900">
            {formatUSDC(telemetry.fearReserve)}{" "}
            <span className="text-xs font-bold text-indigo-600">mUSDC</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            5% Dev Treasury: {formatUSDC(telemetry.devMaintenance)} mUSDC
          </p>
        </button>

        <button
          type="button"
          onClick={() => switchTab("research")}
          className="rounded-2xl border border-emerald-200 bg-white p-5 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md cursor-pointer"
        >
          <p className="text-xs font-bold uppercase text-slate-500">Research Data Commission</p>
          <p className="mt-2 text-2xl font-black text-emerald-700">
            ₹{Number(researchData.totals?.totalCommissionInr || 0).toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-emerald-800">
            50% Pool: ₹{researchData.totals?.poolShareInr || 0} • 50% Hospital: ₹
            {researchData.totals?.hospitalIncentiveInr || 0}
          </p>
        </button>

        <button
          type="button"
          onClick={() => switchTab("registry")}
          className="rounded-2xl border border-amber-200 bg-white p-5 text-left shadow-sm transition hover:border-amber-400 hover:shadow-md cursor-pointer"
        >
          <p className="text-xs font-bold uppercase text-slate-500">Registered Hospitals</p>
          <p className="mt-2 text-2xl font-black text-amber-900">{hospitalStates.length} Clinics</p>
          <p className="mt-1 text-xs text-stone-500">{dbPatientCount} Persistent DB Patients</p>
        </button>

        <button
          type="button"
          onClick={() => switchTab("audit")}
          className="rounded-2xl border border-rose-200 bg-white p-5 text-left shadow-sm transition hover:border-rose-400 hover:shadow-md cursor-pointer"
        >
          <p className="text-xs font-bold uppercase text-slate-500">Trauma Break-Glass Audits</p>
          <p className="mt-2 text-2xl font-black text-rose-700">{emergencyLogs.length} Event(s)</p>
          <p className="mt-1 text-xs text-slate-500">15-min emergency overrides logged</p>
        </button>
      </div>

      {/* Workspace Anchor */}
      <div ref={workspaceRef} className="scroll-mt-4 space-y-4">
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

        <SmoothPanel activeKey={activeTab} direction={tabDirection}>
          {/* TAB 01: 60/35/5 Bear-Market Resilience & Circuit Breaker Control Panel */}
          {activeTab === "resilience" && (
            <div className="space-y-6">
              {/* Live On-Chain 60/35/5 Buckets Overview */}
              <section className="rounded-3xl border border-indigo-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-4">
                  <div>
                    <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-indigo-800">
                      01 • On-Chain 60/35/5 Treasury
                    </span>
                    <h2 className="mt-1 text-base font-extrabold text-slate-900">
                      AramTrustVault v2 — Bear-Market Resilience Buckets
                    </h2>
                    <p className="text-xs text-slate-500">
                      100% Principal ({formatUSDC(telemetry.totalPrincipal)} mUSDC) is strictly
                      ring-fenced; only harvested yield enters the 4 buckets below
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      telemetry.bearMarketMode
                        ? "bg-orange-100 text-orange-900"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {telemetry.bearMarketMode
                      ? "🐻 Bear Mode: 95% Healing / 0% Reserve / 5% Dev"
                      : "🟢 Normal Mode: 60% Healing / 35% Reserve / 5% Dev"}
                  </span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                    <p className="text-xs font-bold uppercase text-emerald-800">
                      60% Medical Healing Pool
                    </p>
                    <p className="mt-1 text-2xl font-black text-emerald-950">
                      {formatUSDC(telemetry.healingPool)}
                    </p>
                    <p className="text-[11px] text-emerald-700">mUSDC • 24×7 Hospital Payouts</p>
                  </div>

                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <p className="text-xs font-bold uppercase text-amber-900">
                      35% Fear-Market Reserve
                    </p>
                    <p className="mt-1 text-2xl font-black text-amber-950">
                      {formatUSDC(telemetry.fearReserve)}
                    </p>
                    <p className="text-[11px] text-amber-800">
                      Cap: {capNum > 0 ? `${formatUSDC(telemetry.fearReserveCap)} mUSDC (${reserveFillPct}%)` : "Uncapped"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase text-indigo-900">5% Dev Treasury</p>
                      <button
                        type="button"
                        disabled={busy || telemetry.devMaintenance <= 0n}
                        onClick={() => handleWithdrawTreasuryBucket("dev")}
                        className="rounded-lg bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
                      >
                        Withdraw
                      </button>
                    </div>
                    <p className="mt-1 text-2xl font-black text-indigo-950">
                      {formatUSDC(telemetry.devMaintenance)}
                    </p>
                    <p className="text-[11px] text-indigo-700">mUSDC • Single 5% CSR Cap</p>
                  </div>

                  <div className="rounded-2xl border border-cyan-200 bg-cyan-50/60 p-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase text-cyan-900">
                        Tax Escrow ({telemetry.taxEscrowBps / 100}%)
                      </p>
                      <button
                        type="button"
                        disabled={busy || telemetry.taxEscrow <= 0n}
                        onClick={() => handleWithdrawTreasuryBucket("tax")}
                        className="rounded-lg bg-cyan-700 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-cyan-800 disabled:opacity-40"
                      >
                        Withdraw
                      </button>
                    </div>
                    <p className="mt-1 text-2xl font-black text-cyan-950">
                      {formatUSDC(telemetry.taxEscrow)}
                    </p>
                    <p className="text-[11px] text-cyan-800">mUSDC • FIU-IND VDA Escrow</p>
                  </div>
                </div>
              </section>

              {/* Two Interactive Governance Control Cards */}
              <div className="grid gap-6 lg:grid-cols-2">
                {/* Left: Bear-Market Mode, Reserve Unlock & Dual-Rail Tax Switch */}
                <section className="space-y-5 rounded-3xl border border-indigo-200 bg-white p-6 shadow-sm">
                  <div className="border-b border-indigo-100 pb-3">
                    <h3 className="text-base font-extrabold text-slate-900">
                      🐻 Bear-Market Reserve &amp; Dual-Rail Tax Controls
                    </h3>
                    <p className="text-xs text-slate-500">
                      Unlock saved Fear Reserve into Healing Pool or switch Tax-First Escrow rail
                    </p>
                  </div>

                  {/* Bear Market Toggle */}
                  <div className="flex items-center justify-between rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
                    <div>
                      <p className="text-xs font-extrabold text-orange-950">
                        Bear-Market Mode (Extreme Fear Override)
                      </p>
                      <p className="text-[11px] text-orange-800">
                        Pauses 35% reserve savings so 95% of harvested yield funds immediate care
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleToggleBearMode}
                      className={`rounded-xl px-4 py-2 text-xs font-black text-white shadow transition disabled:opacity-50 ${
                        telemetry.bearMarketMode
                          ? "bg-emerald-600 hover:bg-emerald-700"
                          : "bg-orange-600 hover:bg-orange-700"
                      }`}
                    >
                      {telemetry.bearMarketMode ? "Restore 60/35/5" : "Enable Bear Mode"}
                    </button>
                  </div>

                  {/* Unlock Fear Reserve -> Healing Pool */}
                  <form onSubmit={handleUnlockReserve} className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Unlock Fear-Market Reserve → Medical Healing Pool (mUSDC)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.01"
                        value={unlockAmount}
                        onChange={(e) => setUnlockAmount(e.target.value)}
                        className="flex-1 rounded-xl border border-indigo-200 px-3.5 py-2 text-sm font-bold text-slate-900"
                      />
                      <button
                        type="submit"
                        disabled={busy || telemetry.fearReserve <= 0n}
                        className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow hover:bg-amber-400 disabled:opacity-50"
                      >
                        Unlock to Healing
                      </button>
                    </div>
                  </form>

                  {/* Set Fear Reserve Cap */}
                  <form onSubmit={handleUpdateReserveCap} className="space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Fear Reserve Target Cap (mUSDC — Overflow routes 95% to Healing)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="1"
                        value={reserveCapInput}
                        onChange={(e) => setReserveCapInput(e.target.value)}
                        className="flex-1 rounded-xl border border-indigo-200 px-3.5 py-2 text-sm font-bold text-slate-900"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-xl border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-950 hover:bg-indigo-100 disabled:opacity-50"
                      >
                        Update Cap
                      </button>
                    </div>
                  </form>

                  {/* Tax-First Escrow Rail Presets */}
                  <div className="space-y-2 border-t border-indigo-100 pt-3">
                    <p className="text-xs font-bold text-slate-700">
                      Dual-Rail Tax-First Escrow Preset (Current: {telemetry.taxEscrowBps / 100}%)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetTaxRail(0, "Domestic INR / 12A Trust")}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          telemetry.taxEscrowBps === 0
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                        }`}
                      >
                        🇮🇳 Domestic 12A (0% Tax)
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSetTaxRail(3300, "Global USDC VDA Rail")}
                        className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          telemetry.taxEscrowBps === 3300
                            ? "border-cyan-700 bg-cyan-700 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                        }`}
                      >
                        🌐 Global USDC (33% Escrow)
                      </button>
                    </div>
                  </div>
                </section>

                {/* Right: 3-Signal De-Peg Circuit Breaker Simulator */}
                <section className="space-y-4 rounded-3xl border border-rose-200 bg-white p-6 shadow-sm">
                  <div className="border-b border-rose-100 pb-3">
                    <h3 className="text-base font-extrabold text-slate-900">
                      ⚡ De-Peg Circuit Breaker (Chainlink Risk Oracle Simulator)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Test live on-chain protection when USDC drops below $0.985 or oracle turns stale
                    </p>
                  </div>

                  <div
                    className={`rounded-2xl border p-4 ${
                      telemetry.emergencyDepegMode
                        ? "border-rose-300 bg-rose-50 text-rose-950"
                        : "border-emerald-300 bg-emerald-50 text-emerald-950"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold uppercase">
                        Circuit Breaker Status
                      </span>
                      <span className="font-mono text-sm font-black">
                        USDC = ${usdcPriceFormatted}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-bold">
                      {telemetry.emergencyDepegMode
                        ? "🚨 EMERGENCY PAUSE ACTIVE — New Deposits & Yield Blocked; Patient Care & 100% Principal Withdrawals OPEN."
                        : "✔ HEALTHY — Deposits, Yield Harvest, Hospital Payouts & Withdrawals operating normally."}
                    </p>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSimulateOracle(100_000_000, false, "Healthy $1.000")}
                      className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-left text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <span className="block font-black">🟢 Normal ($1.000)</span>
                      <span className="text-[11px] font-medium text-emerald-700">
                        Clears pause (≥ $0.990)
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSimulateOracle(98_700_000, false, "Warning $0.987")}
                      className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-left text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                    >
                      <span className="block font-black">🟡 Warning ($0.987)</span>
                      <span className="text-[11px] font-medium text-amber-700">
                        Watch zone ($0.990–$0.985)
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        handleSimulateOracle(98_000_000, false, "De-Peg Crash $0.980")
                      }
                      className="rounded-xl border border-rose-400 bg-rose-600 px-3.5 py-2.5 text-left text-xs font-bold text-white shadow hover:bg-rose-700 disabled:opacity-50"
                    >
                      <span className="block font-black">🚨 De-Peg Crash ($0.980)</span>
                      <span className="text-[11px] font-medium text-rose-100">
                        Triggers Emergency Pause
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSimulateOracle(100_000_000, true, "Stale Oracle Feed")}
                      className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-left text-xs font-bold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <span className="block font-black">📡 Stale / Offline Oracle</span>
                      <span className="text-[11px] font-medium text-rose-700">
                        Blocks risky allocations
                      </span>
                    </button>
                  </div>

                  <p className="rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
                    <strong>Viva Demo Tip:</strong> Trigger <em>De-Peg Crash ($0.980)</em> here,
                    then switch to <strong>Donor Vault</strong> to prove deposits are blocked while
                    100% Zero-Loss Principal Withdrawal and Hospital Settlements still work!
                  </p>
                </section>
              </div>
            </div>
          )}

          {/* TAB 02: Add New Hospital Onboarding Form */}
          {activeTab === "onboard" && (
            <section className="rounded-3xl border border-indigo-200 bg-white p-6 shadow-sm">
              <div className="border-b border-indigo-100 pb-4">
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-indigo-800">
                  02 • Hospital Onboarding
                </span>
                <h2 className="mt-1 text-base font-extrabold text-slate-900">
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
          )}

          {/* TAB 03: Live Hospital Whitelisting & Blacklisting Panel */}
          {activeTab === "registry" && (
            <section className="overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 px-6 py-4">
                <div>
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-indigo-800">
                    03 • On-Chain Governance
                  </span>
                  <h2 className="mt-1 text-base font-extrabold text-slate-900">
                    On-Chain Hospital Registry Governance ({hospitalStates.length} Registered Hospitals)
                  </h2>
                  <p className="text-xs text-slate-500">
                    No hospital staking required — fraudulent clinics are instantly blacklisted on-chain and
                    reported via ABDM HFR ID
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchTab("onboard")}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
                >
                  + Add New Hospital
                </button>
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
                      <tr key={h.hfrId} className="transition hover:bg-indigo-50/40">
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
          )}

          {/* TAB 04: Anonymized Medical Research Dataset Table */}
          {activeTab === "research" && (
            <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 px-6 py-4">
                <div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-emerald-800">
                    04 • Privacy-First DeSci
                  </span>
                  <h2 className="mt-1 text-base font-extrabold text-slate-900">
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
                      <tr key={r.anonId} className="transition hover:bg-emerald-50/40">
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
          )}

          {/* TAB 05: Emergency Break-Glass Audit Log */}
          {activeTab === "audit" && (
            <section className="overflow-hidden rounded-3xl border border-rose-200 bg-white shadow-sm">
              <div className="border-b border-rose-100 px-6 py-4">
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-rose-800">
                  05 • Emergency Security Log
                </span>
                <h2 className="mt-1 text-base font-extrabold text-slate-900">
                  15-Minute Trauma Emergency Break-Glass Audit Log ({emergencyLogs.length})
                </h2>
              </div>
              {emergencyLogs.length > 0 ? (
                <div className="divide-y divide-rose-100">
                  {emergencyLogs.map((log) => (
                    <div
                      key={log.logId}
                      className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 text-xs transition hover:bg-rose-50/40"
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
                <p className="px-6 py-6 text-xs text-slate-500">
                  No Trauma Break-Glass overrides triggered yet. Trigger one in Medical Portal to audit it
                  here in real time.
                </p>
              )}
            </section>
          )}
        </SmoothPanel>

        {/* Guided Step Navigation Bar */}
        <div className="flex items-center justify-between pt-2">
          {prevMenu ? (
            <button
              type="button"
              onClick={() => switchTab(prevMenu.id)}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-indigo-950 shadow-xs transition hover:bg-indigo-50"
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
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:brightness-105"
            >
              Next: {nextMenu.step} {nextMenu.label} →
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchTab("resilience")}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-indigo-950 shadow-xs transition hover:bg-indigo-50"
            >
              ↺ Back to 01 Resilience Engine
            </button>
          )}
        </div>
      </div>

      {/* High-Contrast Dark Glass Floating Dock (Indigo Accent) */}
      <FloatingCommandDock
        items={adminMenu}
        activeId={activeTab}
        onChange={switchTab}
        accent="indigo"
        scrollTargetRef={workspaceRef}
      />
    </div>
  );
}