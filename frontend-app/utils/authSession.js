const STORAGE_KEY = "uyircare_role_session_v1";

export const ROLE_CONFIG = {
  donor: {
    role: "donor",
    title: "Corporate Donor Vault Login",
    subtitle: "Confidential CSR Custody & Zero-Loss Principal Portal",
    badge: "Sovereign Custodian Access",
    route: "/corporate-vault",
    idLabel: "Corporate Trust ID / Email",
    secretLabel: "Vault Access Passcode",
    demoId: "csr@zohofoundation.demo",
    demoSecret: "VAULT-2026",
    displayName: "Zoho Rural Care Trust (Donor)",
    accent: "vault",
  },
  doctor: {
    role: "doctor",
    title: "Medical Provider & EMR Login",
    subtitle: "HFR Whitelisted Hospital & Doctor Clinical Portal",
    badge: "ABDM HFR / NMC Verified",
    route: "/hospital-dashboard",
    idLabel: "Hospital HFR / Doctor NMC ID",
    secretLabel: "Clinical Access PIN",
    demoId: "HFR-ERODE-01 / NMC-88421",
    demoSecret: "DOC-2026",
    displayName: "Dr. Aravind S (Erode Demo Hospital)",
    accent: "medical",
  },
  patient: {
    role: "patient",
    title: "Patient Care Sanctuary Login",
    subtitle: "Walletless ABHA Care Records & ₹0 Co-Pay Receipts",
    badge: "Zero-Wallet Rural Access",
    route: "/patient-portal",
    idLabel: "ABHA Demo Patient ID",
    secretLabel: "4-Digit SMS OTP (Demo)",
    demoId: "DEMO-PAT-02",
    demoSecret: "1234",
    displayName: "Lakshmi S (DEMO-PAT-02)",
    accent: "warm",
  },
  admin: {
    role: "admin",
    title: "Protocol Admin & Server Console",
    subtitle: "Management Side — Hospital Approvals, Treasury & Research Audits",
    badge: "Owner-Only Management Side",
    route: "/admin-console",
    idLabel: "Protocol Admin ID",
    secretLabel: "Master Console Key",
    demoId: "admin@uyircare.eth",
    demoSecret: "ADMIN-2026",
    displayName: "Naveen (Protocol Admin)",
    accent: "admin",
  },
};

export const ROUTE_ROLE_MAP = {
  "/corporate-vault": "donor",
  "/hospital-dashboard": "doctor",
  "/patient-portal": "patient",
  "/admin-console": "admin",
};

export function getSession() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  window.dispatchEvent(new Event("uyircare-auth-change"));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event("uyircare-auth-change"));
}

export function verifyRoleCredentials(role, enteredId, enteredSecret) {
  const cfg = ROLE_CONFIG[role];
  if (!cfg) return { ok: false, error: "Invalid portal role." };

  const idClean = String(enteredId || "").trim();
  const secClean = String(enteredSecret || "").trim();

  if (!idClean || !secClean) {
    return { ok: false, error: "Please enter both ID and Access Passcode." };
  }

  // Patient portal allows any valid DEMO-PAT-XX with OTP 1234
  if (role === "patient") {
    if (secClean !== cfg.demoSecret) {
      return { ok: false, error: "Invalid Demo SMS OTP. Use 1234 for demo access." };
    }
    return {
      ok: true,
      session: {
        role: "patient",
        identifier: idClean.toUpperCase(),
        displayName: `Patient (${idClean.toUpperCase()})`,
        loggedInAt: new Date().toISOString(),
      },
    };
  }

  if (
    idClean.toLowerCase() === cfg.demoId.toLowerCase() &&
    secClean === cfg.demoSecret
  ) {
    return {
      ok: true,
      session: {
        role,
        identifier: cfg.demoId,
        displayName: cfg.displayName,
        loggedInAt: new Date().toISOString(),
      },
    };
  }

  return {
    ok: false,
    error: `Invalid credentials for ${cfg.title}. Click "Auto-Fill Demo Credentials" below for Viva testing.`,
  };
}
