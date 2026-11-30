// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { LibClone } from "solady/utils/LibClone.sol";
import { GradualVeto } from "./GradualVeto.sol";
import { GuardianHashing } from "./GuardianHashing.sol";
import { RecoveryGuardian } from "./RecoveryGuardian.sol";

/**
 * @title GuardianFactory
 * @notice Deploys `RecoveryGuardian` clones at the address their config commits to, and answers —
 *         for any config, deployed or not — what that address is and what its signatures cover.
 *
 * @dev **The derivation, end to end**, so it can be checked without trusting this contract:
 *
 *        configHash = GuardianHashing.hashConfig(config)                  // EIP-712 hashStruct
 *        args       = abi.encode(configHash, timelockSeconds, pauseCeilingSeconds)
 *        initCode   = LibClone.initCode(implementation, args)             // ERC-1167 + args
 *        guardian   = CREATE2(address(this), salt = configHash, keccak256(initCode))
 *
 *      `implementation` is created by this contract's constructor, so it is fixed by the factory's
 *      own address; the factory is deployed through the deterministic CREATE2 deployer, so both are
 *      the same on every chain the same build is deployed to.
 *
 *      **Validation happens here, and only here.** A guardian can only come into being through
 *      `deploy`, so a config that reaches a guardian has passed `_validate`. `predict` validates
 * too:
 *      an invalid config has no address worth handing to a wallet, and a setup that asks this
 *      contract for one learns so before any wallet records it.
 *
 *      **Deployment is permissionless and harmless.** Whoever deploys gets the identical contract
 *      — the address leaves no room for anything else — and the config is emitted in full,
 * which is
 *      how pause and abort holders who never saw the seal learn what to pass back in.
 */
contract GuardianFactory {
    RecoveryGuardian public immutable implementation;

    event GuardianDeployed(
        address indexed account,
        address indexed guardian,
        bytes32 indexed configHash,
        GuardianHashing.GuardianConfig config
    );

    error ZeroRecoveryOwner();
    error TooManyResumeMembers(uint256 max, uint256 supplied);

    constructor() {
        implementation = new RecoveryGuardian();
    }

    function name() external pure returns (string memory) {
        return "NihiliumRecoveryGuardianFactory";
    }

    function version() external pure returns (string memory) {
        return GuardianHashing.VERSION;
    }

    /// @notice Deploy the guardian for `config`, or return it if it already exists. Never reverts
    ///         for an existing guardian, so anyone may call it ahead of a recovery.
    function deploy(GuardianHashing.GuardianConfig calldata config)
        public
        returns (address guardian)
    {
        _validate(config);
        bytes32 hash = GuardianHashing.hashConfig(config);
        bool alreadyDeployed;
        (alreadyDeployed, guardian) =
            LibClone.createDeterministicClone(address(implementation), _args(hash, config), hash);
        if (!alreadyDeployed) emit GuardianDeployed(config.account, guardian, hash, config);
    }

    /// @notice Deploy (if needed) and open an attempt, in one transaction — the usual first
    /// touch.
    function deployAndInitiate(
        GuardianHashing.GuardianConfig calldata config,
        GuardianHashing.Intent calldata intent,
        bytes calldata signature
    ) external returns (address guardian) {
        guardian = deploy(config);
        RecoveryGuardian(guardian).initiate(config, intent, signature);
    }

    // ---------------------------------------------------------------------------------------
    // Views: the whole derivation, for configs whose guardian may not exist yet
    // ---------------------------------------------------------------------------------------

    function hashConfig(GuardianHashing.GuardianConfig calldata config)
        external
        pure
        returns (bytes32)
    {
        return GuardianHashing.hashConfig(config);
    }

    function cloneArgs(GuardianHashing.GuardianConfig calldata config)
        external
        pure
        returns (bytes memory)
    {
        return _args(GuardianHashing.hashConfig(config), config);
    }

    function initCodeHash(GuardianHashing.GuardianConfig calldata config)
        external
        view
        returns (bytes32)
    {
        return LibClone.initCodeHash(
            address(implementation), _args(GuardianHashing.hashConfig(config), config)
        );
    }

    /// @notice The guardian's address. Reverts for a config `deploy` would refuse.
    function predict(GuardianHashing.GuardianConfig calldata config) public view returns (address) {
        _validate(config);
        bytes32 hash = GuardianHashing.hashConfig(config);
        return LibClone.predictDeterministicAddress(
            address(implementation), _args(hash, config), hash, address(this)
        );
    }

    /// @notice The digest the recovery key signs for `intent` on `config`'s guardian, whether or
    ///         not that guardian has been deployed yet.
    function intentDigest(
        GuardianHashing.GuardianConfig calldata config,
        GuardianHashing.Intent calldata intent
    ) external view returns (bytes32) {
        return GuardianHashing.hashIntent(predict(config), intent);
    }

    // ---------------------------------------------------------------------------------------
    // Internals
    // ---------------------------------------------------------------------------------------

    function _args(bytes32 hash, GuardianHashing.GuardianConfig calldata config)
        internal
        pure
        returns (bytes memory)
    {
        return GuardianHashing.cloneArgs(hash, config.timelockSeconds, config.pauseCeilingSeconds);
    }

    function _validate(GuardianHashing.GuardianConfig calldata config) internal pure {
        if (config.recoveryOwner == address(0)) revert ZeroRecoveryOwner();
        uint256 max = 16;
        if (config.resumeMembers.length > max) {
            revert TooManyResumeMembers(max, config.resumeMembers.length);
        }
        GradualVeto.Config memory veto = GradualVeto.Config({
            pauseAuthority: config.pauseAuthority,
            abortAuthority: config.abortAuthority,
            resumeMembers: config.resumeMembers,
            resumeThreshold: config.resumeThreshold,
            timelockSeconds: config.timelockSeconds,
            pauseCeilingSeconds: config.pauseCeilingSeconds
        });
        GradualVeto.validate(veto);
        GradualVeto.validateRecoveryOwner(veto, config.recoveryOwner);
    }
}
