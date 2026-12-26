// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IMockUSDC is IERC20 {
    function mintDemoTokens(address _to, uint256 _amount) external;
}

/**
 * @title AramTrustVault (v2 — Bear-Market Resilient Lossless DeFi Vault)
 * @notice Protects 100% of corporate donor principal while harvesting monthly DeFi yield
 *         with Tax-First Escrow, 60/35/5 split, Fear-Market Reserve Cap overflow,
 *         and a De-Peg Circuit Breaker that never halts critical patient bill settlements.
 */
contract AramTrustVault is Ownable, ReentrancyGuard {
    IMockUSDC public immutable stablecoin;

    // --- Core Accounting (100% Zero-Loss Principal Invariant) ---
    uint256 public totalPrincipal;
    uint256 public totalYieldGenerated;
    uint256 public totalBillsSettled;

    // Single 5% Dev fee is taken at monthly yield harvest (0% per-bill fee prevents double-charging)
    uint256 public platformFeeBps = 0;
    address public uyirCareCore;

    // --- 60 / 35 / 5 Allocation Constants (Basis Points, 10000 = 100%) ---
    uint256 public constant BPS_DENOMINATOR = 10000;
    uint256 public constant HEALING_BPS = 6000; // 60% Medical Healing Pool
    uint256 public constant RESERVE_BPS = 3500; // 35% Fear-Market Reserve Buffer
    uint256 public constant DEV_BPS = 500;      //  5% Development & Maintenance

    // --- Protected Yield Buckets (Strictly Ring-Fenced from totalPrincipal) ---
    uint256 public healingPoolBalance;
    uint256 public fearReserveBalance;
    uint256 public devMaintenanceBalance;
    uint256 public taxEscrowBalance;

    // --- Resilience Controls (Tax-First Escrow, Reserve Cap, Bear Mode, Circuit Breaker) ---
    uint256 public taxEscrowBps = 0;            // Set to 3300 (33%) for Global USDC Tax-First rail
    uint256 public fearReserveCap = 0;          // 0 = uncapped; >0 routes overflow to Healing Pool (up to 95%)
    bool public bearMarketMode = false;         // When true, 95% of harvested yield goes straight to Healing

    // Chainlink-compatible 8-decimal USD price tracking ($1.00 = 100_000_000)
    uint256 public constant DEPEG_EMERGENCY_THRESHOLD = 98_500_000; // $0.985
    uint256 public constant DEPEG_RECOVERY_THRESHOLD = 99_000_000;  // $0.990
    uint256 public lastUsdcPrice8Dec = 100_000_000;
    bool public emergencyDepegMode = false;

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
        uint256 apyBps;
        uint256 monthsCount;
        uint256 yieldAmount;
        uint256 timestamp;
    }

    mapping(address => uint256) public donorPrincipal;
    mapping(address => bool) public verifiedHospitals;

    InvestorRecord[] public investors;
    YieldLog[] public yieldLogs;

    // --- Events ---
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
    event YieldHarvestedSplit(
        uint256 indexed logId,
        uint256 grossYield,
        uint256 taxEscrowCut,
        uint256 healingCut,
        uint256 reserveCut,
        uint256 devCut
    );
    event FearReserveUnlocked(uint256 amount, uint256 remainingReserve, uint256 newHealingBalance);
    event BearMarketModeUpdated(bool active);
    event FearReserveCapUpdated(uint256 newCap);
    event TaxEscrowBpsUpdated(uint256 newTaxEscrowBps);
    event DepegCircuitBreakerUpdated(bool active, uint256 price8Dec, bool oracleStale);
    event DevFundsWithdrawn(address indexed recipient, uint256 amount);
    event TaxEscrowWithdrawn(address indexed recipient, uint256 amount);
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

    modifier whenNotDepegged() {
        require(
            !emergencyDepegMode,
            "AramTrust: Emergency De-Peg Circuit Breaker active"
        );
        _;
    }

    constructor(address _stablecoinAddress) Ownable(msg.sender) {
        require(_stablecoinAddress != address(0), "Invalid token address");
        stablecoin = IMockUSDC(_stablecoinAddress);
    }

    // =========================================================================
    // 1. GOVERNANCE & RESILIENCE CONFIGURATION (Owner-Only / Multi-Sig Target)
    // =========================================================================

    function setHospitalStatus(address _hospital, bool _status) external onlyOwner {
        verifiedHospitals[_hospital] = _status;
        emit HospitalVerified(_hospital, _status);
    }

    function setUyirCareCore(address _coreAddress) external onlyOwner {
        require(_coreAddress != address(0), "Invalid core address");
        uyirCareCore = _coreAddress;
    }

    function setPlatformFeeBps(uint256 _feeBps) external onlyOwner {
        require(_feeBps <= 500, "Fee cannot exceed 5% CSR cap");
        platformFeeBps = _feeBps;
    }

    /// @notice Configure Tax-First Escrow rate (e.g., 3300 = 33% for Global USDC rail; 0 = 12A exempt)
    function setTaxEscrowBps(uint256 _taxEscrowBps) external onlyOwner {
        require(_taxEscrowBps <= 4000, "Tax escrow cannot exceed 40%");
        taxEscrowBps = _taxEscrowBps;
        emit TaxEscrowBpsUpdated(_taxEscrowBps);
    }

    /// @notice Set 3-to-6 month target cap for Fear-Market Reserve (0 = uncapped)
    function setFearReserveCap(uint256 _newCap) external onlyOwner {
        fearReserveCap = _newCap;
        emit FearReserveCapUpdated(_newCap);
    }

    /// @notice Toggle Bear Market Mode (routes 95% of net yield directly to Medical Healing)
    function setBearMarketMode(bool _active) external onlyOwner {
        bearMarketMode = _active;
        emit BearMarketModeUpdated(_active);
    }

    /// @notice Move saved Fear-Market Reserve funds into Medical Healing Pool during bear markets
    function unlockFearReserve(uint256 _amount) external onlyOwner nonReentrant {
        require(_amount > 0 && _amount <= fearReserveBalance, "Insufficient fear reserve");
        fearReserveBalance -= _amount;
        healingPoolBalance += _amount;
        emit FearReserveUnlocked(_amount, fearReserveBalance, healingPoolBalance);
    }

    /// @notice Risk Oracle Hook: checks USDC price (8 decimals) & oracle health
    /// @dev Triggers Emergency Mode if price < $0.985 or oracle is stale/unavailable
    function updateUsdcPriceFeed(
        uint256 _price8Dec,
        bool _oracleStaleOrUnavailable
    ) external onlyOwner {
        lastUsdcPrice8Dec = _price8Dec;
        if (_oracleStaleOrUnavailable || _price8Dec < DEPEG_EMERGENCY_THRESHOLD) {
            emergencyDepegMode = true;
        } else if (_price8Dec >= DEPEG_RECOVERY_THRESHOLD) {
            emergencyDepegMode = false;
        }
        emit DepegCircuitBreakerUpdated(emergencyDepegMode, _price8Dec, _oracleStaleOrUnavailable);
    }

    /// @notice Manual Circuit Breaker switch for Viva / Emergency Governance demos
    function setEmergencyDepegMode(bool _active) external onlyOwner {
        emergencyDepegMode = _active;
        emit DepegCircuitBreakerUpdated(_active, lastUsdcPrice8Dec, false);
    }

    // =========================================================================
    // 2. ZERO-LOSS CORPORATE ENDOWMENT CUSTODY
    // =========================================================================

    function depositCorporateFund(
        string calldata _investorName,
        uint256 _amount
    ) external nonReentrant whenNotDepegged returns (uint256) {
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

    /// @notice 100% Zero-Loss Principal Withdrawal — NEVER blocked by yield rules or circuit breaker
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

    // =========================================================================
    // 3. MONTHLY YIELD HARVEST ENGINE (Tax-First Escrow -> 60 / 35 / 5 Split)
    // =========================================================================

    function calculateYield(
        uint256 _principal,
        uint256 _apyBps,
        uint256 _months
    ) public pure returns (uint256) {
        return (_principal * _apyBps * _months) / (BPS_DENOMINATOR * 12);
    }

    function accrueSimulatedYield(
        uint256 _apyBps,
        uint256 _months
    ) external nonReentrant whenNotDepegged returns (uint256) {
        require(totalPrincipal > 0, "No principal deposited");
        require(_apyBps > 0 && _apyBps <= 5000, "APY must be 0.01% to 50%");
        require(_months > 0 && _months <= 120, "Months must be 1 to 120");

        uint256 yieldAmount = calculateYield(totalPrincipal, _apyBps, _months);
        require(yieldAmount > 0, "Calculated yield is 0");

        stablecoin.mintDemoTokens(address(this), yieldAmount);
        totalYieldGenerated += yieldAmount;

        // Step A: Deduct Tax-First Escrow (if enabled for Global USDC rail)
        uint256 taxCut = (yieldAmount * taxEscrowBps) / BPS_DENOMINATOR;
        uint256 netYield = yieldAmount - taxCut;
        taxEscrowBalance += taxCut;

        // Step B: Allocate 5% Development & Maintenance
        uint256 devCut = (netYield * DEV_BPS) / BPS_DENOMINATOR;

        // Step C: Allocate 35% Fear-Market Reserve (with Reserve Cap overflow & Bear Mode guard)
        uint256 reserveCut = 0;
        if (!bearMarketMode) {
            uint256 targetReserve = (netYield * RESERVE_BPS) / BPS_DENOMINATOR;
            if (fearReserveCap > 0) {
                if (fearReserveBalance >= fearReserveCap) {
                    reserveCut = 0; // Reserve full -> 35% overflows to Medical Healing (95% total)
                } else {
                    uint256 roomLeft = fearReserveCap - fearReserveBalance;
                    reserveCut = targetReserve > roomLeft ? roomLeft : targetReserve;
                }
            } else {
                reserveCut = targetReserve;
            }
        }

        // Step D: Remaining (60% normal; up to 95% on cap/bear mode) -> Medical Healing (0 dust lost)
        uint256 healingCut = netYield - devCut - reserveCut;

        devMaintenanceBalance += devCut;
        fearReserveBalance += reserveCut;
        healingPoolBalance += healingCut;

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
        emit YieldHarvestedSplit(newLogId, yieldAmount, taxCut, healingCut, reserveCut, devCut);
        return yieldAmount;
    }

    // =========================================================================
    // 4. HOSPITAL BILL SETTLEMENT & TREASURY WITHDRAWALS
    // =========================================================================

    /// @notice Returns immediately spendable yield in the Medical Healing Pool
    function getAvailableYield() public view returns (uint256) {
        return healingPoolBalance;
    }

    /// @notice Settles verified hospital bills from Medical Healing Pool (runs 24x7 even in De-Peg Mode)
    function settleHospitalBill(
        address _hospital,
        uint256 _billAmount,
        string calldata _patientAbhaId
    ) external onlyAuthorized nonReentrant {
        require(verifiedHospitals[_hospital], "Hospital not verified");
        require(_billAmount > 0, "Bill must be > 0");

        uint256 fee = (_billAmount * platformFeeBps) / BPS_DENOMINATOR;
        uint256 totalRequired = _billAmount + fee;

        require(
            healingPoolBalance >= totalRequired,
            "Insufficient DeFi yield available"
        );

        healingPoolBalance -= totalRequired;
        totalBillsSettled += _billAmount;

        require(stablecoin.transfer(_hospital, _billAmount), "Hospital payout failed");
        if (fee > 0) {
            require(stablecoin.transfer(owner(), fee), "Fee transfer failed");
        }

        emit MedicalBillSettled(_hospital, _patientAbhaId, _billAmount, fee);
    }

    function withdrawDevFunds(address _to, uint256 _amount) external onlyOwner nonReentrant {
        require(_to != address(0), "Invalid recipient");
        require(_amount > 0 && _amount <= devMaintenanceBalance, "Insufficient dev balance");
        devMaintenanceBalance -= _amount;
        require(stablecoin.transfer(_to, _amount), "Dev transfer failed");
        emit DevFundsWithdrawn(_to, _amount);
    }

    function withdrawTaxEscrow(address _to, uint256 _amount) external onlyOwner nonReentrant {
        require(_to != address(0), "Invalid recipient");
        require(_amount > 0 && _amount <= taxEscrowBalance, "Insufficient tax escrow");
        taxEscrowBalance -= _amount;
        require(stablecoin.transfer(_to, _amount), "Tax escrow transfer failed");
        emit TaxEscrowWithdrawn(_to, _amount);
    }

    // =========================================================================
    // 5. READ-ONLY VIEW HELPERS
    // =========================================================================

    function getResilienceSummary()
        external
        view
        returns (
            uint256 _totalPrincipal,
            uint256 _healingPool,
            uint256 _fearReserve,
            uint256 _devMaintenance,
            uint256 _taxEscrow,
            uint256 _fearReserveCap,
            bool _bearMarketMode,
            bool _emergencyDepegMode,
            uint256 _lastUsdcPrice8Dec
        )
    {
        return (
            totalPrincipal,
            healingPoolBalance,
            fearReserveBalance,
            devMaintenanceBalance,
            taxEscrowBalance,
            fearReserveCap,
            bearMarketMode,
            emergencyDepegMode,
            lastUsdcPrice8Dec
        );
    }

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
