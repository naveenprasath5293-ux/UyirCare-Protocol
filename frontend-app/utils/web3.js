import { ethers } from "ethers";
import contractData from "./contracts.json";

export const RPC_URL = "http://127.0.0.1:8545";

export function getProvider() {
  return new ethers.JsonRpcProvider(RPC_URL);
}

export function getReadContracts() {
  const provider = getProvider();
  const { MockUSDC, AramTrustVault, UyirCareCore } = contractData.contracts;

  return {
    provider,
    accounts: contractData.accounts,
    addresses: {
      MockUSDC: MockUSDC.address,
      AramTrustVault: AramTrustVault.address,
      UyirCareCore: UyirCareCore.address,
    },
    mockUSDC: new ethers.Contract(MockUSDC.address, MockUSDC.abi, provider),
    vault: new ethers.Contract(AramTrustVault.address, AramTrustVault.abi, provider),
    core: new ethers.Contract(UyirCareCore.address, UyirCareCore.abi, provider),
  };
}

// signerIndex: 0 = Admin/Investor 1, 1 = Verified Hospital, 2 = Investor 2, 3 = Fake Hospital
export async function getWriteContracts(signerIndex = 0) {
  const provider = getProvider();
  const signer = await provider.getSigner(signerIndex);
  const { MockUSDC, AramTrustVault, UyirCareCore } = contractData.contracts;

  return {
    signer,
    signerAddress: await signer.getAddress(),
    accounts: contractData.accounts,
    addresses: {
      MockUSDC: MockUSDC.address,
      AramTrustVault: AramTrustVault.address,
      UyirCareCore: UyirCareCore.address,
    },
    mockUSDC: new ethers.Contract(MockUSDC.address, MockUSDC.abi, signer),
    vault: new ethers.Contract(AramTrustVault.address, AramTrustVault.abi, signer),
    core: new ethers.Contract(UyirCareCore.address, UyirCareCore.abi, signer),
  };
}

export function formatUSDC(rawAmount) {
  if (!rawAmount) return "0.00";
  const num = Number(ethers.formatUnits(rawAmount, 6));
  return num.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseUSDC(amountStr) {
  return ethers.parseUnits(String(amountStr), 6);
}

export function shortenAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
