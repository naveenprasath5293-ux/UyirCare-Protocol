import { expect } from "chai";
import { network } from "hardhat";

describe("UyirCare & AramTrustVault v2 — 60/35/5 Resilience & Circuit Breaker Suite", function () {
  let ethers;
  let admin, investor1, investor2, demoHospital, fakeHospital;
  let mockUSDC, vault, uyirCareCore;

  beforeEach(async function () {
    const conn = await (network.getOrCreate
      ? network.getOrCreate()
      : network.connect());
    ({ ethers } = conn);

    [admin, investor1, investor2, demoHospital, fakeHospital] =
      await ethers.getSigners();

    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    mockUSDC = await MockUSDC.deploy();

    const AramTrustVault = await ethers.getContractFactory("AramTrustVault");
    vault = await AramTrustVault.deploy(await mockUSDC.getAddress());

    const UyirCareCore = await ethers.getContractFactory("UyirCareCore");
    uyirCareCore = await UyirCareCore.deploy(await vault.getAddress());

    await vault.setUyirCareCore(await uyirCareCore.getAddress());
    await vault.setHospitalStatus(demoHospital.address, true);
    await uyirCareCore.setHospital(demoHospital.address, true);
  });

  it("1. Dynamic Investors (88,000 mUSDC) & 8% APY -> Exact 60/35/5 Yield Split", async function () {
    const amount1 = ethers.parseUnits("10000", 6);
    const amount2 = ethers.parseUnits("78000", 6);
    const totalExpected = ethers.parseUnits("88000", 6);

    await mockUSDC.mintDemoTokens(investor1.address, amount1);
    await mockUSDC.connect(investor1).approve(await vault.getAddress(), amount1);
    await vault.connect(investor1).depositCorporateFund("Tata Demo CSR", amount1);

    await mockUSDC.mintDemoTokens(investor2.address, amount2);
    await mockUSDC.connect(investor2).approve(await vault.getAddress(), amount2);
    await vault.connect(investor2).depositCorporateFund("External Demo Corp", amount2);

    const allInvestors = await vault.getAllInvestors();
    expect(allInvestors.length).to.equal(2);
    expect(allInvestors[1].investorName).to.equal("External Demo Corp");
    expect(await vault.totalPrincipal()).to.equal(totalExpected);

    // 8% APY for 12 months on 88,000 mUSDC = 7,040 mUSDC total yield
    // 60% Healing = 4,224 | 35% Fear Reserve = 2,464 | 5% Dev = 352
    await vault.accrueSimulatedYield(800, 12);

    expect(await vault.totalYieldGenerated()).to.equal(ethers.parseUnits("7040", 6));
    expect(await vault.healingPoolBalance()).to.equal(ethers.parseUnits("4224", 6));
    expect(await vault.getAvailableYield()).to.equal(ethers.parseUnits("4224", 6));
    expect(await vault.fearReserveBalance()).to.equal(ethers.parseUnits("2464", 6));
    expect(await vault.devMaintenanceBalance()).to.equal(ethers.parseUnits("352", 6));
  });

  it("2. Hospital Settlement from 60% Healing Pool (0% Double-Fee) & 100% Zero-Loss Withdrawal", async function () {
    const deposit78k = ethers.parseUnits("78000", 6);
    const billAmount = ethers.parseUnits("150", 6);

    await mockUSDC.mintDemoTokens(investor2.address, deposit78k);
    await mockUSDC.connect(investor2).approve(await vault.getAddress(), deposit78k);
    await vault.connect(investor2).depositCorporateFund("Zoho Demo CSR", deposit78k);

    // 5% APY for 1 month on 78,000 = 325 mUSDC
    // 60% Healing = 195 | 35% Reserve = 113.75 | 5% Dev = 16.25
    await vault.accrueSimulatedYield(500, 1);
    expect(await vault.getAvailableYield()).to.equal(ethers.parseUnits("195", 6));

    await uyirCareCore.connect(demoHospital).registerDemoPatient(
      "DEMO-PAT-01",
      "Murugan (Demo)",
      "O+",
      "ipfs://QmDemoPatientReport01"
    );

    await uyirCareCore.connect(demoHospital).submitAndSettleBill(
      "DEMO-PAT-01",
      billAmount,
      "Emergency Trauma Surgery (Demo)",
      "ipfs://QmDemoHospitalBill01"
    );

    // Hospital receives full 150 mUSDC; 0% extra per-bill fee; Healing left = 45 mUSDC
    expect(await mockUSDC.balanceOf(demoHospital.address)).to.equal(billAmount);
    expect(await vault.getAvailableYield()).to.equal(ethers.parseUnits("45", 6));
    expect(await vault.fearReserveBalance()).to.equal(ethers.parseUnits("113.75", 6));
    expect(await vault.devMaintenanceBalance()).to.equal(ethers.parseUnits("16.25", 6));

    // 100% Zero-Loss Principal Withdrawal
    await vault.connect(investor2).withdrawFromDeposit(1, deposit78k);
    expect(await mockUSDC.balanceOf(investor2.address)).to.equal(deposit78k);
    expect(await vault.totalPrincipal()).to.equal(0n);

    await expect(
      vault.connect(investor2).withdrawFromDeposit(1, deposit78k)
    ).to.be.revertedWith("Deposit already withdrawn");
  });

  it("3. Tax-First Escrow (33%) + Reserve Cap Overflow (up to 95% Healing) + Fear Reserve Unlock", async function () {
    const deposit100k = ethers.parseUnits("100000", 6);

    await mockUSDC.mintDemoTokens(investor1.address, deposit100k);
    await mockUSDC.connect(investor1).approve(await vault.getAddress(), deposit100k);
    await vault.connect(investor1).depositCorporateFund("Global Web3 DAO", deposit100k);

    // Enable Global USDC Rail: 33% Tax-First Escrow & 200 mUSDC Fear Reserve Cap
    await vault.setTaxEscrowBps(3300);
    await vault.setFearReserveCap(ethers.parseUnits("200", 6));

    // Cycle 1: 12% APY, 1 month = 1,000 mUSDC gross
    // Tax 33% = 330 | Net = 670 | Dev 5% = 33.5
    // Target Reserve 35% = 234.5 -> capped at 200 (34.5 overflows to Healing -> 436.5)
    await vault.accrueSimulatedYield(1200, 1);

    expect(await vault.taxEscrowBalance()).to.equal(ethers.parseUnits("330", 6));
    expect(await vault.devMaintenanceBalance()).to.equal(ethers.parseUnits("33.5", 6));
    expect(await vault.fearReserveBalance()).to.equal(ethers.parseUnits("200", 6));
    expect(await vault.healingPoolBalance()).to.equal(ethers.parseUnits("436.5", 6));

    // Cycle 2: Reserve cap already full -> full 95% of net yield (636.5) goes to Healing
    await vault.accrueSimulatedYield(1200, 1);

    expect(await vault.fearReserveBalance()).to.equal(ethers.parseUnits("200", 6));
    expect(await vault.healingPoolBalance()).to.equal(ethers.parseUnits("1073", 6));

    // Bear Market Emergency: Unlock 150 mUSDC from Fear Reserve into Healing Pool
    await vault.unlockFearReserve(ethers.parseUnits("150", 6));
    expect(await vault.fearReserveBalance()).to.equal(ethers.parseUnits("50", 6));
    expect(await vault.healingPoolBalance()).to.equal(ethers.parseUnits("1223", 6));
  });

  it("4. De-Peg Circuit Breaker (<$0.985) Blocks New Deposits/Yield but NEVER Blocks Care or Principal", async function () {
    const deposit100k = ethers.parseUnits("100000", 6);

    await mockUSDC.mintDemoTokens(investor1.address, deposit100k);
    await mockUSDC.connect(investor1).approve(await vault.getAddress(), deposit100k);
    await vault.connect(investor1).depositCorporateFund("Tata Demo CSR", deposit100k);

    // Accrue 1,000 mUSDC -> 600 mUSDC in Healing Pool
    await vault.accrueSimulatedYield(1200, 1);

    // Simulate USDC De-Peg to $0.980 (< $0.985 threshold)
    await vault.updateUsdcPriceFeed(98_000_000, false);
    expect(await vault.emergencyDepegMode()).to.equal(true);

    // New deposits & yield allocations MUST revert
    await expect(
      vault.connect(investor2).depositCorporateFund("Blocked Corp", ethers.parseUnits("1000", 6))
    ).to.be.revertedWith("AramTrust: Emergency De-Peg Circuit Breaker active");

    await expect(
      vault.accrueSimulatedYield(800, 1)
    ).to.be.revertedWith("AramTrust: Emergency De-Peg Circuit Breaker active");

    // Patient hospital settlement MUST STILL SUCCEED during De-Peg
    await uyirCareCore.connect(demoHospital).registerDemoPatient(
      "DEMO-PAT-03",
      "Selvi (Demo)",
      "A+",
      "ipfs://QmDemoPatientReport03"
    );
    const bill100 = ethers.parseUnits("100", 6);
    await uyirCareCore.connect(demoHospital).submitAndSettleBill(
      "DEMO-PAT-03",
      bill100,
      "Critical Maternal Care",
      "ipfs://QmDemoBill03"
    );
    expect(await mockUSDC.balanceOf(demoHospital.address)).to.equal(bill100);
    expect(await vault.healingPoolBalance()).to.equal(ethers.parseUnits("500", 6));

    // Corporate 100% Zero-Loss Principal Withdrawal MUST STILL SUCCEED during De-Peg
    await vault.connect(investor1).withdrawFromDeposit(1, deposit100k);
    expect(await mockUSDC.balanceOf(investor1.address)).to.equal(deposit100k);
    expect(await vault.totalPrincipal()).to.equal(0n);

    // Recovery when USDC returns to $0.995 (>= $0.990 threshold)
    await vault.updateUsdcPriceFeed(99_500_000, false);
    expect(await vault.emergencyDepegMode()).to.equal(false);
  });

  it("5. Reject Billing Claims from Unverified Hospitals (Fraud Guard)", async function () {
    await uyirCareCore.connect(demoHospital).registerDemoPatient(
      "DEMO-PAT-02",
      "Lakshmi (Demo)",
      "B+",
      "ipfs://QmDemoPatientReport02"
    );

    const billAmount = ethers.parseUnits("100", 6);
    await expect(
      uyirCareCore.connect(fakeHospital).submitAndSettleBill(
        "DEMO-PAT-02",
        billAmount,
        "Fake Claim",
        "ipfs://QmFakeBill"
      )
    ).to.be.revertedWith("UyirCare: Caller is not a verified hospital");
  });
});
