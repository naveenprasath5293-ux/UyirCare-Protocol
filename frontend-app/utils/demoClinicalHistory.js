
export const DEMO_CLINICAL_PROFILES = {
  "DEMO-PAT-01": {
    age: 44,
    gender: "Male",
    village: "Perundurai, Erode",
    allergies: ["Penicillin"],
    chronicConditions: ["Mild Hypertension"],
    lastVitals: { bp: "128/82 mmHg", pulse: "76 bpm", spo2: "98%", temp: "98.6°F" },
    doctorSummary:
      "Responded well to previous viral fever & chest follow-up. No current acute distress. Eligible for zero-copay AramTrust coverage.",
    pastVisits: [
      {
        date: "2026-10-14",
        hospital: "Erode Govt. Partner Clinic",
        doctor: "Dr. Aravind S, MD",
        diagnosis: "Acute Viral Pyrexia & Dehydration",
        prescription: "Paracetamol 650mg (3 days), ORS Hydration, CBC Lab Panel",
        cid: "ipfs://QmDemoHospitalBill01",
      },
      {
        date: "2026-11-02",
        hospital: "Erode Demo General Hospital",
        doctor: "Dr. Kavitha N, Pulmonologist",
        diagnosis: "Post-Viral Bronchitis Follow-up",
        prescription: "Chest X-Ray (Clear), Steam Inhalation, Azithromycin 500mg",
        cid: "ipfs://QmDemoHospitalBill02",
      },
    ],
  },
  "DEMO-PAT-02": {
    age: 29,
    gender: "Female",
    village: "Thingalur, Erode",
    allergies: ["None Reported"],
    chronicConditions: ["Mild Iron-Deficiency Anemia"],
    lastVitals: { bp: "114/74 mmHg", pulse: "82 bpm", spo2: "99%", temp: "98.4°F" },
    doctorSummary:
      "Regular prenatal care under UyirCare maternal safety track. Hemoglobin improved from 9.4 to 11.2 g/dL.",
    pastVisits: [
      {
        date: "2026-10-28",
        hospital: "Erode Maternal Care Unit",
        doctor: "Dr. Meenakshi R, OB-GYN",
        diagnosis: "Routine Prenatal Ultrasound & Anemia Screening",
        prescription: "Ferrous Fumarate + Folic Acid Daily, Calcium 500mg",
        cid: "ipfs://QmDemoHospitalBill03",
      },
    ],
  },
  "DEMO-PAT-03": {
    age: 37,
    gender: "Male",
    village: "Bhavani, Erode",
    allergies: ["Sulfa Drugs"],
    chronicConditions: ["None"],
    lastVitals: { bp: "120/78 mmHg", pulse: "72 bpm", spo2: "99%", temp: "98.5°F" },
    doctorSummary:
      "Hairline wrist fracture healing properly in splint. Follow-up physiotherapy cleared for next week.",
    pastVisits: [
      {
        date: "2026-11-11",
        hospital: "Erode Ortho & Trauma Center",
        doctor: "Dr. Senthil Kumar, MS Ortho",
        diagnosis: "Left Distal Radius Hairline Fracture",
        prescription: "Forearm Splint, Vitamin D3 60k IU weekly, Pain Relief Gel",
        cid: "ipfs://QmDemoHospitalBill04",
      },
    ],
  },
  "DEMO-PAT-04": {
    age: 51,
    gender: "Female",
    village: "Gobichettipalayam, Erode",
    allergies: ["Aspirin"],
    chronicConditions: ["Type-2 Diabetes (Controlled)"],
    lastVitals: { bp: "132/84 mmHg", pulse: "78 bpm", spo2: "98%", temp: "98.6°F" },
    doctorSummary:
      "Routine quarterly HbA1c check pending. Enrolled in UyirCare preventive care registry.",
    pastVisits: [
      {
        date: "2026-09-19",
        hospital: "Gobi Community Health Partner",
        doctor: "Dr. Prabhu M, Diabetologist",
        diagnosis: "Quarterly Glycemic Control Review",
        prescription: "Metformin 500mg BD, Low-GI Diet Plan",
        cid: "ipfs://QmDemoPatientReport04",
      },
    ],
  },
  "DEMO-PAT-05": {
    age: 33,
    gender: "Male",
    village: "Perundurai SIPCOT, Erode",
    allergies: ["Dust / Pollen"],
    chronicConditions: ["None"],
    lastVitals: { bp: "118/76 mmHg", pulse: "74 bpm", spo2: "99%", temp: "98.3°F" },
    doctorSummary:
      "Baseline occupational health registration completed. Zero pending claims.",
    pastVisits: [],
  },
};

export function getClinicalProfile(patientId) {
  if (!patientId) return null;
  return (
    DEMO_CLINICAL_PROFILES[patientId.trim().toUpperCase()] || {
      age: 35,
      gender: "N/A",
      village: "Erode District (Demo)",
      allergies: ["No Known Allergies"],
      chronicConditions: ["Baseline Screening"],
      lastVitals: { bp: "120/80 mmHg", pulse: "75 bpm", spo2: "99%", temp: "98.6°F" },
      doctorSummary:
        "Newly registered demo patient on UyirCare blockchain. Clinical records synced via encrypted IPFS reference.",
      pastVisits: [],
    }
  );
}
