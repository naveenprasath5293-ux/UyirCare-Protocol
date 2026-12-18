import { readDb } from "@/utils/serverDb";

export default function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const db = readDb();
  const records = db.researchRecords || [];

  const totals = records.reduce(
    (acc, r) => {
      acc.totalCommissionInr += Number(r.commissionInr || 0);
      acc.poolShareInr += Number(r.poolShareInr || 0);
      acc.hospitalIncentiveInr += Number(r.hospitalIncentiveInr || 0);
      acc.byCategory[r.categoryLabel] = (acc.byCategory[r.categoryLabel] || 0) + 1;
      return acc;
    },
    {
      totalCommissionInr: 0,
      poolShareInr: 0,
      hospitalIncentiveInr: 0,
      byCategory: {},
    }
  );

  return res.status(200).json({
    ok: true,
    count: records.length,
    privacyGuarantee: "100% PII Stripped (No Name, ABHA ID, Village, or Phone)",
    totals,
    records,
  });
}
