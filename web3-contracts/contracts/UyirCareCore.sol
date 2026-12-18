// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IAramTrustVault {
    function settleHospitalBill(
        address _hospital,
        uint256 _billAmount,
        string calldata _patientAbhaId
    ) external;
}

/**
 * @title UyirCareCore
 * @notice Simplified Demo Patient Registry & Automated Hospital Bill Settlement
 */
contract UyirCareCore is Ownable, ReentrancyGuard {
    IAramTrustVault public immutable aramTrustVault;

    mapping(address => bool) public verifiedHospitals;

    struct DemoPatient {
        string patientId;       // எ.கா: DEMO-PAT-01
        string name;            // எ.கா: Murugan (Demo)
        string bloodGroup;      // எ.கா: O+
        string reportIpfsCid;   // டெமோ மெடிக்கல் ரிப்போர்ட் ஹாஷ்
        bool exists;
    }

    struct MedicalBill {
        uint256 billId;
        string patientId;
        address hospital;
        string treatmentDetails;
        uint256 amount;
        string billIpfsCid;
        uint256 timestamp;
    }

    mapping(string => DemoPatient) public patients;
    MedicalBill[] public allBills;

    event HospitalStatusUpdated(address indexed hospital, bool status);
    event DemoPatientRegistered(string patientId, string name, string bloodGroup);
    event BillSettled(
        uint256 indexed billId,
        string patientId,
        address indexed hospital,
        uint256 amount,
        string treatmentDetails
    );

    modifier onlyHospital() {
        require(verifiedHospitals[msg.sender], "UyirCare: Caller is not a verified hospital");
        _;
    }

    constructor(address _vaultAddress) Ownable(msg.sender) {
        require(_vaultAddress != address(0), "Invalid vault address");
        aramTrustVault = IAramTrustVault(_vaultAddress);
    }

    // 1. டெமோ மருத்துவமனையை அங்கீகரித்தல்
    function setHospital(address _hospital, bool _status) external onlyOwner {
        verifiedHospitals[_hospital] = _status;
        emit HospitalStatusUpdated(_hospital, _status);
    }

    // 2. டெமோ நோயாளியைப் பதிவு செய்தல் (Admin அல்லது Verified Hospital)
    function registerDemoPatient(
        string calldata _patientId,
        string calldata _name,
        string calldata _bloodGroup,
        string calldata _reportIpfsCid
    ) external {
        require(
            msg.sender == owner() || verifiedHospitals[msg.sender],
            "UyirCare: Not authorized"
        );
        require(bytes(_patientId).length > 0, "Invalid Patient ID");

        patients[_patientId] = DemoPatient({
            patientId: _patientId,
            name: _name,
            bloodGroup: _bloodGroup,
            reportIpfsCid: _reportIpfsCid,
            exists: true
        });

        emit DemoPatientRegistered(_patientId, _name, _bloodGroup);
    }

    // 3. மருத்துவமனை பில் சமர்ப்பித்து AramTrust Vault வட்டியில் பணம் பெறுதல்
    function submitAndSettleBill(
        string calldata _patientId,
        uint256 _billAmount,
        string calldata _treatmentDetails,
        string calldata _billIpfsCid
    ) external onlyHospital nonReentrant {
        require(patients[_patientId].exists, "Demo patient not registered");
        require(_billAmount > 0, "Bill amount must be > 0");

        // AramTrustVault-ல் இருந்து வட்டியை மருத்துவமனைக்கு அனுப்புதல்
        aramTrustVault.settleHospitalBill(msg.sender, _billAmount, _patientId);

        uint256 newBillId = allBills.length + 1;
        allBills.push(
            MedicalBill({
                billId: newBillId,
                patientId: _patientId,
                hospital: msg.sender,
                treatmentDetails: _treatmentDetails,
                amount: _billAmount,
                billIpfsCid: _billIpfsCid,
                timestamp: block.timestamp
            })
        );

        emit BillSettled(newBillId, _patientId, msg.sender, _billAmount, _treatmentDetails);
    }

    // 4. வெப்சைட்டில் மொத்த பில் வரலாற்றைக் காட்ட (Transparency Portal)
    function getTotalBills() external view returns (uint256) {
        return allBills.length;
    }

    function getAllBills() external view returns (MedicalBill[] memory) {
        return allBills;
    }
}
