// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { ECDSA } from "solady/utils/ECDSA.sol";
import { Test } from "forge-std/Test.sol";
import {
    RhinestoneModuleKit,
    ModuleKitHelpers,
    AccountInstance
} from "modulekit/ModuleKit.sol";
import { MockValidator } from "modulekit/Mocks.sol";
import { HelperBase } from "modulekit/test/helpers/HelperBase.sol";
import { IERC7579Account } from "modulekit/accounts/common/interfaces/IERC7579Account.sol";
import { ModeCode } from "modulekit/accounts/common/lib/ModeLib.sol";
import { GradualVeto } from "../src/GradualVeto.sol";
import { GuardianFactory } from "../src/GuardianFactory.sol";
import { GuardianHashing } from "../src/GuardianHashing.sol";
import { RecoveryGuardian } from "../src/RecoveryGuardian.sol";

/**
 * @title RecoveryGuardianIntegrationTest
 * @notice The counterfactual guardian installed as an ERC-7579 executor on real accounts.
 *
 * @dev Plain Safe enables a module by address and never calls it. A 7579 account (Kernel, Nexus,
 *      Safe7579) calls `onInstall` and checks `isModuleType` while installing. So the guardian
 *      must be deployed first, and its 3.0.0 hooks must satisfy every account type. Recovery
 *      then uses the same seam as `RecoveryModule`: `executeFromExecutor`, which becomes a
 *      self-call to `installModule(validator)`. A `Check` on `isModuleInstalled` proves the
 *      rotation happened, not just that the call returned.
 *
 *      ModuleKit picks the account from `ACCOUNT_TYPE` (DEFAULT, SAFE, KERNEL, NEXUS);
 *      `npm run test:accounts` runs this suite once per type, under the `integration` profile.
 */
