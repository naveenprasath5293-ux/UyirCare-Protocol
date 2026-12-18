export const MIN_MAJOR_TREATMENT_INR = 15000;
export const INR_PER_MUSDC = 85; // 1 mUSDC ≈ ₹85 (Demo Conversion Rate)

export const MEDICAL_PROBLEM_TREE = [
  {
    categoryId: "BONE_FRACTURE",
    categoryLabel: "Bone Fracture & Orthopedics (எலும்பு முறிவு)",
    subProblems: [
      { id: "KNEE", label: "Knee / Patella Fracture Surgery (முழங்கால்)", minInr: 22000, maxCapInr: 55000, researchCommissionInr: 1200 },
      { id: "HAND", label: "Hand / Wrist Internal Fixation (கை / மணிக்கட்டு)", minInr: 16000, maxCapInr: 38000, researchCommissionInr: 900 },
      { id: "THIGH", label: "Thigh / Femur Rod Implant Surgery (தொடை எலும்பு)", minInr: 28000, maxCapInr: 72000, researchCommissionInr: 1500 },
      { id: "SPINE", label: "Spinal Decompression & Stabilization (முதுகெலும்பு)", minInr: 45000, maxCapInr: 120000, researchCommissionInr: 2200 },
      { id: "SHOULDER", label: "Shoulder / Clavicle Plating (தோள்பட்டை)", minInr: 18000, maxCapInr: 45000, researchCommissionInr: 1000 },
    ],
  },
  {
    categoryId: "CARDIAC_SURGERY",
    categoryLabel: "Cardiac & Vascular Surgery (இதய அறுவை சிகிச்சை)",
    subProblems: [
      { id: "ANGIOPLASTY", label: "Coronary Angioplasty & Stent (ஆஞ்சியோபிளாஸ்டி)", minInr: 55000, maxCapInr: 135000, researchCommissionInr: 2500 },
      { id: "BYPASS", label: "Bypass Surgery / CABG (பைபாஸ் அறுவை சிகிச்சை)", minInr: 85000, maxCapInr: 180000, researchCommissionInr: 3200 },
      { id: "VALVE", label: "Heart Valve Repair / Replacement (வால்வு சீரமைப்பு)", minInr: 75000, maxCapInr: 165000, researchCommissionInr: 3000 },
    ],
  },
  {
    categoryId: "TRAUMA_ACCIDENT",
    categoryLabel: "Trauma & Emergency Accident (அவசர விபத்து)",
    subProblems: [
      { id: "HEAD_INJURY", label: "Head Trauma / Craniotomy (தலைக்காய அறுவை சிகிச்சை)", minInr: 40000, maxCapInr: 140000, researchCommissionInr: 2400 },
      { id: "INTERNAL_BLEED", label: "Internal Organ Hemorrhage Surgery (உள் ரத்தக்கசிவு)", minInr: 30000, maxCapInr: 95000, researchCommissionInr: 1800 },
      { id: "SEVERE_BURNS", label: "Major Burns ICU & Skin Grafting (தீக்காய சிகிச்சை)", minInr: 25000, maxCapInr: 85000, researchCommissionInr: 1600 },
    ],
  },
  {
    categoryId: "MATERNAL_CRITICAL",
    categoryLabel: "Maternal & Critical Care (மகப்பேறு சிக்கல்)",
    subProblems: [
      { id: "EMERGENCY_CSECTION", label: "Emergency High-Risk C-Section (அவசர சிசேரியன்)", minInr: 18000, maxCapInr: 42000, researchCommissionInr: 1100 },
      { id: "NICU_CARE", label: "Neonatal ICU Ventilator Care (பச்சிளம் குழந்தை ICU)", minInr: 20000, maxCapInr: 65000, researchCommissionInr: 1400 },
    ],
  },
  {
    categoryId: "MAJOR_GENERAL",
    categoryLabel: "Major General Surgery (பொது அறுவை சிகிச்சை)",
    subProblems: [
      { id: "APPENDICITIS", label: "Emergency Appendectomy Surgery (குடல்வால் அறுவை)", minInr: 16000, maxCapInr: 35000, researchCommissionInr: 850 },
      { id: "KIDNEY_STONE", label: "Laser Kidney Stone Removal / PCNL (சிறுநீரகக் கல்)", minInr: 18000, maxCapInr: 45000, researchCommissionInr: 1000 },
      { id: "TUMOR_REMOVAL", label: "Benign / Malignant Tumor Excision (கட்டி அகற்றல்)", minInr: 32000, maxCapInr: 110000, researchCommissionInr: 2100 },
    ],
  },
];

export function findSubProblem(categoryId, subProblemId) {
  const category = MEDICAL_PROBLEM_TREE.find((c) => c.categoryId === categoryId);
  if (!category) return null;
  const sub = category.subProblems.find((s) => s.id === subProblemId);
  if (!sub) return null;
  return { category, sub };
}

export function inrToMusdc(inrAmount, liveRate = INR_PER_MUSDC) {
  const rate = Number(liveRate) > 0 ? Number(liveRate) : INR_PER_MUSDC;
  return Number((Number(inrAmount) / rate).toFixed(2));
}
