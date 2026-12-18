import { expect } from "chai";
import { network } from "hardhat";

describe("UyirCare & AramTrustVault - Investor Registry & Auto % Yield Test", function () {
  let ethers;
  let admin, investor1, investor2, demoHospital, fakeHospital;
  let mockUSDC, vault, uyirCareCore;

  beforeEach(async function () {
    const conn = await (network.getOrCreate
      ? network.getOrCreate()
      : network.connect());
    ({ ethers } = conn);
    [admin, investor1, investor2, demoHospital, fakeHospital] = await ethers.getSigners();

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

  it("1. புதிய Investor (78,000 mUSDC) பதிவு மற்றும் தானியங்கி 8% வட்டி துல்லியமாகக் கணக்கிடப்பட வேண்டும்", async function () {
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
    expect(allInvestors[1].principalAmount).to.equal(amount2);
    expect(await vault.totalPrincipal()).to.equal(totalExpected);

    // 8% APY (800 bps) - 12 மாதங்கள்: 88,000 * 8% = 7,040 mUSDC
    const expectedAnnualYield = ethers.parseUnits("7040", 6);
    await vault.accrueSimulatedYield(800, 12);

    expect(await vault.getAvailableYield()).to.equal(expectedAnnualYield);
    expect(await vault.totalYieldGenerated()).to.equal(expectedAnnualYield);
  });

  it("2. வட்டியில் இருந்து மருத்துவமனை பில் செலுத்தப்பட்டு, 78,000 அசல் 100% திரும்பக் கிடைக்க வேண்டும்", async function () {
    const deposit78k = ethers.parseUnits("78000", 6);
    // 5% APY (500 bps) - 1 மாதம்: (78,000 * 5%) / 12 = 325 mUSDC
    const expectedMonthlyYield = ethers.parseUnits("325", 6);
    const billAmount = ethers.parseUnits("150", 6);
    const expectedFee = ethers.parseUnits("1.5", 6);
    const expectedLeftYield = ethers.parseUnits("173.5", 6);

    await mockUSDC.mintDemoTokens(investor2.address, deposit78k);
    await mockUSDC.connect(investor2).approve(await vault.getAddress(), deposit78k);
    await vault.connect(investor2).depositCorporateFund("Zoho Demo CSR", deposit78k);

    await vault.accrueSimulatedYield(500, 1);
    expect(await vault.getAvailableYield()).to.equal(expectedMonthlyYield);

    await uyirCareCore.connect(demoHospital).registerDemoPatient(
      "DEMO-PAT-01",
      "Murugan (Demo)",
      "O+",
      "ipfs://QmDemoPatientReport01"
    );

    const adminBalBefore = await mockUSDC.balanceOf(admin.address);

    await uyirCareCore.connect(demoHospital).submitAndSettleBill(
      "DEMO-PAT-01",
      billAmount,
      "Emergency Fever & Lab Test (Demo)",
      "ipfs://QmDemoHospitalBill01"
    );

    const adminBalAfter = await mockUSDC.balanceOf(admin.address);

    expect(await mockUSDC.balanceOf(demoHospital.address)).to.equal(billAmount);
    expect(adminBalAfter - adminBalBefore).to.equal(expectedFee);
    expect(await vault.getAvailableYield()).to.equal(expectedLeftYield);

    // Zero-Loss Proof: 78,000 முழுமையாகத் திரும்பப் பெறுதல்
    await vault.connect(investor2).withdrawFromDeposit(1, deposit78k);
    expect(await mockUSDC.balanceOf(investor2.address)).to.equal(deposit78k);
    expect(await vault.totalPrincipal()).to.equal(0n);

    // இரண்டாவது முறை எடுக்க முயன்றால் தடுக்கப்பட வேண்டும்
    await expect(
      vault.connect(investor2).withdrawFromDeposit(1, deposit78k)
    ).to.be.revertedWith("Deposit already withdrawn");
  });

  it("3. அங்கீகரிக்கப்படாத மருத்துவமனை பில் அனுப்பினால் தடுக்கப்பட வேண்டும்", async function () {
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
