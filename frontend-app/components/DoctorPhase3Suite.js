import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  MEDICAL_PROBLEM_TREE,
  MIN_MAJOR_TREATMENT_INR,
  inrToMusdc,
} from "@/utils/medicalProblems";

const DEMO_PATIENTS = ["DEMO-PAT-01", "DEMO-PAT-02", "DEMO-PAT-03", "DEMO-PAT-04", "DEMO-PAT-05"];

function extractPatientIdFromQr(text) {
  if (!text) return null;
  const match = text.match(/UYIRCARE-ABHA:([A-Z0-9-]+)/i);
  if (match && match[1]) return match[1].toUpperCase();
  const fallback = text.match(/(DEMO-PAT-\d+)/i);
  if (fallback && fallback[1]) return fallback[1].toUpperCase();
  return null;
}

export default function DoctorPhase3Suite() {
  const [activeTab, setActiveTab] = useState("upload"); // upload | trauma | qr
  const [selectedPatientId, setSelectedPatientId] = useState("DEMO-PAT-01");
  const [patientDbRecord, setPatientDbRecord] = useState(null);

  // Hierarchical Problem Upload State
  const [categoryId, setCategoryId] = useState(MEDICAL_PROBLEM_TREE[0].categoryId);
  const [subProblemId, setSubProblemId] = useState(MEDICAL_PROBLEM_TREE[0].subProblems[0].id);
  const [severity, setSeverity] = useState("High");
  const [estimatedCostInr, setEstimatedCostInr] = useState("32000");
  const [nablLabRef, setNablLabRef] = useState("NABL-SCAN-ERODE-2026-884");
  const [gstInvoiceRef, setGstInvoiceRef] = useState("GST-IMPLANT-TN-4410");
  const [doctorName, setDoctorName] = useState("Dr. Aravind S, MS Ortho");
  const [hospitalName, setHospitalName] = useState("Erode Demo General Hospital");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [shareForResearch, setShareForResearch] = useState(false);

  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [liveUsdInr, setLiveUsdInr] = useState(85);

  // 15-Minute Trauma Break-Glass State
  const [traumaReason, setTraumaReason] = useState("Road Traffic Accident — Patient Unconscious in ER");
  const [traumaSession, setTraumaSession] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [traumaError, setTraumaError] = useState("");
  const [traumaBusy, setTraumaBusy] = useState(false);

  // Real QR Scanner State (Image Upload + Webcam)
  const [qrDecodedRaw, setQrDecodedRaw] = useState("");
  const [qrStatus, setQrStatus] = useState("");
  const [qrError, setQrError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const currentCategory =
    MEDICAL_PROBLEM_TREE.find((c) => c.categoryId === categoryId) || MEDICAL_PROBLEM_TREE[0];
  const currentSubProblem =
    currentCategory.subProblems.find((s) => s.id === subProblemId) ||
    currentCategory.subProblems[0];

  async function fetchPatientDb(pid) {
    try {
      const res = await fetch(`/api/reports?patientId=${encodeURIComponent(pid)}`);
      const data = await res.json();
      if (data?.ok) {
        setPatientDbRecord(data.patient);
      }
    } catch (err) {
      console.warn("DB fetch warning:", err);
    }
  }

  useEffect(() => {
    fetchPatientDb(selectedPatientId);
  }, [selectedPatientId]);

  useEffect(() => {
    fetch("/api/live-rates")
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok && d.usdToInr) setLiveUsdInr(d.usdToInr);
      })
      .catch(() => {});
    const onRate = (e) => {
      if (e?.detail) setLiveUsdInr(e.detail);
    };
    window.addEventListener("uyircare-rate-change", onRate);
    return () => window.removeEventListener("uyircare-rate-change", onRate);
  }, []);


  // Countdown Timer for 15-Min Break-Glass
  useEffect(() => {
    if (!traumaSession || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTraumaSession(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [traumaSession, secondsLeft]);

  // Cleanup webcam on unmount or tab change
  function stopCamera() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    return () => stopCamera();
  }, []);

  function handleCategoryChange(newCatId) {
    setCategoryId(newCatId);
    const cat = MEDICAL_PROBLEM_TREE.find((c) => c.categoryId === newCatId);
    if (cat && cat.subProblems.length > 0) {
      setSubProblemId(cat.subProblems[0].id);
      setEstimatedCostInr(String(cat.subProblems[0].minInr));
    }
  }

  function handleSubProblemChange(newSubId) {
    setSubProblemId(newSubId);
    const sub = currentCategory.subProblems.find((s) => s.id === newSubId);
    if (sub) setEstimatedCostInr(String(sub.minInr));
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    setUploadStatus("");
    setUploadError("");
    setSubmitting(true);

    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedPatientId,
          doctorName,
          hospitalName,
          categoryId,
          subProblemId,
          severity,
          estimatedCostInr: Number(estimatedCostInr),
          nablLabRef,
          gstInvoiceRef,
          clinicalNotes,
          shareForResearch,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUploadError(data.error || "Failed to save clinical report.");
      } else {
        setUploadStatus(data.message);
        setClinicalNotes("");
        await fetchPatientDb(selectedPatientId);
      }
    } catch (err) {
      setUploadError(err.message || "Network error while saving report.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTriggerBreakGlass(e) {
    e.preventDefault();
    setTraumaError("");
    setTraumaBusy(true);
    try {
      const res = await fetch("/api/emergency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: selectedPatientId,
          doctorName,
          hospitalName,
          reason: traumaReason,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTraumaError(data.error || "Break-Glass access failed.");
      } else {
        setTraumaSession(data);
        setSecondsLeft(15 * 60);
      }
    } catch (err) {
      setTraumaError(err.message || "Error contacting emergency audit API.");
    } finally {
      setTraumaBusy(false);
    }
  }

  function handleQrDecoded(rawText) {
    setQrDecodedRaw(rawText);
    setQrError("");
    const extractedId = extractPatientIdFromQr(rawText);
    if (extractedId) {
      setSelectedPatientId(extractedId);
      setQrStatus(`QR Verified! Patient ${extractedId} loaded directly from Persistent Database.`);
      stopCamera();
    } else {
      setQrStatus("QR Scanned, but no UyirCare ABHA ID found in payload.");
    }
  }

  function handleQrImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setQrError("");
    setQrStatus("Decoding QR image...");

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code && code.data) {
          handleQrDecoded(code.data);
        } else {
          setQrStatus("");
          setQrError("Could not detect a valid QR code in this image. Please upload a clear UyirCare QR PNG.");
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  async function startCameraScanner() {
    setQrError("");
    setQrStatus("Starting camera...");
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setQrError("Camera API unavailable in this browser context. Use 'Upload QR PNG Image' instead.");
        setQrStatus("");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setQrStatus("Point a UyirCare Patient QR Card at the camera...");

      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute("playsinline", true);
        videoRef.current.play();

        const tick = () => {
          if (!videoRef.current || !canvasRef.current || !streamRef.current) return;
          if (videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
            const canvas = canvasRef.current;
            const ctx = canvas.getContext("2d");
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code && code.data) {
              handleQrDecoded(code.data);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }, 200);
    } catch (err) {
      setQrStatus("");
      setQrError(`Camera permission denied or no webcam found (${err.message}). Use QR PNG Upload below.`);
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  return (
    <section className="overflow-hidden rounded-3xl border-2 border-teal-200 bg-white shadow-xl">
      {/* Top Clinical Header + Patient Selector */}
      <div className="bg-gradient-to-r from-[#0a4c52] via-[#0d656d] to-[#0e7490] px-6 py-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-teal-50">
              Clinical Suite • Persistent DB + Trauma Break-Glass + Real QR
            </span>
            <h2 className="mt-1.5 text-2xl font-black tracking-tight">
              Doctor Structured EMR &amp; Emergency Workspace
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-teal-100">Active Patient:</span>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="rounded-xl border border-teal-300/40 bg-slate-950/35 px-3.5 py-2 text-xs font-black text-white focus:outline-none"
            >
              {DEMO_PATIENTS.map((pid) => (
                <option key={pid} value={pid} className="text-slate-900">
                  {pid}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab("upload");
            }}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "upload"
                ? "bg-white text-teal-950 shadow"
                : "bg-white/15 text-teal-50 hover:bg-white/25"
            }`}
          >
            🩺 Structured Problem &amp; DB Report Upload
          </button>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setActiveTab("trauma");
            }}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "trauma"
                ? "bg-rose-600 text-white shadow"
                : "bg-rose-500/30 text-rose-50 hover:bg-rose-500/45"
            }`}
          >
            🚨 15-Min Trauma Break-Glass
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("qr")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "qr"
                ? "bg-amber-400 text-slate-950 shadow"
                : "bg-white/15 text-teal-50 hover:bg-white/25"
            }`}
          >
            📷 Scan Patient QR Card
          </button>
        </div>
      </div>

      {/* TAB 1: HIERARCHICAL PROBLEM LIST + PERMANENT DB REPORT UPLOAD */}
      {activeTab === "upload" && (
        <div className="grid gap-6 p-6 lg:grid-cols-12">
          <form onSubmit={handleReportSubmit} className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-3.5 text-xs text-teal-950">
              <strong>UyirCare Policy Guard:</strong> Only <strong>Major IPD / Surgical Treatments ≥ ₹{MIN_MAJOR_TREATMENT_INR.toLocaleString("en-IN")}</strong> qualify for AramTrust Yield. Minor OPD fever/cold under ₹15,000 is automatically blocked.
            </div>

            {uploadStatus && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900">
                ✔ {uploadStatus}
              </div>
            )}
            {uploadError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-bold text-rose-900">
                ⚠ {uploadError}
              </div>
            )}

            {/* Hierarchical Main Category -> Sub-Problem */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  1. Main Medical Problem Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-teal-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-900"
                >
                  {MEDICAL_PROBLEM_TREE.map((cat) => (
                    <option key={cat.categoryId} value={cat.categoryId}>
                      {cat.categoryLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  2. Specific Sub-Problem (Body Part / Procedure)
                </label>
                <select
                  value={subProblemId}
                  onChange={(e) => handleSubProblemChange(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-teal-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-900"
                >
                  {currentCategory.subProblems.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Cost + Tariff Cap + Severity */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Estimated Major Cost (INR ₹)
                </label>
                <input
                  type="number"
                  value={estimatedCostInr}
                  onChange={(e) => setEstimatedCostInr(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-teal-200 px-3 py-2 text-sm font-black text-slate-900"
                />
                <p className="mt-1 text-[11px] font-semibold text-teal-800">
                  Cap: ₹{currentSubProblem.maxCapInr.toLocaleString("en-IN")} (≈{" "}
                  {inrToMusdc(estimatedCostInr, liveUsdInr)} mUSDC)
                </p>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Clinical Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-teal-200 px-3 py-2.5 text-xs font-bold text-slate-900"
                >
                  <option value="Critical">Critical (Immediate Surgery)</option>
                  <option value="High">High (IPD Admission)</option>
                  <option value="Moderate">Moderate (Planned Procedure)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Attending Doctor
                </label>
                <input
                  type="text"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-teal-200 px-3 py-2 text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            {/* Anti-Collusion 3rd-Party Lab & GST Proof */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Independent 3rd-Party NABL Scan / Lab Ref *
                </label>
                <input
                  type="text"
                  value={nablLabRef}
                  onChange={(e) => setNablLabRef(e.target.value)}
                  placeholder="e.g. NABL-MRI-ERODE-901"
                  className="mt-1.5 w-full rounded-xl border border-teal-200 px-3 py-2 font-mono text-xs font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Implant / Surgical GST Invoice Ref
                </label>
                <input
                  type="text"
                  value={gstInvoiceRef}
                  onChange={(e) => setGstInvoiceRef(e.target.value)}
                  placeholder="e.g. GST-TN-2026-441"
                  className="mt-1.5 w-full rounded-xl border border-teal-200 px-3 py-2 font-mono text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700">
                Full Operative / Clinical Diagnosis Notes *
              </label>
              <textarea
                rows={3}
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Enter surgical diagnosis, imaging findings, and discharge treatment plan..."
                className="mt-1.5 w-full rounded-xl border border-teal-200 px-3.5 py-2.5 text-xs font-medium text-slate-900"
              />
            </div>

            {/* Optional Anonymized Research Commission Checkbox */}
            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4">
              <input
                type="checkbox"
                checked={shareForResearch}
                onChange={(e) => setShareForResearch(e.target.checked)}
                className="mt-1 h-4 w-4 accent-emerald-700"
              />
              <div className="text-xs">
                <p className="font-extrabold text-emerald-950">
                  Optional: Share 100% Anonymized Case for Medical Research (+₹
                  {currentSubProblem.researchCommissionInr} Commission)
                </p>
                <p className="mt-0.5 text-emerald-800">
                  DPDP Safe: Patient Name, ABHA ID, and Village are completely stripped before
                  saving to Research Pool. Split: 50% AramTrust Healing Pool / 50% Hospital Incentive.
                </p>
              </div>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-gradient-to-r from-teal-700 to-cyan-600 px-6 py-3 text-xs font-black text-white shadow-md hover:brightness-105 disabled:opacity-50"
              >
                {submitting
                  ? "Saving to Patient Database..."
                  : `Save Permanent Clinical Report under ${selectedPatientId}`}
              </button>

              <button
                type="button"
                onClick={() => {
                  setEstimatedCostInr("2000");
                  setClinicalNotes("Normal seasonal fever and cold OPD test");
                }}
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                🧪 Test ₹2,000 Fever Block
              </button>
            </div>
          </form>

          {/* Right Panel: Permanent Saved DB History for Selected Patient */}
          <div className="rounded-2xl border border-teal-200 bg-slate-50 p-5 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-teal-100 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-teal-800">
                  Persistent Database Record
                </p>
                <h3 className="text-base font-black text-slate-900">{selectedPatientId}</h3>
              </div>
              <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold text-teal-900">
                {patientDbRecord?.clinicalReports?.length || 0} Saved Reports
              </span>
            </div>

            {patientDbRecord && (
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white p-2.5 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500">DEMOGRAPHICS</span>
                  <p className="font-bold text-slate-900">
                    {patientDbRecord.age} yrs • {patientDbRecord.gender}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-50 p-2.5 shadow-sm">
                  <span className="text-[10px] font-bold text-rose-600">ALLERGIES</span>
                  <p className="font-extrabold text-rose-800">
                    {(patientDbRecord.allergies || ["None"]).join(", ")}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-4 max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {(patientDbRecord?.clinicalReports || []).map((rep) => (
                <div
                  key={rep.reportId}
                  className="rounded-xl border border-teal-100 bg-white p-3.5 text-xs shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-teal-900">{rep.subProblemLabel}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold">
                      {rep.reportId}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{rep.clinicalNotes}</p>
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-500">
                    <span>₹{Number(rep.estimatedCostInr || 0).toLocaleString("en-IN")}</span>
                    <span>• NABL: {rep.nablLabRef}</span>
                    {rep.shareForResearch && (
                      <span className="rounded bg-emerald-100 px-1.5 text-emerald-800">
                        +Research Pool
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 15-MINUTE TRAUMA EMERGENCY BREAK-GLASS */}
      {activeTab === "trauma" && (
        <div className="space-y-5 p-6">
          <div className="rounded-2xl border border-rose-300 bg-rose-50 p-5">
            <h3 className="text-lg font-black text-rose-950">
              🚨 15-Minute Trauma Emergency Break-Glass Protocol
            </h3>
            <p className="mt-1 text-xs text-rose-900">
              Use ONLY when a patient arrives unconscious in a trauma emergency and cannot provide
              consent. Unlocks Allergies, Chronic Conditions &amp; Critical Vitals for strictly{" "}
              <strong>15 minutes</strong>, triggers an instant <strong>Family SMS Alert</strong>,
              and writes a permanent record to the <strong>Admin Audit Console</strong>.
            </p>
          </div>

          {traumaError && (
            <div className="rounded-xl border border-rose-300 bg-rose-100 p-3 text-xs font-bold text-rose-900">
              ⚠ {traumaError}
            </div>
          )}

          {!traumaSession ? (
            <form onSubmit={handleTriggerBreakGlass} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">
                    Target Patient ABHA ID
                  </label>
                  <input
                    type="text"
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value.toUpperCase())}
                    className="mt-1.5 w-full rounded-xl border border-rose-200 px-3.5 py-2.5 font-mono text-sm font-black text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700">
                    ER Trauma Officer Name
                  </label>
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-rose-200 px-3.5 py-2.5 text-sm font-bold text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700">
                  Mandatory Legal Justification (Logged Permanently for Audit) *
                </label>
                <input
                  type="text"
                  value={traumaReason}
                  onChange={(e) => setTraumaReason(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={traumaBusy}
                className="rounded-xl bg-gradient-to-r from-rose-600 to-red-700 px-6 py-3.5 text-sm font-black text-white shadow-lg hover:brightness-105 disabled:opacity-50"
              >
                {traumaBusy
                  ? "Logging Break-Glass Override..."
                  : `🔓 Activate 15-Min Break-Glass for ${selectedPatientId}`}
              </button>
            </form>
          ) : (
            <div className="space-y-4 rounded-3xl border-2 border-rose-500 bg-slate-950 p-6 text-white shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rose-500/30 pb-4">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/20 px-3 py-1 text-xs font-extrabold text-rose-300">
                    <span className="h-2 w-2 animate-ping rounded-full bg-rose-400" />
                    ACTIVE EMERGENCY SESSION • AUDIT ID {traumaSession.entry.logId}
                  </span>
                  <h4 className="mt-2 text-xl font-black">
                    Critical Trauma Packet: {traumaSession.emergencyPacket.patientId}
                  </h4>
                  <p className="text-xs text-slate-300">
                    Family Emergency SMS Dispatched ✔ • Logged in Admin Console ✔
                  </p>
                </div>

                <div className="rounded-2xl border border-rose-400/50 bg-rose-950/60 px-5 py-3 text-center">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-rose-300">
                    Auto-Lock Countdown
                  </p>
                  <p className="font-mono text-3xl font-black text-rose-400">
                    {mm}:{ss}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 p-4">
                  <p className="text-[11px] font-bold uppercase text-rose-300">
                    ⚠ CRITICAL ALLERGIES
                  </p>
                  <p className="mt-1.5 text-base font-black text-white">
                    {(traumaSession.emergencyPacket.allergies || ["None"]).join(", ")}
                  </p>
                </div>
                <div className="rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4">
                  <p className="text-[11px] font-bold uppercase text-amber-300">
                    CHRONIC CONDITIONS
                  </p>
                  <p className="mt-1.5 text-base font-black text-white">
                    {(traumaSession.emergencyPacket.chronicConditions || ["None"]).join(", ")}
                  </p>
                </div>
                <div className="rounded-2xl border border-cyan-400/40 bg-cyan-500/15 p-4">
                  <p className="text-[11px] font-bold uppercase text-cyan-300">
                    LAST RECORDED VITALS
                  </p>
                  <p className="mt-1.5 text-sm font-bold text-white">
                    BP: {traumaSession.emergencyPacket.lastVitals?.bp || "N/A"} | SpO2:{" "}
                    {traumaSession.emergencyPacket.lastVitals?.spo2 || "N/A"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setTraumaSession(null);
                  setSecondsLeft(0);
                }}
                className="rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20"
              >
                🔒 End Emergency Session Early
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REAL QR CODE SCANNER (WEBCAM + PNG UPLOAD) */}
      {activeTab === "qr" && (
        <div className="grid gap-6 p-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-teal-200 bg-teal-50/40 p-5">
            <h3 className="text-base font-black text-teal-950">
              Scan Patient Offline QR Safe-Care Card
            </h3>
            <p className="text-xs text-slate-600">
              Download any Patient QR PNG from <strong>Patient Sanctuary</strong> and upload it
              here, OR scan directly with your laptop webcam.
            </p>

            {/* Upload QR Image (100% reliable on HTTP localhost & Viva) */}
            <div className="rounded-2xl border-2 border-dashed border-teal-300 bg-white p-4">
              <label className="block text-xs font-extrabold text-teal-900">
                Option A: Upload Patient QR Card Image (PNG / JPG)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleQrImageUpload}
                className="mt-2 block w-full text-xs font-semibold text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-700 file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-teal-800"
              />
            </div>

            {/* Live Webcam Scan */}
            <div className="rounded-2xl border border-teal-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-teal-900">
                  Option B: Live Webcam QR Scanner
                </span>
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCameraScanner}
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    📷 Start Camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    ⏹ Stop Camera
                  </button>
                )}
              </div>

              {cameraActive && (
                <div className="mt-3 overflow-hidden rounded-xl border border-slate-300 bg-black">
                  <video ref={videoRef} className="w-full max-h-60 object-cover" />
                  <canvas ref={canvasRef} className="hidden" />
                </div>
              )}
            </div>
          </div>

          {/* Decoded Result Panel */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <h3 className="text-base font-black text-slate-900">QR Verification Output</h3>

            {qrStatus && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900">
                ✔ {qrStatus}
              </div>
            )}
            {qrError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-bold text-rose-900">
                ⚠ {qrError}
              </div>
            )}

            {qrDecodedRaw ? (
              <>
                <pre className="whitespace-pre-wrap rounded-xl border border-teal-200 bg-white p-4 font-mono text-xs text-slate-800">
                  {qrDecodedRaw}
                </pre>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab("upload")}
                    className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
                  >
                    Open {selectedPatientId} Clinical Upload →
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("trauma")}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    🚨 Trigger Break-Glass for {selectedPatientId}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                Waiting for QR scan... Once decoded, the patient&apos;s permanent DB profile will
                load automatically here.
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
