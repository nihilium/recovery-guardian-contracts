// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

/**
 * @title GuardianHashing
 * @notice Every hash a `RecoveryGuardian` depends on, in one place, so the factory (which answers
 *         for guardians that do not exist yet) and the guardian itself cannot disagree.
 *
 * @dev **The config hash is the whole commitment.** A guardian stores nothing about who may act on
 *      it: its address is CREATE2 over this hash, and its immutable args carry the hash again.
 * Every
 *      call that needs a role brings the full `GuardianConfig` and is refused unless it hashes to
 *      the committed value — so one 32-byte word stands for the account, the recovery owner, both
 *      veto authorities, the resume quorum, the timelock and the pause ceiling.
 *
 *      `hashConfig` is the EIP-712 `hashStruct` of `GuardianConfig` with **no domain**, so anyone
 * can
 *      reproduce it with a stock EIP-712 tool (viem's `hashStruct`, `cast`) from the values alone.
 *      A domain would add nothing: the recovery owner is derived per chain, so two chains never
 * share
 *      a config, and the guardian's own domain (below) carries the chain id for every signature.
 *
 *      Intents and resume endorsements are ordinary EIP-712 typed data under the guardian's domain,
 *      computed from an explicit guardian address rather than `address(this)`, which is what lets
 * the
 *      factory hand out the digest for a guardian that has not been deployed.
 */
