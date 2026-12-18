// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MockUSDC
 * @notice Testnet Demo Stablecoin (6 decimals) for UyirCare & AramTrustVault
 */
contract MockUSDC is ERC20, Ownable {
    constructor() ERC20("UyirCare Demo USDC", "mUSDC") Ownable(msg.sender) {
        // டெமோவுக்காக ஆரம்பமாக 1,000,000 mUSDC உருவாக்கம்
        _mint(msg.sender, 1_000_000 * 10 ** decimals());
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    // டெமோ கார்ப்பரேட் ஃபண்ட் அல்லது Aave DeFi Yield-ஐ உடனே உருவாக்க
    function mintDemoTokens(address _to, uint256 _amount) external {
        _mint(_to, _amount);
    }
}
