import DoctorPhase3Suite from "@/components/DoctorPhase3Suite";
import FloatingCommandDock, { SmoothPanel } from "@/components/FloatingCommandDock";
import { useEffect, useRef, useState } from "react";
import {
  getReadContracts,
  getWriteContracts,
  formatUSDC,
  parseUSDC,
  shortenAddress,
} from "@/utils/web3";
import { getClinicalProfile } from "@/utils/demoClinicalHistory";
import DetailModal from "@/components/DetailModal";

const HOSPITAL_WALLETS = [
  { label: "Verified Medical Center (Account 1 — Erode Demo Hospital)", index: 1 },
  { label: "Unverified / Fake Clinic (Account 3 — Fraud Rejection Test)", index: 3 },
];

const DEMO_PATIENT_IDS = [
  "DEMO-PAT-01",
  "DEMO-PAT-02",
  "DEMO-PAT-03",
  "DEMO-PAT-04",
  "DEMO-PAT-05",
];

const TAB_ORDER = ["emr", "claim", "phase3", "ledger"];

export default function HospitalDashboard() {
  const [selectedWalletIndex, setSelectedWalletIndex] = useState(1);
  const [isVerifiedHospital, setIsVerifiedHospital] = useState(true);

  // Direction-aware iOS Floating Dock State
  const [tabState, setTabState] = useState({ id: "emr", dir: 1 });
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

  // Patient Clinical History Inspector State
  const [inspectId, setInspectId] = useState("DEMO-PAT-01");
  const [inspectedPatient, setInspectedPatient] = useState(null);
  const [inspectedClinical, setInspectedClinical] = useState(null);

  // Patient Registration Form
  const [newPatId, setNewPatId] = useState("DEMO-PAT-06");
  const [newPatName, setNewPatName] = useState("Anitha K (Demo)");
  const [newPatBlood, setNewPatBlood] = useState("O+");
  const [newPatCid, setNewPatCid] = useState("ipfs://QmDemoPatientReport06");

  // Bill Settlement Form (Aligned with Major-Treatment Policy & v2 0% Extra Bill Fee)
  const [billPatId, setBillPatId] = useState("DEMO-PAT-01");
  const [billAmount, setBillAmount] = useState("180");
  const [treatmentDetails, setTreatmentDetails] = useState(
    "Emergency Orthopedic Trauma Surgery (Demo)"
  );
  const [billCid, setBillCid] = useState("ipfs://QmDemoHospitalBill05");

  // Live On-Chain Stats
  const [availableYield, setAvailableYield] = useState(0n);
  const [hospitalBalance, setHospitalBalance] = useState(0n);
  const [emergencyDepegMode, setEmergencyDepegMode] = useState(false);
  const [bills, setBills] = useState([]);

  // Center Pop-Up Report Viewer State
  const [reportModal, setReportModal] = useState(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadPatientHistory(targetId = inspectId) {
    try {
      const { core } = getReadContracts();
      const patData = await core.patients(targetId.trim());
      if (patData.exists) {
        setInspectedPatient({
          patientId: patData.patientId,
          name: patData.name,
          bloodGroup: patData.bloodGroup,
          reportIpfsCid: patData.reportIpfsCid,
        });
        setInspectedClinical(getClinicalProfile(patData.patientId));
      } else {
        setInspectedPatient(null);
        setInspectedClinical(null);
      }
    } catch {
      // Handled by main loader
    }
  }

  async function loadHospitalData(walletIdx = selectedWalletIndex) {
    try {
      const { vault, core, mockUSDC, accounts } = getReadContracts();
      const { signerAddress } = await getWriteContracts(walletIdx);

      const [availYield, hospBal, verifiedStatus, allBills] = await Promise.all([
        vault.getAvailableYield(),
        mockUSDC.balanceOf(accounts.demoHospital),
        core.verifiedHospitals(signerAddress),
        core.getAllBills(),
      ]);

      try {
        const summary = await vault.getResilienceSummary();
        setEmergencyDepegMode(Boolean(summary._emergencyDepegMode ?? summary[7]));
      } catch {
        setEmergencyDepegMode(false);
      }

      setAvailableYield(availYield);
      setHospitalBalance(hospBal);
      setIsVerifiedHospital(verifiedStatus);
      setBills(
        allBills.map((b) => ({
          id: Number(b.billId),
          patientId: b.patientId,
          hospital: b.hospital,
          treatment: b.treatmentDetails,
          amount: b.amount,
          cid: b.billIpfsCid,
          timestamp: Number(b.timestamp),
        }))
      );
      await loadPatientHistory(inspectId);
    } catch (err) {
      setErrorMsg("Unable to connect to Hardhat local node (http://127.0.0.1:8545).");
    }
  }

  useEffect(() => {
    loadHospitalData(selectedWalletIndex);
  }, [selectedWalletIndex]);

  const inspectedPatientBills = bills.filter(
    (b) => b.patientId.toLowerCase() === inspectId.trim().toLowerCase()
  );

  async function handleRegisterPatient(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    if (!newPatId.trim() || !newPatName.trim()) {
      setErrorMsg("Patient ID and Name are required.");
      return;
    }

    try {
      setBusy(true);
      const { core } = await getWriteContracts(selectedWalletIndex);
      setStatusMsg(`Registering demo patient ${newPatId} on-chain...`);
      await (
        await core.registerDemoPatient(
          newPatId.trim(),
          newPatName.trim(),
          newPatBlood,
          newPatCid.trim()
        )
      ).wait();

      setStatusMsg(`Registered! ${newPatId} (${newPatName}) synced to UyirCare EMR.`);
      setInspectId(newPatId.trim());
      setBillPatId(newPatId.trim());
      await loadHospitalData();
      await loadPatientHistory(newPatId.trim());
    } catch (err) {
      setErrorMsg(
        `Blocked by Smart Contract: ${err?.reason || err?.shortMessage || err.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSettleBill(e) {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    if (!billPatId.trim() || !billAmount || Number(billAmount) <= 0) {
      setErrorMsg("Enter a valid Patient ID and Bill Amount.");
      return;
    }

    try {
      setBusy(true);
      const { core } = await getWriteContracts(selectedWalletIndex);
      const rawBill = parseUSDC(billAmount);

      setStatusMsg(`Settling ${billAmount} mUSDC bill from 60% Medical Healing Pool...`);
      await (
        await core.submitAndSettleBill(
          billPatId.trim(),
          rawBill,
          treatmentDetails.trim(),
          billCid.trim()
        )
      ).wait();

      setStatusMsg(
        `Settlement Confirmed! ${Number(billAmount).toFixed(2)} mUSDC credited directly to Hospital from 60% Healing Pool (0% extra bill fee — single 5% harvest cap). Patient pays ₹0.`
      );
      await loadHospitalData();
    } catch (err) {
      setErrorMsg(
        `Claim Rejected by Smart Contract: ${err?.reason || err?.shortMessage || err.message}`
      );
    } finally {
      setBusy(false);
    }
  }

  const billPreview =
    Number(billAmount) > 0 ? Number(billAmount).toFixed(2) : "0.00";

  const hospitalMenu = [
    { id: "emr", step: "01", icon: "🩺", label: "EMR & History", shortLabel: "EMR" },
    { id: "claim", step: "02", icon: "🧾", label: "Register & Bill", shortLabel: "Bill" },
    {
      id: "phase3",
      step: "03",
      icon: "🚨",
      label: "QR & Break-Glass",
      shortLabel: "ER",
      alert: true,
    },
    {
      id: "ledger",
      step: "04",
      icon: "📊",
      label: "Settled Ledger",
      shortLabel: "Ledger",
      badge: bills.length,
    },
  ];

  const currentTabIndex = TAB_ORDER.indexOf(activeTab);
  const prevMenu = currentTabIndex > 0 ? hospitalMenu[currentTabIndex - 1] : null;
  const nextMenu =
    currentTabIndex < hospitalMenu.length - 1 ? hospitalMenu[currentTabIndex + 1] : null;

  return (
    <div className="space-y-6 pb-28">
      {/* Clinical EMR Header Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#0a4c52] via-[#0f766e] to-[#0e7490] p-7 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wider text-teal-50">
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                Clinical EMR &amp; Instant DeFi Billing
              </span>
              {emergencyDepegMode && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-500/25 px-3 py-1 text-xs font-extrabold text-emerald-100">
                  🛡️ De-Peg Guard Active • 24×7 Care Payouts Uninterrupted
                </span>
              )}
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              Medical Provider Portal
            </h1>
            <p className="text-sm text-teal-50/90">
              Review patient allergies, vitals, and previous clinical history before treatment,
              then settle bills directly from the 60% AramTrust Healing Pool with 0% extra bill fee.
            </p>
          </div>

          <div className="flex gap-3">
            <div className="rounded-2xl border border-white/25 bg-white/15 px-4 py-3 text-right backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase text-teal-100">
                60% Healing Pool Yield
              </p>
              <p className="mt-0.5 text-xl font-black text-white">
                {formatUSDC(availableYield)} mUSDC
              </p>
            </div>
            <div className="rounded-2xl border border-white/25 bg-slate-950/25 px-4 py-3 text-right backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase text-cyan-100">
                Hospital Settled
              </p>
              <p className="mt-0.5 text-xl font-black text-emerald-200">
                {formatUSDC(hospitalBalance)} mUSDC
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Active Hospital Verification Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-teal-200/80 bg-white p-4 shadow-sm">
        <div className="w-full sm:max-w-lg">
          <label className="block text-xs font-extrabold uppercase text-teal-900">
            Active Clinical Signer (Switch to Account 3 to Demo Fraud Rejection)
          </label>
          <select
            value={selectedWalletIndex}
            onChange={(e) => setSelectedWalletIndex(Number(e.target.value))}
            className="mt-1.5 w-full rounded-xl border border-teal-200 bg-teal-50/50 px-3 py-2 text-sm font-semibold text-slate-800"
          >
            {HOSPITAL_WALLETS.map((w) => (
              <option key={w.index} value={w.index}>
                {w.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          {isVerifiedHospital ? (
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-extrabold text-emerald-800">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              On-Chain Whitelisted Hospital
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-extrabold text-rose-800">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
              Unverified Wallet — Claims Will Revert
            </span>
          )}
        </div>
      </div>

      {/* Workspace Anchor + Pinned Active Patient Strip (Universal Patient Switcher) */}
      <div ref={workspaceRef} className="scroll-mt-4 space-y-4">
        {inspectedPatient && inspectedClinical && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/75 px-4 py-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <select
                aria-label="Switch Active Patient"
                value={inspectId}
                onChange={(e) => {
                  const nextPid = e.target.value;
                  setInspectId(nextPid);
                  loadPatientHistory(nextPid);
                }}
                className="rounded-lg bg-teal-800 px-2.5 py-1.5 font-mono text-xs font-bold text-white outline-none cursor-pointer hover:bg-teal-900"
              >
                {DEMO_PATIENT_IDS.map((pid) => (
                  <option key={pid} value={pid}>
                    {pid}
                  </option>
                ))}
              </select>

              <span className="font-extrabold text-slate-900 text-sm">
                {inspectedPatient.name}
              </span>
              <span className="rounded-lg bg-[#e05a47] px-2 py-0.5 font-black text-white">
                {inspectedPatient.bloodGroup}
              </span>
              <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-0.5 font-bold text-rose-800">
                ⚠ Allergy: {inspectedClinical.allergies.join(", ")}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden lg:inline text-[11px] font-semibold text-teal-800/70">
                Press 1–4 to switch tabs
              </span>
              {activeTab !== "emr" && (
                <button
                  type="button"
                  onClick={() => switchTab("emr")}
                  className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold text-teal-800 transition hover:bg-teal-50"
                >
                  Open EMR
                </button>
              )}
              {activeTab !== "claim" && (
                <button
                  type="button"
                  onClick={() => {
                    setBillPatId(inspectedPatient.patientId);
                    switchTab("claim");
                  }}
                  className="rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-teal-800"
                >
                  + Bill Patient
                </button>
              )}
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
            ✔ {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-900">
            ⚠ {errorMsg}
          </div>
        )}

        {/* Directional iOS Cross-Glide Section Switcher */}
        <SmoothPanel activeKey={activeTab} direction={tabDirection}>
          {/* TAB 01: Patient Clinical History & EMR Panel */}
          {activeTab === "emr" && (
            <section className="rounded-3xl border border-teal-200/80 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-teal-100 pb-4">
                <div>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-teal-800">
                    01 • Electronic Medical Record (EMR)
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold text-[#0f292e]">
                    Patient Previous Clinical History &amp; Vitals
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {DEMO_PATIENT_IDS.map((pid) => (
                    <button
                      type="button"
                      key={pid}
                      onClick={() => {
                        setInspectId(pid);
                        loadPatientHistory(pid);
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold transition ${
                        inspectId === pid
                          ? "border-teal-700 bg-teal-700 text-white"
                          : "border-teal-200 bg-teal-50/70 text-teal-900 hover:bg-teal-100"
                      }`}
                    >
                      {pid}
                    </button>
                  ))}
                </div>
              </div>

              {inspectedPatient && inspectedClinical ? (
                <div className="mt-5 space-y-5">
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="rounded-2xl border border-teal-100 bg-teal-50/50 p-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-mono text-xs font-bold text-teal-700">
                            {inspectedPatient.patientId}
                          </p>
                          <h3 className="text-lg font-extrabold text-slate-900">
                            {inspectedPatient.name}
                          </h3>
                          <p className="text-xs text-slate-600">
                            {inspectedClinical.age} yrs • {inspectedClinical.gender} •{" "}
                            {inspectedClinical.village}
                          </p>
                        </div>
                        <span className="rounded-xl bg-[#e05a47] px-3 py-1.5 text-sm font-black text-white shadow-sm">
                          {inspectedPatient.bloodGroup}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setBillPatId(inspectedPatient.patientId);
                            switchTab("claim");
                          }}
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-800"
                        >
                          + Bill This Patient
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportModal({
                              title: `In-App IPFS Medical Report — ${inspectedPatient.name}`,
                              subtitle: `CID: ${inspectedPatient.reportIpfsCid}`,
                              badge: "Decrypted Clinical Document",
                              patient: inspectedPatient,
                              clinical: inspectedClinical,
                            })
                          }
                          className="rounded-lg border border-teal-600 px-3 py-1.5 text-xs font-bold text-teal-800 transition hover:bg-teal-50"
                        >
                          Open IPFS Report ↗
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-rose-700">
                        ⚠ Clinical Safety Alerts
                      </p>
                      <div className="mt-2 space-y-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-600">Known Allergies: </span>
                          <span className="font-extrabold text-rose-800">
                            {inspectedClinical.allergies.join(", ")}
                          </span>
                        </div>
                        <div>
                          <span className="font-bold text-slate-600">Chronic Conditions: </span>
                          <span className="font-bold text-slate-800">
                            {inspectedClinical.chronicConditions.join(", ")}
                          </span>
                        </div>
                        <p className="pt-1 leading-relaxed text-slate-700">
                          {inspectedClinical.doctorSummary}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-cyan-100 bg-cyan-50/50 p-4 text-xs">
                      <div className="rounded-xl bg-white p-2.5 shadow-xs">
                        <p className="text-slate-500">Blood Pressure</p>
                        <p className="mt-0.5 text-sm font-black text-teal-900">
                          {inspectedClinical.lastVitals.bp}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 shadow-xs">
                        <p className="text-slate-500">Heart Rate</p>
                        <p className="mt-0.5 text-sm font-black text-[#e05a47]">
                          {inspectedClinical.lastVitals.pulse}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 shadow-xs">
                        <p className="text-slate-500">SpO₂ Level</p>
                        <p className="mt-0.5 text-sm font-black text-cyan-800">
                          {inspectedClinical.lastVitals.spo2}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 shadow-xs">
                        <p className="text-slate-500">Temperature</p>
                        <p className="mt-0.5 text-sm font-black text-slate-800">
                          {inspectedClinical.lastVitals.temp}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-teal-900">
                        Previous Clinical Visits ({inspectedClinical.pastVisits.length})
                      </p>
                      <div className="mt-3 space-y-2.5">
                        {inspectedClinical.pastVisits.length > 0 ? (
                          inspectedClinical.pastVisits.map((v, idx) => (
                            <button
                              type="button"
                              key={idx}
                              onClick={() =>
                                setReportModal({
                                  title: `Past Clinical Visit — ${v.date}`,
                                  subtitle: `${v.hospital} • ${v.doctor}`,
                                  badge: "Historical EMR Record",
                                  visit: v,
                                  patient: inspectedPatient,
                                })
                              }
                              className="w-full rounded-xl border border-teal-100 bg-white p-3 text-left text-xs transition hover:border-teal-400 hover:shadow-sm"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-teal-800">{v.date}</span>
                                <span className="font-semibold text-slate-500">{v.doctor}</span>
                              </div>
                              <p className="mt-1 font-bold text-slate-900">{v.diagnosis}</p>
                              <p className="mt-0.5 text-slate-600">{v.prescription}</p>
                            </button>
                          ))
                        ) : (
                          <p className="text-xs text-slate-500">
                            No historical outpatient visits recorded yet.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-teal-900">
                        On-Chain Yield-Settled Bills for {inspectedPatient.patientId} (
                        {inspectedPatientBills.length})
                      </p>
                      <div className="mt-3 space-y-2.5">
                        {inspectedPatientBills.length > 0 ? (
                          inspectedPatientBills.map((b) => (
                            <button
                              type="button"
                              key={b.id}
                              onClick={() =>
                                setReportModal({
                                  title: `On-Chain Settled Bill #${b.id}`,
                                  subtitle: `Patient: ${b.patientId} • CID: ${b.cid}`,
                                  badge: "AramTrust Verified Payout",
                                  bill: b,
                                  patient: inspectedPatient,
                                })
                              }
                              className="w-full rounded-xl border border-emerald-100 bg-white p-3 text-left text-xs transition hover:border-emerald-400 hover:shadow-sm"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-700">Receipt #{b.id}</span>
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-extrabold text-emerald-800">
                                  {formatUSDC(b.amount)} mUSDC
                                </span>
                              </div>
                              <p className="mt-1 font-bold text-slate-900">{b.treatment}</p>
                              <p className="mt-0.5 font-mono text-[11px] text-teal-700">
                                Click to inspect IPFS proof ↗
                              </p>
                            </button>
                          ))
                        ) : (
                          <p className="text-xs text-slate-500">
                            No on-chain bills settled for this patient yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  Select a patient ID above to inspect clinical records.
                </p>
              )}
            </section>
          )}

          {/* TAB 02: Two Hospital Action Forms */}
          {activeTab === "claim" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleRegisterPatient}
                className="space-y-4 rounded-3xl border border-teal-200/80 bg-white p-6 shadow-sm"
              >
                <div>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-teal-800">
                    02 • Registration
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold text-[#0f292e]">
                    1. Register New Demo Patient (ABHA ID)
                  </h2>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600">
                      Demo Patient ID
                    </label>
                    <input
                      type="text"
                      value={newPatId}
                      onChange={(e) => setNewPatId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600">Blood Group</label>
                    <select
                      value={newPatBlood}
                      onChange={(e) => setNewPatBlood(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm"
                    >
                      {["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600">
                    Patient Name (Demo)
                  </label>
                  <input
                    type="text"
                    value={newPatName}
                    onChange={(e) => setNewPatName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600">
                    Medical Report IPFS CID (Demo Hash)
                  </label>
                  <input
                    type="text"
                    value={newPatCid}
                    onChange={(e) => setNewPatCid(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 font-mono text-xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#0f292e] py-2.5 text-sm font-bold text-white shadow transition hover:bg-slate-900 disabled:opacity-50"
                >
                  {busy ? "Recording On-Chain..." : "Register Patient in UyirCare EMR"}
                </button>
              </form>

              <form
                onSubmit={handleSettleBill}
                className="space-y-4 rounded-3xl border border-teal-200/80 bg-white p-6 shadow-sm"
              >
                <div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-emerald-800">
                    02 • Instant DeFi Claim
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold text-[#0f292e]">
                    2. Submit &amp; Settle Medical Bill via Yield
                  </h2>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-600">Patient ID</label>
                    <div className="flex gap-1.5">
                      {["DEMO-PAT-01", "DEMO-PAT-02", "DEMO-PAT-04"].map((pid) => (
                        <button
                          type="button"
                          key={pid}
                          onClick={() => setBillPatId(pid)}
                          className="rounded-md bg-teal-50 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-800 hover:bg-teal-100"
                        >
                          {pid}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={billPatId}
                    onChange={(e) => setBillPatId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600">
                      Bill Amount (mUSDC)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={billAmount}
                      onChange={(e) => setBillAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600">
                      Bill Receipt IPFS CID
                    </label>
                    <input
                      type="text"
                      value={billCid}
                      onChange={(e) => setBillCid(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600">
                    Treatment &amp; Diagnosis Notes
                  </label>
                  <input
                    type="text"
                    value={treatmentDetails}
                    onChange={(e) => setTreatmentDetails(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm"
                  />
                </div>

                <div className="rounded-xl border border-teal-200 bg-teal-50/80 p-3 text-xs text-teal-950">
                  Hospital Receives: <strong>{billPreview} mUSDC</strong> • Bill Fee:{" "}
                  <strong className="text-emerald-700">0% (Single 5% Harvest Cap)</strong> •
                  Deducted from 60% Healing Pool: <strong>{billPreview} mUSDC</strong>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-gradient-to-r from-teal-700 to-cyan-600 py-2.5 text-sm font-bold text-white shadow transition hover:opacity-95 disabled:opacity-50"
                >
                  {busy ? "Settling via AramTrust..." : "Settle Bill Automatically from Yield"}
                </button>
              </form>
            </div>
          )}

          {/* TAB 03: Doctor Phase 3 Suite */}
          {activeTab === "phase3" && (
            <div>
              <DoctorPhase3Suite />
            </div>
          )}

          {/* TAB 04: All On-Chain Settled Bills Table */}
          {activeTab === "ledger" && (
            <section className="overflow-hidden rounded-3xl border border-teal-200/80 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-100 px-6 py-4">
                <div>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-teal-800">
                    04 • Transparent Audit Trail
                  </span>
                  <h3 className="mt-1 text-base font-extrabold text-[#0f292e]">
                    All On-Chain Settled Hospital Bills ({bills.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Click any bill row or IPFS hash to open the In-App Medical Report Viewer
                  </p>
                </div>
                <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800">
                  In-App IPFS Proof
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-teal-50/70 text-xs uppercase text-teal-900">
                    <tr>
                      <th className="px-6 py-3">Bill #</th>
                      <th className="px-6 py-3">Patient ID</th>
                      <th className="px-6 py-3">Treatment</th>
                      <th className="px-6 py-3">Hospital Wallet</th>
                      <th className="px-6 py-3">Amount Settled</th>
                      <th className="px-6 py-3">In-App IPFS Proof</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-teal-100">
                    {bills.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() =>
                          setReportModal({
                            title: `Medical Bill & IPFS Proof #${b.id}`,
                            subtitle: `Patient ID: ${b.patientId} • Hash: ${b.cid}`,
                            badge: "In-App Verified Clinical Receipt",
                            bill: b,
                          })
                        }
                        className="cursor-pointer transition hover:bg-teal-50/60"
                      >
                        <td className="px-6 py-3.5 font-bold">#{b.id}</td>
                        <td className="px-6 py-3.5 font-mono text-xs font-bold text-teal-800">
                          {b.patientId}
                        </td>
                        <td className="px-6 py-3.5 font-medium">{b.treatment}</td>
                        <td className="px-6 py-3.5 font-mono text-xs text-slate-600">
                          {shortenAddress(b.hospital)}
                        </td>
                        <td className="px-6 py-3.5 font-extrabold text-emerald-700">
                          {formatUSDC(b.amount)} mUSDC
                        </td>
                        <td className="px-6 py-3.5">
                          <span className="inline-block rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 font-mono text-[11px] font-bold text-teal-800">
                            View Report ↗
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </SmoothPanel>

        {/* Guided Workflow Step Bar (01 -> 04 தொடர்ச்சியான வழிகாட்டுதல்) */}
        <div className="flex items-center justify-between pt-2">
          {prevMenu ? (
            <button
              type="button"
              onClick={() => switchTab(prevMenu.id)}
              className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-white px-4 py-2 text-xs font-bold text-teal-900 shadow-xs transition hover:bg-teal-50"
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
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-800"
            >
              Next: {nextMenu.step} {nextMenu.label} →
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchTab("emr")}
              className="inline-flex items-center gap-2 rounded-xl border border-teal-200 bg-white px-4 py-2 text-xs font-bold text-teal-900 shadow-xs transition hover:bg-teal-50"
            >
              ↺ Back to 01 EMR &amp; History
            </button>
          )}
        </div>
      </div>

      {/* Center Pop-up Modal: In-App Demo Medical Report Viewer */}
      <DetailModal
        open={Boolean(reportModal)}
        onClose={() => setReportModal(null)}
        title={reportModal?.title}
        subtitle={reportModal?.subtitle}
        badge={reportModal?.badge}
        accent="medical"
      >
        {reportModal?.visit && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl bg-teal-50 p-4">
              <p className="text-xs font-bold uppercase text-teal-800">Diagnosis</p>
              <p className="mt-1 text-lg font-extrabold text-slate-900">
                {reportModal.visit.diagnosis}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold uppercase text-slate-500">
                Prescription &amp; Clinical Orders
              </p>
              <p className="mt-1 font-medium text-slate-800">
                {reportModal.visit.prescription}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Encrypted IPFS Reference</p>
              <p className="font-mono text-xs font-bold text-teal-800">
                {reportModal.visit.cid}
              </p>
            </div>
          </div>
        )}

        {reportModal?.bill && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-xs font-bold uppercase text-emerald-800">
                Settled Medical Treatment
              </p>
              <p className="mt-1 text-lg font-extrabold text-slate-900">
                {reportModal.bill.treatment}
              </p>
              <p className="mt-1 text-2xl font-black text-emerald-700">
                {formatUSDC(reportModal.bill.amount)} mUSDC
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Patient ID</p>
                <p className="font-mono font-bold">{reportModal.bill.patientId}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Bill Settlement Fee</p>
                <p className="font-bold text-emerald-700">
                  0.00 mUSDC (Single 5% Harvest Cap)
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Hospital Payout Wallet</p>
                <p className="break-all font-mono text-xs font-bold">
                  {reportModal.bill.hospital}
                </p>
              </div>
              <div className="col-span-2 rounded-xl bg-slate-50 p-3">
                <p className="text-xs text-slate-500">In-App Verified IPFS Hash</p>
                <p className="break-all font-mono text-xs font-bold text-teal-800">
                  {reportModal.bill.cid}
                </p>
              </div>
            </div>
          </div>
        )}

        {reportModal?.clinical && !reportModal?.visit && !reportModal?.bill && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl bg-teal-50 p-4">
              <p className="text-xs font-bold uppercase text-teal-800">
                Decrypted Clinical Summary
              </p>
              <p className="mt-1 leading-relaxed text-slate-800">
                {reportModal.clinical.doctorSummary}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-rose-50 p-3">
                <p className="text-xs font-bold text-rose-700">Allergies</p>
                <p className="font-extrabold text-rose-900">
                  {reportModal.clinical.allergies.join(", ")}
                </p>
              </div>
              <div className="rounded-xl bg-cyan-50 p-3">
                <p className="text-xs font-bold text-cyan-800">Latest Vitals</p>
                <p className="font-bold text-slate-900">
                  BP {reportModal.clinical.lastVitals.bp} • SpO₂{" "}
                  {reportModal.clinical.lastVitals.spo2}
                </p>
              </div>
            </div>
          </div>
        )}
      </DetailModal>

      {/* iPhone-Style Floating Glass Command Dock */}
      <FloatingCommandDock
        items={hospitalMenu}
        activeId={activeTab}
        onChange={switchTab}
        accent="teal"
        scrollTargetRef={workspaceRef}
      />
    </div>
  );
}