library GuardianHashing {
    /// @notice Everything a guardian commits to. Field order is part of the hash; never reorder.
    struct GuardianConfig {
        /// @dev The account this guardian is for, so watchers can index it and a reader of the
        ///      config knows what it protects. **Zero means unbound**, for a wallet whose own
        /// address
        ///      commits to its guardian list (a counterfactual Safe naming this guardian as an
        ///      initial owner): binding would make each address depend on the other. Binding is not
        ///      what keeps a guardian safe — only an intent the recovery key signed can make it
        /// act.
        address account;
        /// @dev The EVM address of the recovery key. Opens attempts; holds no veto role.
        address recoveryOwner;
        address pauseAuthority;
        address abortAuthority;
        address[] resumeMembers;
        uint8 resumeThreshold;
        uint64 timelockSeconds;
        uint64 pauseCeilingSeconds;
        /// @dev Free choice. Zero unless one account wants two otherwise identical guardians.
        bytes32 salt;
    }

    /// @notice One call the guardian makes when a recovery executes. Carries no ETH: a guardian
    ///         holds none and cannot receive any.
    struct Call {
        address target;
        bytes data;
    }

    /// @notice What must hold once the calls have run, or the recovery reverts and the guardian is
    ///         not spent. A `staticcall` whose return data must hash to `resultHash` — for a Safe,
    ///         `isOwner(newOwner)` with `resultHash = keccak256(abi.encode(true))`.
    /// @dev Calls alone cannot say whether a recovery happened: a target may swallow a failure and
    ///      return normally (Safe's `execTransactionFromModule` returns `false` rather than
    ///      reverting), and since `execute` is permissionless, anyone can starve such an inner call
    ///      of gas on purpose (EIP-150's 63/64) and still let the outer call finish. A check on
    ///      the outcome closes both, for every wallet, and is what makes `eth_estimateGas` find a
    ///      limit at which the recovery actually happens.
    struct Check {
        address target;
        bytes data;
        bytes32 resultHash;
    }

    /// @notice What the recovery key signs at recovery time, once the new owner is known.
    struct Intent {
        /// @dev The guardian's `nonce()`. Consumed by `initiate`, so a signed intent opens at most
        ///      one attempt, ever.
        uint256 nonce;
        /// @dev Made in order by `execute`; any revert reverts the whole recovery.
        Call[] calls;
        /// @dev Run after the calls; any failure reverts the whole recovery. See `Check`.
        Check[] checks;
        /// @dev Hashes the guardian approves through ERC-1271 once the recovery executes.
        bytes32[] approvals;
        /// @dev Initiation deadline. A matured attempt does not expire.
        uint48 expiry;
    }

    string internal constant NAME = "NihiliumRecoveryGuardian";
    string internal constant VERSION = "2.0.0";

    bytes32 internal constant CONFIG_TYPEHASH = keccak256(
        "GuardianConfig(address account,address recoveryOwner,address pauseAuthority,address abortAuthority,address[] resumeMembers,uint8 resumeThreshold,uint64 timelockSeconds,uint64 pauseCeilingSeconds,bytes32 salt)"
    );
    bytes32 internal constant CALL_TYPEHASH = keccak256("Call(address target,bytes data)");
    bytes32 internal constant CHECK_TYPEHASH =
        keccak256("Check(address target,bytes data,bytes32 resultHash)");
    bytes32 internal constant INTENT_TYPEHASH = keccak256(
        "Intent(uint256 nonce,Call[] calls,Check[] checks,bytes32[] approvals,uint48 expiry)"
        "Call(address target,bytes data)" "Check(address target,bytes data,bytes32 resultHash)"
    );
    bytes32 internal constant RESUME_TYPEHASH =
        keccak256("Resume(bytes32 intentHash,uint256 attemptSeq)");
    bytes32 internal constant DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );

    /// @notice The commitment. See the library header.
    function hashConfig(GuardianConfig memory config) internal pure returns (bytes32) {
        uint256 n = config.resumeMembers.length;
        bytes32[] memory padded = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            padded[i] = bytes32(uint256(uint160(config.resumeMembers[i])));
        }
        // EIP-712 array rule: keccak256 of the concatenated 32-byte encodings, NOT
        // abi.encodePacked(address[]), which packs to 20 bytes and yields a non-standard hash.
        bytes32 membersHash = keccak256(abi.encodePacked(padded));
        return keccak256(
            abi.encode(
                CONFIG_TYPEHASH,
                config.account,
                config.recoveryOwner,
                config.pauseAuthority,
                config.abortAuthority,
                membersHash,
                config.resumeThreshold,
                config.timelockSeconds,
                config.pauseCeilingSeconds,
                config.salt
            )
        );
    }

    /// @notice The clone's immutable args: the commitment, plus the two numbers the veto clock
    ///         needs so views can project state without anyone supplying the config.
    function cloneArgs(bytes32 configHash, uint64 timelockSeconds, uint64 pauseCeilingSeconds)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encode(configHash, timelockSeconds, pauseCeilingSeconds);
    }

    function domainSeparator(address guardian) internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                keccak256(bytes(NAME)),
                keccak256(bytes(VERSION)),
                block.chainid,
                guardian
            )
        );
    }

    function intentStructHash(Intent memory intent) internal pure returns (bytes32) {
        uint256 n = intent.calls.length;
        bytes32[] memory callHashes = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) {
            callHashes[i] = keccak256(
                abi.encode(CALL_TYPEHASH, intent.calls[i].target, keccak256(intent.calls[i].data))
            );
        }
        uint256 m = intent.checks.length;
        bytes32[] memory checkHashes = new bytes32[](m);
        for (uint256 i = 0; i < m; i++) {
            checkHashes[i] = keccak256(
                abi.encode(
                    CHECK_TYPEHASH,
                    intent.checks[i].target,
                    keccak256(intent.checks[i].data),
                    intent.checks[i].resultHash
                )
            );
        }
        return keccak256(
            abi.encode(
                INTENT_TYPEHASH,
                intent.nonce,
                keccak256(abi.encodePacked(callHashes)),
                keccak256(abi.encodePacked(checkHashes)),
                keccak256(abi.encodePacked(intent.approvals)),
                intent.expiry
            )
        );
    }

    /// @notice The digest the recovery key signs, raw (no EIP-191 prefix).
    function hashIntent(address guardian, Intent memory intent) internal view returns (bytes32) {
        return _typed(guardian, intentStructHash(intent));
    }

    /// @notice What a resume-quorum member signs to lift exactly one pause.
    function resumeDigest(address guardian, bytes32 intentHash, uint256 attemptSeq)
        internal
        view
        returns (bytes32)
    {
        return _typed(guardian, keccak256(abi.encode(RESUME_TYPEHASH, intentHash, attemptSeq)));
    }

    function _typed(address guardian, bytes32 structHash) private view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(guardian), structHash));
    }
}
