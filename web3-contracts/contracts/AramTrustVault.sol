// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IMockUSDC is IERC20 {
    function mintDemoTokens(address _to, uint256 _amount) external;
}

/**
 * @title AramTrustVault
 * @notice UyirCare - Lossless DeFi Yield Vault with Investor Registry & Auto % Interest Engine
 */
contract AramTrustVault is Ownable, ReentrancyGuard {
    IMockUSDC public immutable stablecoin;

    uint256 public totalPrincipal;       // அனைத்து Investors-ன் மொத்த அசல்
    uint256 public totalYieldGenerated;  // இதுவரை உருவான மொத்த DeFi வட்டி
    uint256 public totalBillsSettled;    // இதுவரை மருத்துவமனைகளுக்குச் செலுத்திய மொத்த தொகை
    uint256 public platformFeeBps = 100; // 100 Basis Points = 1% Platform Fee
    address public uyirCareCore;

    struct InvestorRecord {
        uint256 investorId;
        string investorName;
        address wallet;
        uint256 principalAmount;
        uint256 depositedAt;
        bool withdrawn;
    }

    struct YieldLog {
        uint256 logId;
        uint256 principalBase;
        uint256 apyBps;      // எ.கா: 800 = 8.00% APY, 500 = 5.00% APY
        uint256 monthsCount; // எ.கா: 1 = 1 மாதம், 12 = 1 ஆண்டு
        uint256 yieldAmount;
        uint256 timestamp;
    }

    mapping(address => uint256) public donorPrincipal;
    mapping(address => bool) public verifiedHospitals;

    InvestorRecord[] public investors;
    YieldLog[] public yieldLogs;

    event CorporateDeposited(
        uint256 indexed investorId,
        address indexed donor,
        string investorName,
        uint256 amount,
        uint256 timestamp
    );
    event PrincipalWithdrawn(
        uint256 indexed investorId,
        address indexed donor,
        uint256 amount
    );
    event YieldAccrued(
        uint256 indexed logId,
        uint256 principalBase,
        uint256 apyBps,
        uint256 monthsCount,
        uint256 yieldAmount
    );
    event HospitalVerified(address indexed hospital, bool status);
    event MedicalBillSettled(
        address indexed hospital,
        string patientAbhaId,
        uint256 billAmount,
        uint256 platformFee
    );

    modifier onlyAuthorized() {
        require(
            msg.sender == owner() || msg.sender == uyirCareCore,
            "AramTrust: Not authorized"
        );
        _;
    }

    constructor(address _stablecoinAddress) Ownable(msg.sender) {
        require(_stablecoinAddress != address(0), "Invalid token address");
        stablecoin = IMockUSDC(_stablecoinAddress);
    }

    // 1. மருத்துவமனை அங்கீகாரம் & Core இணைப்பு
    function setHospitalStatus(address _hospital, bool _status) external onlyOwner {
        verifiedHospitals[_hospital] = _status;
        emit HospitalVerified(_hospital, _status);
    }

    function setUyirCareCore(address _coreAddress) external onlyOwner {
        uyirCareCore = _coreAddress;
    }

    // 2. புதிய Investor உருவாக்கி எந்தத் தொகையையும் டெபாசிட் செய்தல் (எ.கா: 78,000 mUSDC)
    function depositCorporateFund(
        string calldata _investorName,
        uint256 _amount
    ) external nonReentrant returns (uint256) {
        require(bytes(_investorName).length > 0, "Investor name required");
        require(_amount > 0, "Amount must be greater than 0");
        require(
            stablecoin.transferFrom(msg.sender, address(this), _amount),
            "Transfer failed"
        );

        donorPrincipal[msg.sender] += _amount;
        totalPrincipal += _amount;

        uint256 newId = investors.length + 1;
        investors.push(
            InvestorRecord({
                investorId: newId,
                investorName: _investorName,
                wallet: msg.sender,
                principalAmount: _amount,
                depositedAt: block.timestamp,
                withdrawn: false
            })
        );

        emit CorporateDeposited(newId, msg.sender, _investorName, _amount, block.timestamp);
        return newId;
    }

    // 3. Investor தங்களின் அசலை (Zero-Loss) முழுமையாகவோ பகுதியாகவோ திரும்பப் பெறுதல்
    function withdrawFromDeposit(
        uint256 _investorId,
        uint256 _amount
    ) external nonReentrant {
        require(_investorId > 0 && _investorId <= investors.length, "Invalid investor ID");
        InvestorRecord storage rec = investors[_investorId - 1];

        require(rec.wallet == msg.sender, "AramTrust: Not deposit owner");
        require(!rec.withdrawn, "Deposit already withdrawn");
        require(_amount > 0 && rec.principalAmount >= _amount, "Insufficient principal");

        rec.principalAmount -= _amount;
        if (rec.principalAmount == 0) {
            rec.withdrawn = true;
        }

        donorPrincipal[msg.sender] -= _amount;
        totalPrincipal -= _amount;

        require(stablecoin.transfer(msg.sender, _amount), "Transfer failed");

        emit PrincipalWithdrawn(_investorId, msg.sender, _amount);
    }

    // 4. துல்லியமான % வட்டி கணக்கீட்டு சூத்திரம் (Preview-க்காகவும் பயன்படும்)
    // உதாரணம்: 78,000 mUSDC * 8% (800 bps) * 12 மாதங்கள் = 6,240 mUSDC
    function calculateYield(
        uint256 _principal,
        uint256 _apyBps,
        uint256 _months
    ) public pure returns (uint256) {
        return (_principal * _apyBps * _months) / (10000 * 12);
    }

    // 5. தானியங்கி DeFi வட்டி (Simulated Aave Yield) உருவாக்கி பதிவு செய்தல்
    function accrueSimulatedYield(
        uint256 _apyBps,
        uint256 _months
    ) external nonReentrant returns (uint256) {
        require(totalPrincipal > 0, "No principal deposited");
        require(_apyBps > 0 && _apyBps <= 5000, "APY must be 0.01% to 50%");
        require(_months > 0 && _months <= 120, "Months must be 1 to 120");

        uint256 yieldAmount = calculateYield(totalPrincipal, _apyBps, _months);
        require(yieldAmount > 0, "Calculated yield is 0");

        // துல்லியமாகக் கணக்கிட்ட வட்டியை மட்டும் Vault-ல் சேர்த்தல்
        stablecoin.mintDemoTokens(address(this), yieldAmount);
        totalYieldGenerated += yieldAmount;

        uint256 newLogId = yieldLogs.length + 1;
        yieldLogs.push(
            YieldLog({
                logId: newLogId,
                principalBase: totalPrincipal,
                apyBps: _apyBps,
                monthsCount: _months,
                yieldAmount: yieldAmount,
                timestamp: block.timestamp
            })
        );

        emit YieldAccrued(newLogId, totalPrincipal, _apyBps, _months, yieldAmount);
        return yieldAmount;
    }

    // 6. தற்போது மருத்துவமனைக்குப் பயன்படுத்தத் தயாராக உள்ள வட்டி
    function getAvailableYield() public view returns (uint256) {
        uint256 currentBalance = stablecoin.balanceOf(address(this));
        if (currentBalance <= totalPrincipal) {
            return 0;
        }
        return currentBalance - totalPrincipal;
    }

    // 7. வட்டியில் இருந்து மட்டும் மருத்துவமனை பில் + 1% பிளாட்ஃபார்ம் கட்டணம் செலுத்துதல்
    function settleHospitalBill(
        address _hospital,
        uint256 _billAmount,
        string calldata _patientAbhaId
    ) external onlyAuthorized nonReentrant {
        require(verifiedHospitals[_hospital], "Hospital not verified");
        require(_billAmount > 0, "Bill must be > 0");

        uint256 fee = (_billAmount * platformFeeBps) / 10000;
        uint256 totalRequired = _billAmount + fee;

        require(
            getAvailableYield() >= totalRequired,
            "Insufficient DeFi yield available"
        );

        totalBillsSettled += _billAmount;

        require(stablecoin.transfer(_hospital, _billAmount), "Hospital payout failed");

        if (fee > 0) {
            require(stablecoin.transfer(owner(), fee), "Fee transfer failed");
        }

        emit MedicalBillSettled(_hospital, _patientAbhaId, _billAmount, fee);
    }

    // 8. வெப்சைட் டேபிள்களுக்கான Read Functions
    function getAllInvestors() external view returns (InvestorRecord[] memory) {
        return investors;
    }

    function getInvestorCount() external view returns (uint256) {
        return investors.length;
    }

    function getAllYieldLogs() external view returns (YieldLog[] memory) {
        return yieldLogs;
    }
}
