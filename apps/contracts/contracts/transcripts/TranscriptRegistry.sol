// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IQorePQC} from "bowline/contracts/precompiles/IQorePQC.sol";
import {PQApproval} from "bowline/contracts/approval/PQApproval.sol";
import {PQText} from "bowline/contracts/approval/PQText.sol";

/// @title TranscriptRegistry
/// @notice Records sealed academic transcripts on QoreChain. An accrediting body, pinned by its
/// post-quantum key at deployment, accredits registrars; accredited registrars record the hash of each
/// transcript they seal to a receiving institution; anyone can read a transcript's status.
/// @dev Every accreditation, issue and revocation is an ML-DSA-87 approval checked with QoreChain's
/// PQC precompiles through Bowline's `PQApproval`.
contract TranscriptRegistry {
    string public constant APP = "testamur-v1";
    string public constant EVM_CHAIN_ID = "9800";
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";

    enum Status {
        Unknown,
        Genuine,
        Revoked
    }

    struct Record {
        address issuer;
        address recipient;
        string storageURI;
        bytes32 envelopeHash;
        uint64 issuedAt;
        bool revoked;
        uint64 revokedAt;
    }

    address public immutable body;
    bytes32 public immutable bodyKeyHash;

    mapping(address registrar => bool) public accredited;
    mapping(address account => bytes32) public cardHash;
    mapping(address signer => mapping(uint256 nonce => bool)) public usedNonce;
    mapping(bytes32 docHash => Record) private _records;

    event Accredited(address indexed registrar);
    event CardPublished(address indexed account, bytes card);
    event Issued(
        bytes32 indexed docHash,
        address indexed issuer,
        address indexed recipient,
        string storageURI,
        bytes32 envelopeHash
    );
    event Revoked(bytes32 indexed docHash);

    error NotBody();
    error NotAccredited();
    error DocExists();
    error UnknownDoc();
    error NotIssuer();
    error NoCard();
    error NonceUsed(uint256 nonce);
    error AlreadyRevoked();

    /// @param body_ The accrediting body. Its ML-DSA-87 key must be registered with proof of possession.
    constructor(address body_) {
        body = body_;
        bodyKeyHash = _provenKeyHash(body_);
    }

    /// @notice The body accredits `registrar` with its signature over `accreditText(registrar, nonce)`.
    function accredit(address registrar, uint256 nonce, bytes calldata pqSignature) external {
        if (msg.sender != body) revert NotBody();
        _useNonce(msg.sender, nonce);
        bytes32 keyHash = PQApproval.verify(msg.sender, COSMOS_CHAIN_ID, bytes(accreditText(registrar, nonce)), pqSignature);
        if (keyHash != bodyKeyHash) revert NotBody();
        accredited[registrar] = true;
        emit Accredited(registrar);
    }

    /// @notice Publishes the caller's recipient card; senders check it against the caller's on-chain keys.
    function publishCard(bytes calldata card) external {
        if (card.length == 0) revert NoCard();
        cardHash[msg.sender] = keccak256(card);
        emit CardPublished(msg.sender, card);
    }

    /// @notice An accredited registrar records a transcript sealed to `recipient`.
    function issue(
        bytes32 docHash,
        address recipient,
        string calldata storageURI,
        bytes32 envelopeHash,
        uint256 nonce,
        bytes calldata pqSignature
    ) external {
        if (!accredited[msg.sender]) revert NotAccredited();
        if (_records[docHash].issuer != address(0)) revert DocExists();
        if (cardHash[recipient] == bytes32(0)) revert NoCard();
        _useNonce(msg.sender, nonce);
        PQApproval.verify(
            msg.sender,
            COSMOS_CHAIN_ID,
            bytes(issueText(docHash, recipient, envelopeHash, nonce)),
            pqSignature
        );
        _records[docHash] = Record({
            issuer: msg.sender,
            recipient: recipient,
            storageURI: storageURI,
            envelopeHash: envelopeHash,
            issuedAt: uint64(block.timestamp),
            revoked: false,
            revokedAt: 0
        });
        emit Issued(docHash, msg.sender, recipient, storageURI, envelopeHash);
    }

    /// @notice The original issuer revokes a transcript.
    function revoke(bytes32 docHash, uint256 nonce, bytes calldata pqSignature) external {
        Record storage record = _records[docHash];
        if (record.issuer == address(0)) revert UnknownDoc();
        if (record.issuer != msg.sender) revert NotIssuer();
        if (record.revoked) revert AlreadyRevoked();
        _useNonce(msg.sender, nonce);
        PQApproval.verify(msg.sender, COSMOS_CHAIN_ID, bytes(revokeText(docHash, nonce)), pqSignature);
        record.revoked = true;
        record.revokedAt = uint64(block.timestamp);
        emit Revoked(docHash);
    }

    /// @notice Genuine, revoked or unknown, with the issuer and the dates.
    function status(bytes32 docHash)
        external
        view
        returns (Status state, address issuer, uint64 issuedAt, uint64 revokedAt)
    {
        Record storage record = _records[docHash];
        if (record.issuer == address(0)) return (Status.Unknown, address(0), 0, 0);
        state = record.revoked ? Status.Revoked : Status.Genuine;
        return (state, record.issuer, record.issuedAt, record.revokedAt);
    }

    function recordOf(bytes32 docHash) external view returns (Record memory) {
        return _records[docHash];
    }

    function accreditText(address registrar, uint256 nonce) public view returns (string memory) {
        string[] memory parts = _head("accredit", 6);
        parts[4] = PQText.hexAddress(registrar);
        parts[5] = PQText.decimal(nonce);
        return PQText.join(parts);
    }

    function issueText(bytes32 docHash, address recipient, bytes32 envelopeHash, uint256 nonce)
        public
        view
        returns (string memory)
    {
        string[] memory parts = _head("issue", 8);
        parts[4] = PQText.hex32(docHash);
        parts[5] = PQText.hexAddress(recipient);
        parts[6] = PQText.hex32(envelopeHash);
        parts[7] = PQText.decimal(nonce);
        return PQText.join(parts);
    }

    function revokeText(bytes32 docHash, uint256 nonce) public view returns (string memory) {
        string[] memory parts = _head("revoke", 6);
        parts[4] = PQText.hex32(docHash);
        parts[5] = PQText.decimal(nonce);
        return PQText.join(parts);
    }

    function _head(string memory action, uint256 length) private view returns (string[] memory parts) {
        parts = new string[](length);
        parts[0] = APP;
        parts[1] = action;
        parts[2] = EVM_CHAIN_ID;
        parts[3] = PQText.hexAddress(address(this));
    }

    function _useNonce(address signer, uint256 nonce) private {
        if (usedNonce[signer][nonce]) revert NonceUsed(nonce);
        usedNonce[signer][nonce] = true;
    }

    /// @dev Reads `account`'s key from `pqcKeyStatus`, failing closed like `PQApproval.verify`.
    function _provenKeyHash(address account) private view returns (bytes32) {
        (bool ok, bytes memory data) =
            PQApproval.PQC_KEY_STATUS.staticcall(abi.encodeCall(IQorePQC.pqcKeyStatus, (account)));
        if (!ok) revert PQApproval.PrecompileCallFailed(PQApproval.PQC_KEY_STATUS);
        if (data.length == 0) revert PQApproval.PrecompileInactive(PQApproval.PQC_KEY_STATUS);
        (bool registered, uint8 algorithmId, bytes memory pubkey, bool proven) =
            abi.decode(data, (bool, uint8, bytes, bool));
        if (!registered) revert PQApproval.KeyNotRegistered();
        if (algorithmId != PQApproval.ALGORITHM_ML_DSA_87) revert PQApproval.UnsupportedAlgorithm(algorithmId);
        if (!proven) revert PQApproval.PossessionNotProven();
        return keccak256(pubkey);
    }
}
