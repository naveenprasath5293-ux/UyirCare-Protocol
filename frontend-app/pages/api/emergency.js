import { readDb, writeDb, ensurePatientInDb } from "@/utils/serverDb";

export default function handler(req, res) {
  if (req.method === "GET") {
    const db = readDb();
    const { patientId } = req.query;
    let logs = db.emergencyLogs || [];
    if (patientId) {
      const key = String(patientId).trim().toUpperCase();
      logs = logs.filter((l) => l.patientId === key);
    }
    return res.status(200).json({ ok: true, logs });
  }

  if (req.method === "POST") {
    const { patientId, doctorName, hospitalName, reason } = req.body || {};
    if (!patientId || !reason) {
      return res.status(400).json({
        ok: false,
        error: "Patient ID and Emergency Trauma Reason are required for Break-Glass access.",
      });
    }

    const db = readDb();
    const patient = ensurePatientInDb(db, patientId);
    const now = Date.now();
    const expiresAt = new Date(now + 15 * 60 * 1000).toISOString();

    const entry = {
      logId: `EMG-${(db.emergencyLogs?.length || 0) + 1}`,
      patientId: patient.patientId,
      doctorName: doctorName || "ER Trauma Officer",
      hospitalName: hospitalName || "Erode Trauma Care Unit",
      reason: String(reason).trim(),
      accessedAt: new Date(now).toISOString(),
      expiresAt,
      durationMinutes: 15,
      familySmsSent: true,
    };

    db.emergencyLogs = [entry, ...(db.emergencyLogs || [])];
    writeDb(db);

    return res.status(201).json({
      ok: true,
      entry,
      emergencyPacket: {
        patientId: patient.patientId,
        age: patient.age,
        gender: patient.gender,
        allergies: patient.allergies,
        chronicConditions: patient.chronicConditions,
        lastVitals: patient.lastVitals,
      },
    });
  }

  return res.status(405).json({ ok: false, error: "Method Not Allowed" });
}