contract RecoveryGuardianIntegrationTest is RhinestoneModuleKit, Test {
    using ModuleKitHelpers for *;

    uint256 internal constant TYPE_VALIDATOR = 1;
    uint256 internal constant TYPE_EXECUTOR = 2;
    uint64 internal constant TIMELOCK = 100;
    uint64 internal constant CEILING = 50;

    AccountInstance internal instance;
    GuardianFactory internal factory;
    MockValidator internal newValidator;
    GuardianHashing.GuardianConfig internal config;
    RecoveryGuardian internal guardian;

    uint256 internal recoveryKey;
    address internal recoveryOwner;
    address internal pauser;
    address internal aborter;
    uint256 internal g1Key;
    address internal g1;
    uint256 internal g2Key;
    address internal g2;

    function setUp() public {
        instance = makeAccountInstance("guardian-integration");
        factory = new GuardianFactory();
        newValidator = new MockValidator();

        (recoveryOwner, recoveryKey) = makeAddrAndKey("recoveryOwner");
        pauser = makeAddr("pauseAuthority");
        aborter = makeAddr("abortAuthority");
        (g1, g1Key) = makeAddrAndKey("guardian1");
        (g2, g2Key) = makeAddrAndKey("guardian2");
        vm.warp(1_700_000_000);

        address[] memory members = new address[](2);
        members[0] = g1;
        members[1] = g2;
        config = GuardianHashing.GuardianConfig({
            account: instance.account,
            recoveryOwner: recoveryOwner,
            pauseAuthority: pauser,
            abortAuthority: aborter,
            resumeMembers: members,
            resumeThreshold: 2,
            timelockSeconds: TIMELOCK,
            pauseCeilingSeconds: CEILING,
            salt: bytes32(0)
        });

        // Setup as the wallet does it: deploy the predicted guardian, then install it.
        address predicted = factory.predict(config);
        guardian = RecoveryGuardian(factory.deploy(config));
        assertEq(address(guardian), predicted, "deployed where predicted");
        instance.installModule(TYPE_EXECUTOR, address(guardian), "");
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    /// @dev The recovery action a wallet integration supplies: install the new owner's validator
    ///      through `executeFromExecutor`, and prove it with `isModuleInstalled`.
    function _intent(uint256 nonce) internal returns (GuardianHashing.Intent memory intent) {
        bytes memory initData = HelperBase(instance.accountHelper).getInstallModuleData(
            instance, TYPE_VALIDATOR, address(newValidator), ""
        );
        bytes memory install =
            abi.encodeCall(IERC7579Account.installModule, (TYPE_VALIDATOR, address(newValidator), initData));

        GuardianHashing.Call[] memory calls = new GuardianHashing.Call[](1);
        calls[0] = GuardianHashing.Call({
            target: instance.account,
            data: abi.encodeCall(
                IERC7579Account.executeFromExecutor,
                // Mode 0: single call, default exec type (revert on failure).
                (ModeCode.wrap(bytes32(0)), abi.encodePacked(instance.account, uint256(0), install))
            )
        });
        GuardianHashing.Check[] memory checks = new GuardianHashing.Check[](1);
        checks[0] = GuardianHashing.Check({
            target: instance.account,
            data: abi.encodeCall(
                IERC7579Account.isModuleInstalled, (TYPE_VALIDATOR, address(newValidator), "")
            ),
            resultHash: keccak256(abi.encode(true))
        });
        intent = GuardianHashing.Intent({
            nonce: nonce,
            calls: calls,
            checks: checks,
            approvals: new bytes32[](0),
            expiry: uint48(block.timestamp + 1 days)
        });
    }

    function _initiate(GuardianHashing.Intent memory intent) internal {
        guardian.initiate(config, intent, _sign(recoveryKey, factory.intentDigest(config, intent)));
    }

    function test_theAccountInstallsTheGuardianAsAnExecutor() public {
        assertTrue(instance.isModuleInstalled(TYPE_EXECUTOR, address(guardian)));
    }

    function test_recoveryInstallsTheNewValidatorOnARealAccount() public {
        GuardianHashing.Intent memory intent = _intent(0);
        _initiate(intent);
        assertFalse(instance.isModuleInstalled(TYPE_VALIDATOR, address(newValidator)));

        vm.warp(block.timestamp + TIMELOCK);
        guardian.execute(config, intent);

        assertTrue(instance.isModuleInstalled(TYPE_VALIDATOR, address(newValidator)));
        assertTrue(guardian.spent());
    }

    function test_pauseAndQuorumResumeThenRecoveryCompletes() public {
        GuardianHashing.Intent memory intent = _intent(0);
        _initiate(intent);
        vm.prank(pauser);
        guardian.pause(config);

        bytes32 digest = ECDSA.toEthSignedMessageHash(guardian.resumeDigest());
        address[] memory signers = new address[](2);
        signers[0] = g1;
        signers[1] = g2;
        bytes[] memory signatures = new bytes[](2);
        signatures[0] = _sign(g1Key, digest);
        signatures[1] = _sign(g2Key, digest);
        guardian.resume(config, signers, signatures);

        vm.warp(block.timestamp + TIMELOCK);
        guardian.execute(config, intent);
        assertTrue(instance.isModuleInstalled(TYPE_VALIDATOR, address(newValidator)));
    }

    function test_anAbortedRecoveryNeverTouchesTheAccount() public {
        GuardianHashing.Intent memory intent = _intent(0);
        _initiate(intent);
        vm.prank(aborter);
        guardian.abort(config);

        vm.warp(block.timestamp + 10 * TIMELOCK);
        vm.expectRevert(GradualVeto.NotExecutable.selector);
        guardian.execute(config, intent);
        assertFalse(instance.isModuleInstalled(TYPE_VALIDATOR, address(newValidator)));
    }

    /// @dev The owner's off switch: once uninstalled, the account refuses the guardian's call,
    ///      the whole execute reverts, and the guardian is not spent.
    function test_anUninstalledGuardianCannotActAndIsNotSpent() public {
        GuardianHashing.Intent memory intent = _intent(0);
        _initiate(intent);
        instance.uninstallModule(TYPE_EXECUTOR, address(guardian), "");
        assertFalse(instance.isModuleInstalled(TYPE_EXECUTOR, address(guardian)));

        vm.warp(block.timestamp + TIMELOCK);
        vm.expectRevert();
        guardian.execute(config, intent);
        assertFalse(guardian.spent());
        assertFalse(instance.isModuleInstalled(TYPE_VALIDATOR, address(newValidator)));
    }
}
