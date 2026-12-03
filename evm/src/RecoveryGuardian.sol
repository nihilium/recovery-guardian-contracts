// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { ECDSA } from "solady/utils/ECDSA.sol";
import { LibClone } from "solady/utils/LibClone.sol";
import { SignatureCheckerLib } from "solady/utils/SignatureCheckerLib.sol";
import { GradualVeto } from "./GradualVeto.sol";
import { GuardianHashing } from "./GuardianHashing.sol";

/**
 * @title RecoveryGuardian
 * @notice A counterfactual recovery guardian: an address a wallet can name as its guardian long
 *         before — and usually instead of — any contract existing there.
 *
 * @dev **What the address is.** `GuardianFactory` deploys this implementation behind
 *      non-upgradeable ERC-1167 clones at `CREATE2(factory, configHash, initCode(impl, args))`. The
 *      config hash (see `GuardianHashing`) covers the account, the recovery owner, both veto
 *      authorities, the resume quorum, the timelock and the pause ceiling, so the address *is* the
 *      commitment: nothing about the setup can change without the address changing, and nothing
 *      about it is on-chain until somebody needs it. Setting a wallet up costs whatever the wallet
 *      charges to record a guardian address, and the guardian itself costs nothing until a
 * recovery.
 *
 *      **Only the hash is stored, in code.** The clone's immutable args are
 *      `(configHash, timelockSeconds, pauseCeilingSeconds)`. Every entry point that needs a role
 * takes
 *      the full `GuardianConfig` in calldata and reverts `WrongConfig` unless it hashes to the
 *      committed value; the two clock numbers are in the args only so the views can project the
 *      attempt without a config in hand. Storage holds the attempt and nothing else.
 *
 *      **What a recovery can do.** The recovery key signs an `Intent` at recovery time — once the
 * new
 *      owner is known — listing calls to make and hashes to approve through ERC-1271. After the
 *      timelock and the veto, `execute` approves those hashes and makes those calls, and that is
 * all.
 *      Which of them the wallet honours is the wallet's business: confinement here is that the
 * action
 *      is fixed by a signed intent, public from the moment the attempt opens, and stoppable by the
 *      abort authority until it executes. A wallet that lets its guardian do anything has delegated
 *      everything to this veto; one that lets its guardian only rotate an owner has confined it
 *      further. That choice is made where the address is registered, not here.
 *
 *      **Single-use.** `EXECUTED` is final: `spent` is set and `initiate` refuses from then on. The
 *      approvals stay valid. Re-protecting an account produces a new config, so a new address,
 * which
 *      the wallet swaps in — and the old one must be removed there, because it stays a guardian
 * until
 *      it is.
 *
 *      **The nonce is consumed by `initiate`.** A signed intent can open at most one attempt, ever,
 *      so an aborted intent's public calldata cannot be resubmitted (the lesson of audit OCT-L-01,
 *      met without needing every kill path to remember it).
 *
 *      **A matured attempt can be superseded.** The calls are arbitrary, so no preflight at
 * initiate
 *      can prove they will succeed (audit OCT-L-03). An attempt whose action reverts would
 * otherwise
 *      sit `EXECUTABLE` forever, and if the abort authority is the owner who lost their key, nobody
 *      could clear it. So an `EXECUTABLE` attempt does not block a new `initiate`; a fresh intent,
 *      signed by the recovery key with the next nonce, replaces it and restarts the full timelock.
 *      That hands the recovery key no new power — it could already open an attempt whenever none
 *      was in flight — and the replacement is as public and as vetoable as the first.
 */
