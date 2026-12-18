import { readDb, writeDb } from "@/utils/serverDb";

const DEFAULT_HOSPITALS = [
  {
    id: "HOSP-001",
    name: "Erode Demo General Hospital (Primary)",
    hfrId: "HFR-TN-ERODE-001",
    city: "Erode, Tamil Nadu",
    address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    walletIndex: 1,
    addedAt: "2026-11-01T00:00:00.000Z",
  },
  {
    id: "HOSP-002",
    name: "Perundurai Secondary Trauma Clinic",
    hfrId: "HFR-TN-PERUN-003",
    city: "Perundurai, Erode",
    address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    walletIndex: 3,
    addedAt: "2026-11-01T00:00:00.000Z",
  },
];

function ensureHospitals(db) {
  if (!Array.isArray(db.hospitals) || db.hospitals.length === 0) {
    db.hospitals = [...DEFAULT_HOSPITALS];
    writeDb(db);
  }
  return db.hospitals;
}

const ETH_ADDR_REGEX = /^0x[a-fA-F0-9]{40}$/;

export default function handler(req, res) {
  const db = readDb();
  const hospitals = ensureHospitals(db);

  if (req.method === "GET") {
    return res.status(200).json({ ok: true, hospitals });
  }

  if (req.method === "POST") {
    const incoming = Array.isArray(req.body?.hospitals)
      ? req.body.hospitals
      : [req.body];

    const added = [];
    for (const item of incoming) {
      const name = String(item?.name || "").trim();
      const hfrId = String(item?.hfrId || "").trim().toUpperCase();
      const city = String(item?.city || "Tamil Nadu").trim();
      const address = String(item?.address || "").trim();

      if (!name || !hfrId || !ETH_ADDR_REGEX.test(address)) {
        return res.status(400).json({
          ok: false,
          error:
            "Hospital Name, HFR ID, and a valid 42-character Ethereum Wallet Address (0x...) are required.",
        });
      }

      const duplicate = hospitals.find(
        (h) =>
          h.address.toLowerCase() === address.toLowerCase() ||
          h.hfrId.toUpperCase() === hfrId
      );
      if (duplicate) {
        return res.status(409).json({
          ok: false,
          error: `Hospital with HFR ID (${hfrId}) or Wallet Address already exists in registry.`,
        });
      }

      const newHospital = {
        id: `HOSP-${String(hospitals.length + 1).padStart(3, "0")}`,
        name,
        hfrId,
        city,
        address,
        walletIndex: item?.walletIndex ?? null,
        addedAt: new Date().toISOString(),
      };
      hospitals.push(newHospital);
      added.push(newHospital);
    }

    db.hospitals = hospitals;
    writeDb(db);

    return res.status(201).json({
      ok: true,
      added,
      hospitals,
      message: `${added.length} new hospital(s) permanently added to UyirCare registry.`,
    });
  }

  return res.status(405).json({ ok: false, error: "Method Not Allowed" });
}
