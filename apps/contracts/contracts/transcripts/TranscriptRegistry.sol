// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IQorePQC} from "bowline/contracts/precompiles/IQorePQC.sol";
import {PQApproval} from "bowline/contracts/approval/PQApproval.sol";
import {PQText} from "bowline/contracts/approval/PQText.sol";

/// @title TranscriptRegistry
/// @notice Records sealed academic transcripts on QoreChain. An accrediting body, pinned by its
/// post-quantum key at deployment, accredits registrars; accredited registrars record the hash of each
/// transcript they seal to a receiving institution; anyone can read a transcript's status.
/// @dev Every accreditation, withdrawal, issue and revocation is an ML-DSA-87 approval checked with
/// QoreChain's PQC precompiles through Bowline's `PQApproval`. Each approval's text names the app, the
/// action, the chain, this contract, the signer, what is being approved, a single-use nonce and a deadline.
contract TranscriptRegistry {
    string public constant APP = "testamur-v1";
    string public constant EVM_CHAIN_ID = "9800";
    string public constant COSMOS_CHAIN_ID = "qorechain-diana";

    /// @notice The furthest into the future an approval's deadline may be, so approvals can't be made long-lived.
    uint256 public constant MAX_VALIDITY = 1 days;
    /// @notice The longest storage URI, in bytes.
    uint256 public constant MAX_URI_BYTES = 512;
    /// @notice The largest recipient card, in bytes (a card is about 6.8 KB).
    uint256 public constant MAX_CARD_BYTES = 16384;
    /// @notice The most transcripts `inboxPage` returns in one call.
    uint256 public constant MAX_INBOX_PAGE = 100;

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
    /// @notice When the body withdrew `registrar`'s accreditation; zero if it never did or was accredited again.
    mapping(address registrar => uint64) public withdrawnAt;
    mapping(address account => bytes32) public cardHash;
    /// @notice The block of `account`'s newest `CardPublished` event, so the card can be read without scanning.
    mapping(address account => uint64) public cardBlock;
    mapping(address signer => mapping(uint256 nonce => bool)) public usedNonce;
    mapping(bytes32 docHash => Record) private _records;
    mapping(address recipient => bytes32[]) private _inbox;

    event Accredited(address indexed registrar);
    event Withdrawn(address indexed registrar);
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
    error Expired(uint256 deadline);
    error DeadlineTooFar();
    error UriTooLong();
    error CardTooLarge();

    /// @param body_ The accrediting body. Its ML-DSA-87 key must be registered with proof of possession.
    constructor(address body_) {
        body = body_;
        bodyKeyHash = _provenKeyHash(body_);
    }

    /// @notice The body accredits `registrar` with its signature over `accreditText`.
    function accredit(address registrar, uint256 nonce, uint256 deadline, bytes calldata pqSignature) external {
        _approveAsBody(accreditText(msg.sender, registrar, nonce, deadline), nonce, deadline, pqSignature);
        accredited[registrar] = true;
        withdrawnAt[registrar] = 0;
        emit Accredited(registrar);
    }

    /// @notice The body ends `registrar`'s accreditation with its signature over `withdrawText`. Transcripts the
    /// registrar already issued stay on record, and the registrar can still revoke them.
    function withdraw(address registrar, uint256 nonce, uint256 deadline, bytes calldata pqSignature) external {
        if (!accredited[registrar]) revert NotAccredited();
        _approveAsBody(withdrawText(msg.sender, registrar, nonce, deadline), nonce, deadline, pqSignature);
        accredited[registrar] = false;
        withdrawnAt[registrar] = uint64(block.timestamp);
        emit Withdrawn(registrar);
    }

    /// @notice Publishes the caller's recipient card; senders check it against the caller's on-chain keys.
    function publishCard(bytes calldata card) external {
        if (card.length == 0) revert NoCard();
        if (card.length > MAX_CARD_BYTES) revert CardTooLarge();
        cardHash[msg.sender] = keccak256(card);
        cardBlock[msg.sender] = uint64(block.number);
        emit CardPublished(msg.sender, card);
    }

    /// @notice An accredited registrar records a transcript sealed to `recipient`.
    function issue(
        bytes32 docHash,
        address recipient,
        string calldata storageURI,
        bytes32 envelopeHash,
        uint256 nonce,
        uint256 deadline,
        bytes calldata pqSignature
    ) external {
        if (!accredited[msg.sender]) revert NotAccredited();
        if (_records[docHash].issuer != address(0)) revert DocExists();
        if (cardHash[recipient] == bytes32(0)) revert NoCard();
        if (bytes(storageURI).length > MAX_URI_BYTES) revert UriTooLong();
        _checkDeadline(deadline);
        _useNonce(msg.sender, nonce);
        PQApproval.verify(
            msg.sender,
            COSMOS_CHAIN_ID,
            bytes(issueText(msg.sender, docHash, recipient, envelopeHash, nonce, deadline)),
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
        _inbox[recipient].push(docHash);
        emit Issued(docHash, msg.sender, recipient, storageURI, envelopeHash);
    }

    /// @notice The original issuer revokes a transcript.
    function revoke(bytes32 docHash, uint256 nonce, uint256 deadline, bytes calldata pqSignature) external {
        Record storage record = _records[docHash];
        if (record.issuer == address(0)) revert UnknownDoc();
        if (record.issuer != msg.sender) revert NotIssuer();
        if (record.revoked) revert AlreadyRevoked();
        _checkDeadline(deadline);
        _useNonce(msg.sender, nonce);
        PQApproval.verify(msg.sender, COSMOS_CHAIN_ID, bytes(revokeText(msg.sender, docHash, nonce, deadline)), pqSignature);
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

    /// @notice How many transcripts have been issued to `recipient`.
    function inboxCount(address recipient) external view returns (uint256) {
        return _inbox[recipient].length;
    }

    /// @notice Up to `limit` (at most `MAX_INBOX_PAGE`) transcripts issued to `recipient`, newest first, starting
    /// `offset` entries from the newest. Reading the list needs no event scan, so no busy period can hide an entry.
    function inboxPage(address recipient, uint256 offset, uint256 limit) external view returns (bytes32[] memory page) {
        bytes32[] storage list = _inbox[recipient];
        uint256 total = list.length;
        if (limit > MAX_INBOX_PAGE) limit = MAX_INBOX_PAGE;
        if (offset >= total) return new bytes32[](0);
        uint256 count = total - offset < limit ? total - offset : limit;
        page = new bytes32[](count);
        for (uint256 i = 0; i < count; i++) {
            page[i] = list[total - 1 - offset - i];
        }
    }

    function accreditText(address signer, address registrar, uint256 nonce, uint256 deadline)
        public
        view
        returns (string memory)
    {
        return _subjectText("accredit", signer, PQText.hexAddress(registrar), nonce, deadline);
    }

    function withdrawText(address signer, address registrar, uint256 nonce, uint256 deadline)
        public
        view
        returns (string memory)
    {
        return _subjectText("withdraw", signer, PQText.hexAddress(registrar), nonce, deadline);
    }

    function issueText(
        address signer,
        bytes32 docHash,
        address recipient,
        bytes32 envelopeHash,
        uint256 nonce,
        uint256 deadline
    ) public view returns (string memory) {
        string[] memory parts = _head("issue", 10);
        parts[4] = PQText.hexAddress(signer);
        parts[5] = PQText.hex32(docHash);
        parts[6] = PQText.hexAddress(recipient);
        parts[7] = PQText.hex32(envelopeHash);
        parts[8] = PQText.decimal(nonce);
        parts[9] = PQText.decimal(deadline);
        return PQText.join(parts);
    }

    function revokeText(address signer, bytes32 docHash, uint256 nonce, uint256 deadline)
        public
        view
        returns (string memory)
    {
        return _subjectText("revoke", signer, PQText.hex32(docHash), nonce, deadline);
    }

    /// @dev `testamur-v1|<action>|<evm chain>|<this contract>|<signer>|<subject>|<nonce>|<deadline>`.
    function _subjectText(string memory action, address signer, string memory subject, uint256 nonce, uint256 deadline)
        private
        view
        returns (string memory)
    {
        string[] memory parts = _head(action, 8);
        parts[4] = PQText.hexAddress(signer);
        parts[5] = subject;
        parts[6] = PQText.decimal(nonce);
        parts[7] = PQText.decimal(deadline);
        return PQText.join(parts);
    }

    function _head(string memory action, uint256 length) private view returns (string[] memory parts) {
        parts = new string[](length);
        parts[0] = APP;
        parts[1] = action;
        parts[2] = EVM_CHAIN_ID;
        parts[3] = PQText.hexAddress(address(this));
    }

    /// @dev Checks the caller is the body, the deadline is live, the nonce is fresh and the signature is made by
    /// the key pinned at deployment. Reverts leave the nonce unused.
    function _approveAsBody(string memory text, uint256 nonce, uint256 deadline, bytes calldata pqSignature) private {
        if (msg.sender != body) revert NotBody();
        _checkDeadline(deadline);
        _useNonce(msg.sender, nonce);
        bytes32 keyHash = PQApproval.verify(msg.sender, COSMOS_CHAIN_ID, bytes(text), pqSignature);
        if (keyHash != bodyKeyHash) revert NotBody();
    }

    function _checkDeadline(uint256 deadline) private view {
        if (block.timestamp > deadline) revert Expired(deadline);
        if (deadline > block.timestamp + MAX_VALIDITY) revert DeadlineTooFar();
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
