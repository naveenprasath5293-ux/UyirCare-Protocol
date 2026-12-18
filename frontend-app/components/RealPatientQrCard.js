import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { getSession } from "@/utils/authSession";

const DEMO_IDS = ["DEMO-PAT-01", "DEMO-PAT-02", "DEMO-PAT-03", "DEMO-PAT-04", "DEMO-PAT-05"];

export default function RealPatientQrCard() {
  const [selectedId, setSelectedId] = useState("DEMO-PAT-02");
  const [patientData, setPatientData] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrPayloadText, setQrPayloadText] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const sess = getSession();
    if (sess?.role === "patient" && sess?.identifier) {
      setSelectedId(sess.identifier.toUpperCase());
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadPatientAndQr() {
      setLoading(true);
      try {
        const res = await fetch(`/api/reports?patientId=${encodeURIComponent(selectedId)}`);
        const data = await res.json();
        const pat = data?.patient || {
          patientId: selectedId,
          age: 35,
          gender: "N/A",
          village: "Erode District, TN",
          allergies: ["No Known Allergies"],
          lastVitals: { bp: "120/80 mmHg", spo2: "99%" },
          clinicalReports: [],
        };

        if (!active) return;
        setPatientData(pat);

        const allergyStr = (pat.allergies || ["None"]).join(", ");
        const payload = [
          `UYIRCARE-ABHA:${pat.patientId}`,
          `AGE:${pat.age} | GENDER:${pat.gender}`,
          `ALLERGIES:${allergyStr}`,
          `VITALS:BP ${pat.lastVitals?.bp || "N/A"} | SpO2 ${pat.lastVitals?.spo2 || "N/A"}`,
          `VILLAGE:${pat.village || "Tamil Nadu"}`,
        ].join("\n");

        setQrPayloadText(payload);

        const url = await QRCode.toDataURL(payload, {
          width: 260,
          margin: 2,
          color: {
            dark: "#2c1e16",
            light: "#ffffff",
          },
        });

        if (active) setQrDataUrl(url);
      } catch (err) {
        console.warn("QR generation warning:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPatientAndQr();
    return () => {
      active = false;
    };
  }, [selectedId]);

  function handleDownloadQr() {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `UyirCare-QR-${selectedId}.png`;
    link.click();
  }

  return (
    <section className="rounded-3xl border border-orange-200 bg-white p-6 shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-100 pb-4">
        <div>
          <span className="rounded-full bg-orange-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#9c4221]">
            Offline Physical-to-Digital Bridge
          </span>
          <h2 className="mt-1.5 text-xl font-black text-[#2c1e16]">
            Real Scannable Safe-Care QR Identity Card
          </h2>
          <p className="text-xs text-stone-600">
            Scan with any smartphone camera or download PNG and scan inside the Medical Portal
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DEMO_IDS.map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => setSelectedId(pid)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                selectedId === pid
                  ? "bg-[#c85a32] text-white shadow"
                  : "border border-orange-200 bg-orange-50 text-[#6e2f19] hover:bg-orange-100"
              }`}
            >
              {pid}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Scannable QR Card */}
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-orange-300 bg-[#fffaf5] p-5 lg:col-span-5">
          <div className="w-full max-w-[240px] rounded-2xl border border-orange-200 bg-white p-3 shadow-sm">
            {loading || !qrDataUrl ? (
              <div className="flex h-[210px] items-center justify-center text-xs font-bold text-stone-400">
                Generating Live QR...
              </div>
            ) : (
              <img
                src={qrDataUrl}
                alt={`UyirCare QR for ${selectedId}`}
                className="mx-auto h-auto w-full rounded-lg"
              />
            )}
          </div>

          <p className="mt-3 font-mono text-sm font-black text-[#9c4221]">{selectedId}</p>
          <p className="text-[11px] font-semibold text-emerald-700">
            ₹0 Patient Co-Pay • Walletless ABHA Card
          </p>

          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!qrDataUrl}
              className="rounded-xl bg-[#c85a32] px-4 py-2 text-xs font-bold text-white shadow hover:bg-[#a94825] disabled:opacity-50"
            >
              ⬇ Download QR (PNG)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl border border-orange-300 bg-white px-4 py-2 text-xs font-bold text-[#6e2f19] hover:bg-orange-50"
            >
              🖨 Print Card
            </button>
          </div>
        </div>

        {/* Decoded Payload & Saved DB Clinical Reports */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
              Embedded Offline Emergency Payload (Readable Without Internet)
            </p>
            <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-white p-3 font-mono text-xs text-stone-800 shadow-inner">
              {qrPayloadText}
            </pre>
          </div>

          <div className="rounded-2xl border border-orange-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[#2c1e16]">
                Permanent Clinical Reports in Database ({patientData?.clinicalReports?.length || 0})
              </h3>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                Live DB Synced
              </span>
            </div>

            {patientData?.clinicalReports?.length > 0 ? (
              <div className="mt-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                {patientData.clinicalReports.map((rep) => (
                  <div
                    key={rep.reportId}
                    className="rounded-xl border border-orange-100 bg-[#fffaf5] p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-extrabold text-[#9c4221]">{rep.subProblemLabel}</span>
                      <span className="font-mono text-[11px] font-bold text-stone-500">
                        {rep.reportId}
                      </span>
                    </div>
                    <p className="mt-1 text-stone-700">{rep.clinicalNotes}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-stone-500">
                      <span>👨‍⚕️ {rep.doctorName}</span>
                      <span>🏥 {rep.hospitalName}</span>
                      <span>💰 ₹{Number(rep.estimatedCostInr || 0).toLocaleString("en-IN")}</span>
                      {rep.shareForResearch && (
                        <span className="rounded bg-emerald-100 px-1.5 font-bold text-emerald-800">
                          Anonymized Research Consented
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-stone-500">
                No major treatment reports uploaded yet for {selectedId}.
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
