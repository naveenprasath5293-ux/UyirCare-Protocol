import {
  readDb,
  writeDb,
  ensurePatientInDb,
  createAnonymizedResearchEntry,
} from "@/utils/serverDb";
import {
  MIN_MAJOR_TREATMENT_INR,
  findSubProblem,
  inrToMusdc,
} from "@/utils/medicalProblems";

export default function handler(req, res) {
  if (req.method === "GET") {
    const db = readDb();
    const { patientId } = req.query;

    if (patientId) {
      const key = String(patientId).trim().toUpperCase();
      const record = db.patients[key] || null;
      return res.status(200).json({ ok: true, patient: record });
    }

    const summary = Object.values(db.patients).map((p) => ({
      patientId: p.patientId,
      age: p.age,
      gender: p.gender,
      village: p.village,
      reportCount: (p.clinicalReports || []).length,
    }));
    return res.status(200).json({ ok: true, patients: summary });
  }

  if (req.method === "POST") {
    const {
      patientId,
      doctorName,
      hospitalName,
      categoryId,
      subProblemId,
      severity = "High",
      estimatedCostInr,
      nablLabRef,
      gstInvoiceRef,
      clinicalNotes,
      ipfsCid,
      shareForResearch = false,
      vitals,
    } = req.body || {};

    if (!patientId || !categoryId || !subProblemId || !clinicalNotes) {
      return res.status(400).json({
        ok: false,
        error: "Patient ID, Problem Category, Sub-Problem, and Clinical Notes are required.",
      });
    }

    const cost = Number(estimatedCostInr);
    if (!cost || Number.isNaN(cost) || cost < MIN_MAJOR_TREATMENT_INR) {
      return res.status(400).json({
        ok: false,
        error: `UyirCare Policy Violation: Minimum claimable major treatment cost is ₹${MIN_MAJOR_TREATMENT_INR.toLocaleString("en-IN")}. Minor OPD illnesses (fever/cold under ₹2,000–₹14,999) are excluded from AramTrust Yield.`,
      });
    }

    const matched = findSubProblem(categoryId, subProblemId);
    if (!matched) {
      return res.status(400).json({
        ok: false,
        error: "Invalid medical problem category or sub-problem selected.",
      });
    }

    if (cost > matched.sub.maxCapInr) {
      return res.status(400).json({
        ok: false,
        error: `Package Tariff Cap Exceeded: Maximum approved cap for ${matched.sub.label} is ₹${matched.sub.maxCapInr.toLocaleString("en-IN")}.`,
      });
    }

    if (!nablLabRef || !String(nablLabRef).trim()) {
      return res.status(400).json({
        ok: false,
        error: "Anti-Collusion Proof Required: Independent 3rd-Party NABL Lab / Scan Reference ID is mandatory for ₹15,000+ major treatments.",
      });
    }

    const db = readDb();
    const patient = ensurePatientInDb(db, patientId);
    const nowIso = new Date().toISOString();
    const reportId = `REP-${patient.patientId}-${(patient.clinicalReports?.length || 0) + 1}`;

    const newReport = {
      reportId,
      patientId: patient.patientId,
      submittedAt: nowIso,
      doctorName: doctorName || "Dr. Aravind S, MD",
      hospitalName: hospitalName || "Erode Demo General Hospital",
      categoryId: matched.category.categoryId,
      categoryLabel: matched.category.categoryLabel,
      subProblemId: matched.sub.id,
      subProblemLabel: matched.sub.label,
      severity,
      estimatedCostInr: cost,
      equivalentMusdc: inrToMusdc(cost),
      nablLabRef: String(nablLabRef).trim(),
      gstInvoiceRef: String(gstInvoiceRef || "GST-PENDING-AUDIT").trim(),
      clinicalNotes: String(clinicalNotes).trim(),
      ipfsCid: ipfsCid || `ipfs://QmUyirCare${reportId}`,
      shareForResearch: Boolean(shareForResearch),
    };

    patient.clinicalReports = [newReport, ...(patient.clinicalReports || [])];
    patient.doctorSummary = `${matched.sub.label} — ${newReport.clinicalNotes}`;
    if (vitals && typeof vitals === "object") {
      patient.lastVitals = { ...patient.lastVitals, ...vitals };
    }

    let researchEntry = null;
    if (shareForResearch) {
      researchEntry = createAnonymizedResearchEntry(
        patient,
        newReport,
        matched.sub.researchCommissionInr
      );
      db.researchRecords = [researchEntry, ...(db.researchRecords || [])];
    }

    writeDb(db);

    return res.status(201).json({
      ok: true,
      report: newReport,
      researchEntry,
      message: shareForResearch
        ? `Report permanently saved under ${patient.patientId}. Anonymized dataset added to Research Pool (+₹${matched.sub.researchCommissionInr} commission).`
        : `Report permanently saved under ${patient.patientId} database.`,
    });
  }

  return res.status(405).json({ ok: false, error: "Method Not Allowed" });
}
