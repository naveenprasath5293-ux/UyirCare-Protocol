import fs from "fs";
import path from "path";
import { network } from "hardhat";

async function main() {
  const connection = await (network.getOrCreate
    ? network.getOrCreate()
    : network.connect());
  const { ethers } = connection;

  const signers = await ethers.getSigners();
  const admin = signers[0];
  const demoHospital = signers[1] || admin;
  const investor2 = signers[2] || admin;
  const fakeHospital = signers[3] || admin;
  const investor3 = signers[4] || admin;

  console.log("Deploying UyirCare contracts with account:", admin.address);

  // 1. Deploy Contracts
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const mockUSDC = await MockUSDC.deploy();
  await mockUSDC.waitForDeployment();
  const mockUSDCAddress = await mockUSDC.getAddress();

  const AramTrustVault = await ethers.getContractFactory("AramTrustVault");
  const vault = await AramTrustVault.deploy(mockUSDCAddress);
  await vault.waitForDeployment();
  const vaultAddress = await vault.getAddress();

  const UyirCareCore = await ethers.getContractFactory("UyirCareCore");
  const core = await UyirCareCore.deploy(vaultAddress);
  await core.waitForDeployment();
  const coreAddress = await core.getAddress();

  // 2. Link Contracts & Whitelist Hospital
  await (await vault.setUyirCareCore(coreAddress)).wait();
  await (await vault.setHospitalStatus(demoHospital.address, true)).wait();
  await (await core.setHospital(demoHospital.address, true)).wait();

  // 3. Seed 3 Corporate Investors (Total Principal = 85,000 mUSDC)
  const dep1 = ethers.parseUnits("10000", 6);
  await (await mockUSDC.approve(vaultAddress, dep1)).wait();
  await (await vault.depositCorporateFund("Tata Demo CSR Trust", dep1)).wait();

  const dep2 = ethers.parseUnits("50000", 6);
  await (await mockUSDC.mintDemoTokens(investor2.address, dep2)).wait();
  await (await mockUSDC.connect(investor2).approve(vaultAddress, dep2)).wait();
  await (
    await vault.connect(investor2).depositCorporateFund("Zoho Rural Care Fund", dep2)
  ).wait();

  const dep3 = ethers.parseUnits("25000", 6);
  await (await mockUSDC.mintDemoTokens(investor3.address, dep3)).wait();
  await (await mockUSDC.connect(investor3).approve(vaultAddress, dep3)).wait();
  await (
    await vault.connect(investor3).depositCorporateFund("L&T Health Endowment", dep3)
  ).wait();

  // 4. Seed 2 Historical Yield Accrual Cycles (~1,487.50 mUSDC Yield)
  await (await vault.accrueSimulatedYield(800, 1)).wait(); // 8.0% APY, 1 month
  await (await vault.accrueSimulatedYield(650, 2)).wait(); // 6.5% APY, 2 months

  // 5. Seed 5 Demo Patients
  const demoPatients = [
    ["DEMO-PAT-01", "Murugan K (Daily Wage)", "O+", "ipfs://QmDemoPatientReport01"],
    ["DEMO-PAT-02", "Lakshmi S (Textile Worker)", "B+", "ipfs://QmDemoPatientReport02"],
    ["DEMO-PAT-03", "Karthik R (Farm Laborer)", "A+", "ipfs://QmDemoPatientReport03"],
    ["DEMO-PAT-04", "Selvi M (Street Vendor)", "AB+", "ipfs://QmDemoPatientReport04"],
    ["DEMO-PAT-05", "Ramesh V (Construction)", "O-", "ipfs://QmDemoPatientReport05"],
  ];

  for (const [id, name, bg, cid] of demoPatients) {
    await (await core.connect(demoHospital).registerDemoPatient(id, name, bg, cid)).wait();
  }

  // 6. Seed 4 Previous Settled Bills (Real On-Chain Previous History)
  const previousBills = [
    [
      "DEMO-PAT-01",
      "120",
      "Viral Fever, CBC Blood Panel & IV Drip",
      "ipfs://QmDemoHospitalBill01",
    ],
    [
      "DEMO-PAT-01",
      "85",
      "Follow-up Chest X-Ray & Respiratory Medication",
      "ipfs://QmDemoHospitalBill02",
    ],
    [
      "DEMO-PAT-02",
      "240",
      "Maternal Prenatal Ultrasound & Iron Therapy",
      "ipfs://QmDemoHospitalBill03",
    ],
    [
      "DEMO-PAT-03",
      "195",
      "Minor Fracture Splint & Orthopedic Consultation",
      "ipfs://QmDemoHospitalBill04",
    ],
  ];

  for (const [pid, amt, desc, cid] of previousBills) {
    await (
      await core
        .connect(demoHospital)
        .submitAndSettleBill(pid, ethers.parseUnits(amt, 6), desc, cid)
    ).wait();
  }

  // 7. Export ABIs & Addresses to frontend-app/utils/contracts.json
  const mockUSDCArtifact = JSON.parse(
    fs.readFileSync("artifacts/contracts/MockUSDC.sol/MockUSDC.json", "utf8")
  );
  const vaultArtifact = JSON.parse(
    fs.readFileSync("artifacts/contracts/AramTrustVault.sol/AramTrustVault.json", "utf8")
  );
  const coreArtifact = JSON.parse(
    fs.readFileSync("artifacts/contracts/UyirCareCore.sol/UyirCareCore.json", "utf8")
  );

  const exportData = {
    network: network.name || "localhost",
    accounts: {
      admin: admin.address,
      demoHospital: demoHospital.address,
      investor2: investor2.address,
      fakeHospital: fakeHospital.address,
      investor3: investor3.address,
    },
    contracts: {
      MockUSDC: { address: mockUSDCAddress, abi: mockUSDCArtifact.abi },
      AramTrustVault: { address: vaultAddress, abi: vaultArtifact.abi },
      UyirCareCore: { address: coreAddress, abi: coreArtifact.abi },
    },
  };

  const frontendUtilsDir = path.resolve("../frontend-app/utils");
  fs.mkdirSync(frontendUtilsDir, { recursive: true });
  fs.writeFileSync(
    path.join(frontendUtilsDir, "contracts.json"),
    JSON.stringify(exportData, null, 2)
  );
  fs.writeFileSync("deployed-addresses.json", JSON.stringify(exportData, null, 2));

  console.log("\n✅ Rich Demo Deployment & Frontend Sync Complete!");
  console.log("   - 3 Investors Seeded (85,000 mUSDC Principal)");
  console.log("   - 5 Demo Patients & 4 Previous Historical Bills Seeded");
  console.log("   - Synced to ../frontend-app/utils/contracts.json");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

