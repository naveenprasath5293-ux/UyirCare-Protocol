import fs from "fs";
import path from "path";
import crypto from "crypto";
import { DEMO_CLINICAL_PROFILES } from "./demoClinicalHistory";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "uyircare-db.json");

function getAgeBracket(age) {
  const n = Number(age) || 35;
  if (n < 20) return "Under 20";
  if (n < 30) return "20-29";
  if (n < 40) return "30-39";
  if (n < 50) return "40-49";
  if (n < 60) return "50-59";
  return "60+";
}

function buildInitialDb() {
  const patients = {};
  for (const [pid, prof] of Object.entries(DEMO_CLINICAL_PROFILES)) {
    patients[pid] = {
      patientId: pid,
      ...prof,
      clinicalReports: (prof.pastVisits || []).map((v, i) => ({
        reportId: `REP-${pid}-${i + 1}`,
        patientId: pid,
        submittedAt: `${v.date}T10:30:00.000Z`,
        hospitalName: v.hospital,
        doctorName: v.doctor,
        categoryId: "BONE_FRACTURE",
        categoryLabel: "Historical Clinical Record",
        subProblemId: "BASELINE",
        subProblemLabel: v.diagnosis,
        severity: "Moderate",
        estimatedCostInr: 18500,
        nablLabRef: `NABL-DEMO-${pid}-${i + 1}`,
        gstInvoiceRef: `GST-TN-2026-00${i + 1}`,
        clinicalNotes: v.prescription,
        ipfsCid: v.cid,
        shareForResearch: false,
      })),
    };
  }

  return {
    meta: {
      createdAt: new Date().toISOString(),
      version: "1.0.0",
    },
    patients,
    researchRecords: [
      {
        anonId: "ANON-9F2A11",
        recordedAt: "2026-11-11T11:15:00.000Z",
        ageBracket: "30-39",
        gender: "Male",
        categoryId: "BONE_FRACTURE",
        categoryLabel: "Bone Fracture & Orthopedics (எலும்பு முறிவு)",
        subProblemId: "HAND",
        subProblemLabel: "Hand / Wrist Internal Fixation (கை / மணிக்கட்டு)",
        severity: "High",
        treatmentCostInr: 22000,
        commissionInr: 900,
        poolShareInr: 450,
        hospitalIncentiveInr: 450,
        consentVerified: true,
      },
    ],
    emergencyLogs: [],
  };
}

export function readDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = buildInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

export function writeDb(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
}

export function ensurePatientInDb(db, patientId, fallback = {}) {
  const key = patientId.trim().toUpperCase();
  if (!db.patients[key]) {
    db.patients[key] = {
      patientId: key,
      age: fallback.age || 35,
      gender: fallback.gender || "N/A",
      village: fallback.village || "Erode District, Tamil Nadu",
      allergies: fallback.allergies || ["No Known Allergies"],
      chronicConditions: fallback.chronicConditions || ["None Reported"],
      lastVitals: fallback.lastVitals || {
        bp: "120/80 mmHg",
        pulse: "76 bpm",
        spo2: "99%",
        temp: "98.6°F",
      },
      doctorSummary: "Registered in UyirCare persistent EMR database.",
      pastVisits: [],
      clinicalReports: [],
    };
  }
  return db.patients[key];
}

export function createAnonymizedResearchEntry(patient, report, commissionInr) {
  const anonHash = crypto.randomBytes(3).toString("hex").toUpperCase();
  const half = Math.round(commissionInr / 2);
  return {
    anonId: `ANON-${anonHash}`,
    recordedAt: report.submittedAt,
    // Strict PII Removal: NO patientId, NO name, NO village, NO phone stored!
    ageBracket: getAgeBracket(patient.age),
    gender: patient.gender || "Unspecified",
    categoryId: report.categoryId,
    categoryLabel: report.categoryLabel,
    subProblemId: report.subProblemId,
    subProblemLabel: report.subProblemLabel,
    severity: report.severity,
    treatmentCostInr: report.estimatedCostInr,
    commissionInr,
    poolShareInr: half,
    hospitalIncentiveInr: commissionInr - half,
    consentVerified: true,
  };
}
