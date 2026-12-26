import RealPatientQrCard from "@/components/RealPatientQrCard";
import FloatingCommandDock, { SmoothPanel } from "@/components/FloatingCommandDock";
import { useEffect, useRef, useState } from "react";
import { getReadContracts, formatUSDC, shortenAddress } from "@/utils/web3";
import { getClinicalProfile } from "@/utils/demoClinicalHistory";
import DetailModal from "@/components/DetailModal";

const TAB_ORDER = ["sanctuary", "qr", "audit"];

export default function PatientPortal() {
  const [searchId, setSearchId] = useState("DEMO-PAT-02");
  const [patient, setPatient] = useState(null);
  const [clinical, setClinical] = useState(null);
  const [allBills, setAllBills] = useState([]);
  const [patientBills, setPatientBills] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [loading, setLoading] = useState(false);

  // Direction-aware iOS Floating Dock State
  const [tabState, setTabState] = useState({ id: "sanctuary", dir: 1 });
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

  // Center Pop-up Modal State
  const [activeModal, setActiveModal] = useState(null);

  async function lookupPatient(targetId = searchId) {
    try {
      setLoading(true);
      setErrorMsg("");
      const { core } = getReadContracts();
      const [patData, billsRaw] = await Promise.all([
        core.patients(targetId.trim()),
        core.getAllBills(),
      ]);

      const formattedBills = billsRaw.map((b) => ({
        id: Number(b.billId),
        patientId: b.patientId,
        hospital: b.hospital,
        treatment: b.treatmentDetails,
        amount: b.amount,
        cid: b.billIpfsCid,
        timestamp: Number(b.timestamp),
      }));

      setAllBills(formattedBills);

      if (!patData.exists) {
        setPatient(null);
        setClinical(null);
        setPatientBills([]);
        setErrorMsg(
          `No demo patient found for ID "${targetId}". Try DEMO-PAT-01 to DEMO-PAT-05.`
        );
        return;
      }

      setPatient({
        patientId: patData.patientId,
        name: patData.name,
        bloodGroup: patData.bloodGroup,
        reportIpfsCid: patData.reportIpfsCid,
      });
      setClinical(getClinicalProfile(patData.patientId));
      setPatientBills(
        formattedBills.filter(
          (b) => b.patientId.toLowerCase() === targetId.trim().toLowerCase()
        )
      );
    } catch (err) {
      setErrorMsg("Unable to connect to Hardhat local node (http://127.0.0.1:8545).");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    lookupPatient("DEMO-PAT-02");
  }, []);

  function handleSearchSubmit(e) {
    e.preventDefault();
    lookupPatient(searchId);
  }

  const patientMenu = [
    {
      id: "sanctuary",
      step: "01",
      icon: "🛡️",
      label: "Care Card & SMS",
      shortLabel: "Card",
      badge: patientBills.length,
    },
    {
      id: "qr",
      step: "02",
      icon: "📱",
      label: "Live QR Pass",
      shortLabel: "QR",
    },
    {
      id: "audit",
      step: "03",
      icon: "📊",
      label: "Public Audit Log",
      shortLabel: "Audit",
      badge: allBills.length,
    },
  ];

  const currentTabIndex = TAB_ORDER.indexOf(activeTab);
  const prevMenu = currentTabIndex > 0 ? patientMenu[currentTabIndex - 1] : null;
  const nextMenu =
    currentTabIndex < patientMenu.length - 1 ? patientMenu[currentTabIndex + 1] : null;

  return (
    <div className="space-y-6 pb-28">
      {/* Reassuring Healing Sanctuary Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#b84c28] via-[#cf6638] to-[#d98a4e] p-7 text-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Patient Care Sanctuary • Zero Wallet Needed
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight">
              You Are Protected. Your Care Is Covered.
            </h1>
            <p className="text-sm text-orange-50/95">
              Every verified treatment bill is settled automatically by AramTrust DeFi yield.
              No crypto wallet, no hidden charges, and ₹0 patient co-pay. Click any SMS receipt or
              medical record below to inspect full proof in center view.
            </p>
          </div>
          <div className="rounded-2xl border border-white/25 bg-white/15 px-5 py-4 text-center backdrop-blur-md">
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-100">
              Patient Out-of-Pocket
            </p>
            <p className="mt-1 text-3xl font-black text-white">₹0</p>
            <p className="text-[11px] text-orange-100">100% Yield-Backed Care</p>
          </div>
        </div>
      </section>

      {/* Patient ID Lookup Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-center gap-3 rounded-2xl border border-orange-200/80 bg-white p-5 shadow-sm"
      >
        <input
          type="text"
          value={searchId}
          onChange={(e) => setSearchId(e.target.value)}
          placeholder="Enter Demo Patient ID (e.g., DEMO-PAT-01)"
          className="min-w-[240px] flex-1 rounded-xl border border-orange-200 bg-[#fffaf5] px-4 py-2.5 text-sm font-semibold text-[#32211a] focus:border-[#c85a32] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-gradient-to-r from-[#c85a32] to-[#d97742] px-6 py-2.5 text-sm font-bold text-white shadow-md hover:opacity-95"
        >
          {loading ? "Searching..." : "View My Care Record"}
        </button>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 pt-1 text-xs text-stone-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">Quick Demo Patients:</span>
            {["DEMO-PAT-01", "DEMO-PAT-02", "DEMO-PAT-03", "DEMO-PAT-04", "DEMO-PAT-05"].map(
              (id) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => {
                    setSearchId(id);
                    lookupPatient(id);
                  }}
                  className={`rounded-lg border px-2.5 py-1 font-mono font-bold transition ${
                    searchId === id
                      ? "border-[#c85a32] bg-[#c85a32] text-white"
                      : "border-orange-200 bg-orange-50/70 text-[#8a3a1e] hover:bg-orange-100"
                  }`}
                >
                  {id}
                </button>
              )
            )}
          </div>
          <span className="hidden lg:inline text-[11px] font-semibold text-[#9c4221]/80">
            Press 1–3 to switch views
          </span>
        </div>
      </form>

      {/* Workspace Anchor */}
      <div ref={workspaceRef} className="scroll-mt-4 space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            {errorMsg}
          </div>
        )}

        <SmoothPanel activeKey={activeTab} direction={tabDirection}>
          {/* TAB 01: Patient Digital Card + Clickable SMS Confirmation Cards */}
          {activeTab === "sanctuary" && (
            <div>
              {patient ? (
                <div className="grid gap-6 lg:grid-cols-2">
                  {/* Warm Offline QR Health Card */}
                  <div
                    onClick={() =>
                      setActiveModal({
                        type: "card",
                        title: `${patient.name} — Verified ABHA Care Pass`,
                        subtitle: `Patient ID: ${patient.patientId} • ${clinical?.village || "Erode"}`,
                        badge: "Offline Rural QR Identity",
                        data: { patient, clinical },
                      })
                    }
                    className="cursor-pointer rounded-3xl bg-gradient-to-br from-[#3d251e] via-[#5c3324] to-[#2e4739] p-6 text-white shadow-lg transition hover:-translate-y-1 hover:shadow-2xl"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                          01 • UyirCare Safe-Care Card (Click to Expand)
                        </p>
                        <h2 className="mt-1 text-2xl font-extrabold">{patient.name}</h2>
                        <p className="mt-0.5 font-mono text-sm text-orange-200">
                          ID: {patient.patientId} • {clinical?.age} yrs ({clinical?.gender})
                        </p>
                        <p className="mt-1 text-xs text-emerald-200">{clinical?.village}</p>
                      </div>
                      <div className="rounded-xl bg-white p-2 text-center text-slate-900 shadow">
                        <div className="grid h-14 w-14 grid-cols-4 gap-0.5 bg-slate-900 p-1">
                          {Array.from({ length: 16 }).map((_, idx) => (
                            <span
                              key={idx}
                              className={idx % 3 === 0 || idx % 5 === 0 ? "bg-white" : "bg-slate-900"}
                            />
                          ))}
                        </div>
                        <p className="mt-1 text-[9px] font-bold">OFFLINE QR</p>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/15 pt-4 text-xs">
                      <div>
                        <p className="text-orange-200/80">Blood Group</p>
                        <p className="mt-0.5 text-base font-black text-amber-300">
                          {patient.bloodGroup}
                        </p>
                      </div>
                      <div>
                        <p className="text-orange-200/80">Known Allergies</p>
                        <p className="mt-0.5 font-bold text-rose-200">
                          {clinical?.allergies?.join(", ")}
                        </p>
                      </div>
                      <div>
                        <p className="text-orange-200/80">Encrypted Report</p>
                        <p className="mt-0.5 truncate font-mono text-[11px] text-emerald-200">
                          {patient.reportIpfsCid}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Clickable SMS Confirmation Cards */}
                  <div className="rounded-3xl border border-orange-200/80 bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-extrabold uppercase tracking-wide text-[#32211a]">
                          Simulated Feature-Phone SMS Confirmation
                        </h3>
                        <p className="text-xs text-stone-500">
                          Click any SMS card to open full verified receipt in center screen
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">
                        SMS Verified
                      </span>
                    </div>

                    {patientBills.length > 0 ? (
                      <div className="mt-4 space-y-3">
                        {patientBills.map((bill) => (
                          <button
                            type="button"
                            key={bill.id}
                            onClick={() =>
                              setActiveModal({
                                type: "sms",
                                title: `SMS Settlement Receipt #${bill.id}`,
                                subtitle: `${patient.name} (${patient.patientId})`,
                                badge: "100% Settled via AramTrust Yield",
                                data: { bill, patient },
                              })
                            }
                            className="group w-full rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50/70 p-4 text-left text-sm text-emerald-950 transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
                          >
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-extrabold text-emerald-700">
                                SMS from UYIRCARE • Receipt #{bill.id}
                              </p>
                              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shadow-sm group-hover:bg-emerald-600 group-hover:text-white">
                                Click to Expand ↗
                              </span>
                            </div>
                            <p className="mt-1.5 leading-relaxed">
                              &ldquo;Dear <strong>{patient.name}</strong> ({patient.patientId}), your
                              hospital bill of <strong>{formatUSDC(bill.amount)} mUSDC</strong> for{" "}
                              <em>{bill.treatment}</em> has been 100% settled via AramTrust DeFi Yield.
                              Patient Co-Pay: <strong>₹0</strong>.&rdquo;
                            </p>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="mt-4 rounded-2xl border border-orange-200 bg-orange-50/70 p-4 text-sm text-stone-700">
                        No hospital bills settled for <strong>{patient.patientId}</strong> yet. Visit the{" "}
                        <strong>Medical Portal</strong> to settle a demo bill and generate an instant SMS
                        confirmation here.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-3xl border border-orange-200 bg-white p-8 text-center text-sm text-stone-600 shadow-sm">
                  Select a Demo Patient ID above to load their Safe-Care Card and SMS Receipts.
                </div>
              )}
            </div>
          )}

          {/* TAB 02: Real Scannable Patient QR Pass */}
          {activeTab === "qr" && (
            <div>
              <RealPatientQrCard />
            </div>
          )}

          {/* TAB 03: Public Transparency Audit Ledger */}
          {activeTab === "audit" && (
            <section className="overflow-hidden rounded-3xl border border-orange-200/80 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-100 px-6 py-4">
                <div>
                  <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase text-[#9c4221]">
                    03 • Public Transparency
                  </span>
                  <h3 className="mt-1 text-base font-extrabold text-[#32211a]">
                    Public On-Chain Healthcare Funding Audit Log ({allBills.length})
                  </h3>
                  <p className="text-xs text-stone-500">
                    Click any funded treatment row to inspect verified blockchain receipt
                  </p>
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                  100% Open Transparency
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-orange-50/70 text-xs uppercase text-stone-600">
                    <tr>
                      <th className="px-6 py-3">Receipt #</th>
                      <th className="px-6 py-3">Patient ID</th>
                      <th className="px-6 py-3">Treatment</th>
                      <th className="px-6 py-3">Verified Hospital</th>
                      <th className="px-6 py-3">Funded by Yield</th>
                      <th className="px-6 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-orange-100">
                    {allBills.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() =>
                          setActiveModal({
                            type: "bill",
                            title: `Verified Care Receipt #${b.id}`,
                            subtitle: `Patient ID: ${b.patientId}`,
                            badge: "On-Chain Public Audit Proof",
                            data: b,
                          })
                        }
                        className="cursor-pointer transition hover:bg-orange-50/70"
                      >
                        <td className="px-6 py-3.5 font-bold">#{b.id}</td>
                        <td className="px-6 py-3.5 font-mono text-xs font-bold text-[#b84c28]">
                          {b.patientId}
                        </td>
                        <td className="px-6 py-3.5 font-medium">{b.treatment}</td>
                        <td className="px-6 py-3.5 font-mono text-xs text-stone-600">
                          {shortenAddress(b.hospital)}
                        </td>
                        <td className="px-6 py-3.5 font-extrabold text-emerald-700">
                          {formatUSDC(b.amount)} mUSDC
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <span className="rounded-lg bg-orange-100 px-2.5 py-1 text-xs font-bold text-[#9c4221]">
                            Inspect ↗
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

        {/* Guided Step Navigation Bar */}
        <div className="flex items-center justify-between pt-2">
          {prevMenu ? (
            <button
              type="button"
              onClick={() => switchTab(prevMenu.id)}
              className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-white px-4 py-2 text-xs font-bold text-[#8a3a1e] shadow-xs transition hover:bg-orange-50"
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
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#c85a32] to-[#d97742] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
            >
              Next: {nextMenu.step} {nextMenu.label} →
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchTab("sanctuary")}
              className="inline-flex items-center gap-2 rounded-xl border border-orange-200 bg-white px-4 py-2 text-xs font-bold text-[#8a3a1e] shadow-xs transition hover:bg-orange-50"
            >
              ↺ Back to 01 Care Card &amp; SMS
            </button>
          )}
        </div>
      </div>

      {/* Center-Screen Pop-Up Modal */}
      <DetailModal
        open={Boolean(activeModal)}
        onClose={() => setActiveModal(null)}
        title={activeModal?.title}
        subtitle={activeModal?.subtitle}
        badge={activeModal?.badge}
        accent="warm"
      >
        {activeModal?.type === "sms" && (
          <div className="space-y-4">
            <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50 p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Official SMS Message Delivered to Feature Phone
              </p>
              <p className="mt-2 text-base leading-relaxed text-emerald-950">
                &ldquo;Dear <strong>{activeModal.data.patient.name}</strong> (
                {activeModal.data.patient.patientId}), your hospital bill of{" "}
                <strong>{formatUSDC(activeModal.data.bill.amount)} mUSDC</strong> for{" "}
                <em>{activeModal.data.bill.treatment}</em> has been 100% settled via AramTrust
                DeFi Yield. Patient Co-Pay: <strong>₹0</strong>.&rdquo;
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Settlement Source</p>
                <p className="font-bold text-stone-900">AramTrust Yield Pool</p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Patient Co-Pay</p>
                <p className="font-extrabold text-emerald-700">₹0 (100% Free)</p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Hospital Wallet</p>
                <p className="font-mono text-xs font-semibold text-stone-800">
                  {activeModal.data.bill.hospital}
                </p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">IPFS Receipt Hash</p>
                <p className="truncate font-mono text-xs font-semibold text-stone-800">
                  {activeModal.data.bill.cid}
                </p>
              </div>
            </div>
          </div>
        )}

        {activeModal?.type === "card" && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl bg-orange-50 p-4">
              <p className="text-xs font-bold uppercase text-[#9c4221]">
                Clinical Care Summary
              </p>
              <p className="mt-1 text-stone-800">
                {activeModal.data.clinical?.doctorSummary}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Blood Pressure</p>
                <p className="font-bold">{activeModal.data.clinical?.lastVitals?.bp}</p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">SpO₂ / Pulse</p>
                <p className="font-bold">
                  {activeModal.data.clinical?.lastVitals?.spo2} •{" "}
                  {activeModal.data.clinical?.lastVitals?.pulse}
                </p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Chronic Conditions</p>
                <p className="font-bold">
                  {activeModal.data.clinical?.chronicConditions?.join(", ")}
                </p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Allergies</p>
                <p className="font-bold text-rose-700">
                  {activeModal.data.clinical?.allergies?.join(", ")}
                </p>
              </div>
            </div>
          </div>
        )}

        {activeModal?.type === "bill" && (
          <div className="space-y-4 text-sm">
            <div className="rounded-2xl bg-emerald-50 p-4">
              <p className="text-xs font-bold uppercase text-emerald-700">
                Verified Treatment Funded
              </p>
              <p className="mt-1 text-lg font-extrabold text-emerald-950">
                {activeModal.data.treatment}
              </p>
              <p className="mt-1 text-2xl font-black text-emerald-700">
                {formatUSDC(activeModal.data.amount)} mUSDC
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Patient ID</p>
                <p className="font-mono font-bold">{activeModal.data.patientId}</p>
              </div>
              <div className="rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Receipt IPFS Proof</p>
                <p className="truncate font-mono text-xs font-bold">{activeModal.data.cid}</p>
              </div>
              <div className="col-span-2 rounded-xl bg-stone-50 p-3">
                <p className="text-xs text-stone-500">Verified Hospital Address</p>
                <p className="break-all font-mono text-xs font-semibold">
                  {activeModal.data.hospital}
                </p>
              </div>
            </div>
          </div>
        )}
      </DetailModal>

      {/* High-Contrast Dark Glass Floating Dock (Amber Accent) */}
      <FloatingCommandDock
        items={patientMenu}
        activeId={activeTab}
        onChange={switchTab}
        accent="amber"
        scrollTargetRef={workspaceRef}
      />
    </div>
  );
}