contract RecoveryGuardian {
    using GradualVeto for GradualVeto.Clock;

    /// @notice Membership bound. `GradualVeto.validate` is quadratic in it, as is the duplicate
    ///         check in `resume`, and the EVM contracts had no cap at all.
    uint256 public constant MAX_RESUME_MEMBERS = 16;

    bytes4 internal constant ERC1271_MAGIC = 0x1626ba7e;
    bytes4 internal constant ERC1271_FAIL = 0xffffffff;

    /// @dev The implementation's own address, baked into its code. Behind a clone `address(this)`
    ///      differs, and that difference is the only reliable way to tell the two apart: on the
    ///      implementation, `argsOnClone` would read whatever bytecode follows offset 0x2d rather
    /// than nothing.
    address private immutable _self;
    address public immutable factory;

    uint256 public nonce;
    /// @notice Bumped on every `initiate` and every `pause`, and folded into `resumeDigest`, so a
    ///         resume endorsement lifts exactly one pause.
    uint256 public attemptSeq;
    bytes32 internal _intentHash;
    GradualVeto.Attempt internal _attempt;
    bool public spent;
    mapping(bytes32 hash => bool) public isApproved;

    event RecoveryInitiated(
        bytes32 indexed intentHash, uint256 indexed nonce, GuardianHashing.Intent intent
    );
    event RecoveryPaused(bytes32 indexed intentHash);
    event RecoveryResumed(bytes32 indexed intentHash);
    event RecoveryAborted(bytes32 indexed intentHash);
    event RecoveryExecuted(bytes32 indexed intentHash);

    error NotAClone();
    error WrongConfig();
    error Spent();
    error IntentExpired();
    error WrongNonce(uint256 expected, uint256 supplied);
    error EmptyIntent();
    error AttemptInFlight();
    error NoAttempt();
    error UnknownIntent();
    error BadSignature();
    error NotPauseAuthority();
    error NotAbortAuthority();
    error NotResumeQuorum();
    error DuplicateResumeSigner(address signer);
    error CallReverted(uint256 index, bytes returnData);
    /// @notice A check on the outcome failed: the calls returned, but the recovery did not happen.
    error CheckFailed(uint256 index, bytes returnData);

    constructor() {
        _self = address(this);
        factory = msg.sender;
    }

    // ---------------------------------------------------------------------------------------
    // Recovery lifecycle
    // ---------------------------------------------------------------------------------------

    /**
     * @notice Open an attempt. Permissionless to submit: the authority is the recovery key's
     *         signature over `hashIntent(intent)`, raw, not the sender.
     */
    function initiate(
        GuardianHashing.GuardianConfig calldata config,
        GuardianHashing.Intent calldata intent,
        bytes calldata signature
    ) external {
        GradualVeto.Clock memory clock = _verify(config);
        if (spent) revert Spent();
        if (intent.expiry <= block.timestamp) revert IntentExpired();
        if (intent.nonce != nonce) revert WrongNonce(nonce, intent.nonce);
        if (intent.calls.length == 0 && intent.approvals.length == 0) revert EmptyIntent();

        GradualVeto.State state = clock.project(_attempt).state;
        if (
            state != GradualVeto.State.NONE && !GradualVeto.isTerminal(state)
                && state != GradualVeto.State.EXECUTABLE
        ) {
            revert AttemptInFlight();
        }

        bytes32 digest = GuardianHashing.hashIntent(address(this), intent);
        if (ECDSA.recoverCalldata(digest, signature) != config.recoveryOwner) {
            revert BadSignature();
        }

        nonce += 1;
        attemptSeq += 1;
        _intentHash = digest;
        GradualVeto.start(_attempt);
        emit RecoveryInitiated(digest, intent.nonce, intent);
    }

    /// @notice INITIATED -> PAUSED, by the pause authority only. Invalidates every resume
    ///         endorsement collected so far.
    function pause(GuardianHashing.GuardianConfig calldata config) external {
        GradualVeto.Clock memory clock = _verify(config);
        if (msg.sender != config.pauseAuthority) revert NotPauseAuthority();
        _requireAttempt();
        clock.pause(_attempt);
        attemptSeq += 1;
        emit RecoveryPaused(_intentHash);
    }

    /**
     * @notice PAUSED -> INITIATED, by a threshold of the resume quorum.
     * @dev Each member signs `resumeDigest()` as an EIP-191 personal message (the SDK's
     *      `QuorumSigner` contract, and what an ordinary wallet can produce), checked through
     *      `SignatureCheckerLib` so a member may also be a contract answering ERC-1271 for that
     *      hash (audit I-06).
     */
    function resume(
        GuardianHashing.GuardianConfig calldata config,
        address[] calldata signers,
        bytes[] calldata signatures
    ) external {
        GradualVeto.Clock memory clock = _verify(config);
        _requireAttempt();
        if (signers.length != signatures.length) revert NotResumeQuorum();
        if (signers.length < config.resumeThreshold) revert NotResumeQuorum();

        bytes32 hash = ECDSA.toEthSignedMessageHash(resumeDigest());
        for (uint256 i = 0; i < signers.length; i++) {
            address signer = signers[i];
            if (!_isMember(config.resumeMembers, signer)) revert NotResumeQuorum();
            for (uint256 j = 0; j < i; j++) {
                if (signers[j] == signer) revert DuplicateResumeSigner(signer);
            }
            if (!SignatureCheckerLib.isValidSignatureNowCalldata(signer, hash, signatures[i])) {
                revert BadSignature();
            }
        }

        clock.resume(_attempt);
        emit RecoveryResumed(_intentHash);
    }

    /// @notice Any non-terminal -> ABORTED, by the abort authority only. Irreversible for this
    ///         attempt; its nonce was already consumed when it opened.
    function abort(GuardianHashing.GuardianConfig calldata config) external {
        GradualVeto.Clock memory clock = _verify(config);
        if (msg.sender != config.abortAuthority) revert NotAbortAuthority();
        _requireAttempt();
        clock.abort(_attempt);
        emit RecoveryAborted(_intentHash);
    }

    /**
     * @notice EXECUTABLE -> EXECUTED. Permissionless: the timelock and the veto have governed
     *         everything since the signature was checked at `initiate`.
     * @dev State is final before any call is made, and the approvals are written before the calls
     *      too, so a wallet that checks this guardian's ERC-1271 *inside* one of those calls
     * already
     *      sees them. Any reverting call reverts the whole recovery, leaving the attempt EXECUTABLE
     * —
     *      and supersedable — rather than half-applied. So does any failed `check`: a call that
     *      returned normally proves nothing about a target that swallows failures, and a guardian
     *      that counted it would be spent by a recovery that never happened. Anyone can submit
     *      this, with any gas limit, so without checks that is an attack and not only an accident.
     */
    function execute(
        GuardianHashing.GuardianConfig calldata config,
        GuardianHashing.Intent calldata intent
    ) external {
        GradualVeto.Clock memory clock = _verify(config);
        _requireAttempt();
        bytes32 digest = GuardianHashing.hashIntent(address(this), intent);
        if (digest != _intentHash) revert UnknownIntent();

        clock.execute(_attempt);
        spent = true;
        for (uint256 i = 0; i < intent.approvals.length; i++) {
            isApproved[intent.approvals[i]] = true;
        }
        emit RecoveryExecuted(digest);

        for (uint256 i = 0; i < intent.calls.length; i++) {
            (bool ok, bytes memory ret) = intent.calls[i].target.call(intent.calls[i].data);
            if (!ok) revert CallReverted(i, ret);
        }
        // Spent only if the recovery verifiably happened: a call that returned normally may still
        // have failed inside its target, by design or because a submitter starved it of gas.
        for (uint256 i = 0; i < intent.checks.length; i++) {
            (bool ok, bytes memory ret) = intent.checks[i].target.staticcall(intent.checks[i].data);
            if (!ok || keccak256(ret) != intent.checks[i].resultHash) revert CheckFailed(i, ret);
        }
    }

    // ---------------------------------------------------------------------------------------
    // ERC-1271
    // ---------------------------------------------------------------------------------------

    /// @notice Valid exactly for the hashes an executed recovery approved. The signature bytes are
    ///         ignored: the approval is the guardian's on-chain state, not something a caller
    /// holds.
    function isValidSignature(bytes32 hash, bytes calldata) external view returns (bytes4) {
        return spent && isApproved[hash] ? ERC1271_MAGIC : ERC1271_FAIL;
    }

    // ---------------------------------------------------------------------------------------
    // ERC-7579 executor hooks
    // ---------------------------------------------------------------------------------------

    /// @notice ERC-7579 module type id of an executor.
    uint256 internal constant MODULE_TYPE_EXECUTOR = 2;

    /// @notice Lets an ERC-7579 account (Kernel, Nexus, Safe7579) install the guardian as an
    ///         executor, so its calls can use `executeFromExecutor`.
    /// @dev    A no-op, and open to anyone, on purpose. The guardian keeps nothing per account: its
    ///         authority is the config hash every entry point checks, and `config.account` is
    ///         already fixed in that hash. An install records nothing here, so calling it from
    ///         outside changes nothing either. The account calls this hook while installing, so the
    ///         guardian has to be deployed before it can be installed, unlike a plain Safe module.
    ///         The implementation refuses (`NotAClone`), so installing it by mistake fails loudly.
    function onInstall(bytes calldata) external view {
        _args();
    }

    /// @dev Removing the module through the account is the owner's off switch. Nothing to clear.
    function onUninstall(bytes calldata) external view {
        _args();
    }

    function isModuleType(uint256 moduleTypeId) external pure returns (bool) {
        return moduleTypeId == MODULE_TYPE_EXECUTOR;
    }

    /// @dev Some accounts ask before installing. Nothing needs initialising per account.
    function isInitialized(address) external view returns (bool) {
        _args();
        return true;
    }

    // ---------------------------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------------------------

    function name() external pure returns (string memory) {
        return GuardianHashing.NAME;
    }

    function version() external pure returns (string memory) {
        return GuardianHashing.VERSION;
    }

    /// @notice The commitment this guardian was deployed for.
    function configHash() public view returns (bytes32 hash) {
        (hash,,) = _args();
    }

    function clock() public view returns (uint64 timelockSeconds, uint64 pauseCeilingSeconds) {
        (, timelockSeconds, pauseCeilingSeconds) = _args();
    }

    /// @notice The effective state right now, with the clock projected (auto-resume included).
    function stateOf() external view returns (GradualVeto.State) {
        (, uint64 timelock, uint64 ceiling) = _args();
        return GradualVeto.Clock(timelock, ceiling).project(_attempt).state;
    }

    /// @notice The stored attempt, unprojected, beside the projected state.
    function attemptOf()
        external
        view
        returns (
            bytes32 intentHash,
            GradualVeto.State projected,
            GradualVeto.State stored,
            uint64 accruedSeconds,
            uint64 pausedSeconds,
            uint64 checkpointTime
        )
    {
        (, uint64 timelock, uint64 ceiling) = _args();
        GradualVeto.Attempt memory a = _attempt;
        return (
            _intentHash,
            GradualVeto.Clock(timelock, ceiling).project(a).state,
            a.state,
            a.accruedSeconds,
            a.pausedSeconds,
            a.checkpointTime
        );
    }

    function hashIntent(GuardianHashing.Intent calldata intent) external view returns (bytes32) {
        return GuardianHashing.hashIntent(address(this), intent);
    }

    /// @notice What a resume member signs (EIP-191) to lift the current pause. Moves on every
    ///         `initiate` and `pause`, so read it after the pause it is meant to lift.
    function resumeDigest() public view returns (bytes32) {
        return GuardianHashing.resumeDigest(address(this), _intentHash, attemptSeq);
    }

    // ---------------------------------------------------------------------------------------
    // Internals
    // ---------------------------------------------------------------------------------------

    function _args() internal view returns (bytes32, uint64, uint64) {
        if (address(this) == _self) revert NotAClone();
        return abi.decode(LibClone.argsOnClone(address(this)), (bytes32, uint64, uint64));
    }

    function _verify(GuardianHashing.GuardianConfig calldata config)
        internal
        view
        returns (GradualVeto.Clock memory)
    {
        (bytes32 committed, uint64 timelock, uint64 ceiling) = _args();
        if (GuardianHashing.hashConfig(config) != committed) revert WrongConfig();
        return GradualVeto.Clock(timelock, ceiling);
    }

    function _requireAttempt() internal view {
        if (_attempt.state == GradualVeto.State.NONE) revert NoAttempt();
    }

    function _isMember(address[] calldata members, address candidate) internal pure returns (bool) {
        for (uint256 i = 0; i < members.length; i++) {
            if (members[i] == candidate) return true;
        }
        return false;
    }
}
