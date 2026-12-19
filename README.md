<img width="1920" height="1200" alt="UyireCare-Admin-Login" src="https://github.com/user-attachments/assets/8aa7a6c5-5037-4ea7-8d3c-11ad1c535ac7" />
<img width="1856" height="1041" alt="UyireCare-Login" src="https://github.com/user-attachments/assets/29709b6f-4e48-44a4-9aff-c82600236f6b" />
<img width="1920" height="1200" alt="UyireCare-Medical EMR-Login" src="https://github.com/user-attachments/assets/5d76fe5d-1a33-4915-93a7-136a3c86632d" />
<img width="1920" height="1200" alt="UyireCare-overview" src="https://github.com/user-attachments/assets/8af26d50-29e5-46ec-a2f3-71635a9d6480" />
<img width="1920" height="1200" alt="UyireCare-patient-Login" src="https://github.com/user-attachments/assets/490192e8-5d26-4a82-a934-ed6babc1386f" />

cd /mnt/d/UyirCare-Protocol

cat << 'EOF' > README.md
# UyirCare Protocol

**Decentralized Healthcare Network & Lossless DeFi Ecosystem (AramTrust Vault)**

UyirCare is a hybrid Web3 healthcare funding and EMR prototype aligned with India's **Ayushman Bharat Digital Mission (ABDM)** concepts. Corporate CSR capital is deposited into the **AramTrust Vault** in stablecoins (`mUSDC` on local demo), keeping donor principal protected and withdrawable while routing generated DeFi yield strictly toward verified major treatments (`>= ₹15,000`) for rural daily-wage workers with **₹0 patient co-pay**.

---

## Core Features

- **AramTrust Lossless DeFi Vault (`AramTrustVault.sol`)**
  - Tracks corporate donor principal independently from yield (`Available Yield = Vault Balance - Total Principal`).
  - Supports principal withdrawal checks, double-withdrawal revert guards, ReentrancyGuard, and a 1% sustainability fee (`platformFeeBps = 100`).
- **Hospital Whitelisting & Patient Registry (`UyirCareCore.sol`)**
  - Blocks billing claims from unverified hospital wallets on-chain.
  - Links ABHA-style demo patient IDs (`DEMO-PAT-01` to `DEMO-PAT-05`) and IPFS report CID references.
- **Persistent Clinical EMR & Major-Treatment Policy**
  - Structured hierarchical problem tree (e.g., *Bone Fracture → Knee / Hand / Thigh*, Cardiac, Trauma, Maternal Critical Care, Major General Surgery) saved in `frontend-app/data/uyircare-db.json`.
  - Enforces a minimum `₹15,000` IPD/major-treatment policy, procedure tariff caps, and mandatory third-party NABL Lab/Scan + surgical GST invoice references.
- **Optional DPDP-Safe Anonymized Research Pool**
  - Strips PII (name, ABHA ID, village, phone) when research consent is enabled and splits commission revenue 50% Healing Pool / 50% Hospital Research Incentive.
- **15-Minute Trauma Emergency Break-Glass & Real Scannable QR**
  - Generates downloadable offline PNG QR identity cards (`qrcode`) and decodes them via webcam or image upload (`jsqr`).
  - Unlocks critical allergies/vitals for unconscious trauma patients with a 15-minute auto-lock countdown, simulated family SMS alert, and Admin Console audit logging.
- **Role-Based Portals, Stealth Admin & Live FX Oracle**
  - Dedicated Donor Vault, Medical Portal, Patient Sanctuary, and unlisted Admin Console (`Ctrl + Shift + A` or 5-click logo trigger) with dynamic hospital onboarding.
  - Interactive 3D WebGL ocean ripple login background (`WaterRippleBackground.js`) with perspective click ripples and dynamic role lighting.
  - Live USD/INR conversion banner (`/api/live-rates`) with IST clock and 5-second Hardhat block sync.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Smart Contracts** | Solidity (`^0.8.20`, compiled with `solc 0.8.34`), Hardhat v3, OpenZeppelin Contracts v5, Ethers.js v6 |
| **Frontend** | Next.js 16 (Turbopack), React, Tailwind CSS, Custom WebGL GLSL Ocean Shader |
| **Backend & Persistence** | Node.js, Next.js API Routes (`/api/reports`, `/api/research`, `/api/emergency`, `/api/hospitals`, `/api/live-rates`), Persistent JSON DB (`data/uyircare-db.json`) |
| **QR & Oracles** | `qrcode`, `jsqr`, Live USD/INR FX API (`open.er-api.com` with Frankfurter / offline fallback) |
| **Dev Environment** | Windows 11 + WSL2 (Ubuntu), Hardhat Local JSON-RPC (`http://127.0.0.1:8545`, Chain ID `31337`) |

---

## Project Structure

```text
UyirCare-Protocol/
├── web3-contracts/<img width="1920" height="1200" alt="UyireCare-Admin-Login" src="https://github.com/user-attachments/assets/77e5955b-57bb-4594-841d-c08431372270" />
<img width="1856" height="1041" alt="UyireCare-Login" src="https://github.com/user-attachments/assets/22c63f6f-dfca-42aa-84b9-b2142aa2c740" />
<img width="1920" height="1200" alt="UyireCare-Medical EMR-Login" src="https://github.com/user-attachments/assets/5d8cc5bd-9fc2-49db-ba59-7ceb2a006e3e" />

│   ├── contracts/
│   │   ├── MockUSDC.sol
│   │   ├── AramTrustVault.sol
│   │   └── UyirCareCore.sol
│   ├── scripts/deploy.js
│   └── test/UyirCare.test.js
└── frontend-app/
    ├── data/uyircare-db.json
    ├── pages/
    │   ├── index.js               # Ecosystem Overview

    │   ├── login.js               # Role-Based WebGL Login
    │   ├── corporate-vault.js     # Donor Vault
    │   ├── hospital-dashboard.js  # Clinical EMR, QR & Break-Glass
    │   ├── patient-portal.js      # Walletless Patient Sanctuary
    │   ├── admin-console.js       # Unlisted Governance Console
    │   └── api/                   # REST API routes
    ├── components/
    └── utils/
