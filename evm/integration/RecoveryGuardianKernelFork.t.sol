// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { Test } from "forge-std/Test.sol";
import { GuardianFactory } from "../src/GuardianFactory.sol";
import { GuardianHashing } from "../src/GuardianHashing.sol";
import { RecoveryGuardian } from "../src/RecoveryGuardian.sol";

interface IKernelFactory {
    function createAccount(bytes calldata data, bytes32 salt) external payable returns (address);
}

interface IKernel {
    function initialize(
        bytes21 rootValidator,
        address hook,
        bytes calldata validatorData,
        bytes calldata hookData,
        bytes[] calldata initConfig
    ) external;
    function execute(bytes32 mode, bytes calldata executionCalldata) external payable;
    function executeFromExecutor(bytes32 mode, bytes calldata executionCalldata)
        external
        payable
        returns (bytes[] memory);
    function installModule(uint256 moduleType, address module, bytes calldata initData) external payable;
    function isModuleInstalled(uint256 moduleType, address module, bytes calldata additionalContext)
        external
        view
        returns (bool);
    function changeRootValidator(bytes21 rootValidator, address hook, bytes calldata validatorData, bytes calldata hookData)
        external
        payable;
    function rootValidator() external view returns (bytes21);
}

interface IEcdsaValidator {
    function ecdsaValidatorStorage(address account) external view returns (address owner);
}

/**
 * @title RecoveryGuardianKernelForkTest
 * @notice The guardian recovering a real ZeroDev Kernel 3.1 account, on a fork of Sepolia.
 *
 * @dev The kit's Kernel profile does exactly this, so this is what it rests on:
 *      - setup: deploy the guardian, then `installModule(EXECUTOR, guardian, hook ‖ abi.encode(data, hookData))`
 *        (a 7579 install calls `onInstall`, so the guardian has to exist first);
 *      - recovery: `executeFromExecutor` in batch mode → the account calls its root validator's
 *        `onUninstall("")` then `onInstall(newOwner)`. The validator keys its storage by
 *        `msg.sender`, so this re-keys exactly this account. The deployed ECDSAValidator 3.1 has no
 *        `transferOwnership`;
 *      - check: `ecdsaValidatorStorage(account)` is the new owner.
 *
 *      **Not `changeRootValidator`.** Pointing the root at the validator it already is returns
 *      successfully and changes nothing: Kernel does not re-run an installed validator's
 *      `onInstall`. `test_changeRootValidatorToTheSameValidatorChangesNothing` pins that. Without the
 *      check, a guardian built on it would be spent with the lost owner still in charge.
 *
 *      Opt-in, since it needs an RPC:
 *        KERNEL_FORK_RPC_URL=<sepolia rpc> FOUNDRY_PROFILE=integration \
 *          forge test --match-contract RecoveryGuardianKernelFork
 */
contract RecoveryGuardianKernelForkTest is Test {
    address internal constant ENTRY_POINT_07 = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;
    address internal constant KERNEL_FACTORY_31 = 0xaac5D4240AF87249B3f71BC8E4A2cae074A3E419;
    address internal constant ECDSA_VALIDATOR_31 = 0x845ADb2C711129d4f3966735eD98a9F09fC4cE57;
    address internal constant KERNEL_NO_HOOK = address(1);
    uint256 internal constant TYPE_EXECUTOR = 2;
    uint64 internal constant TIMELOCK = 100;

    bool internal live;
    IKernel internal kernel;
    GuardianFactory internal factory;
    GuardianHashing.GuardianConfig internal config;
    RecoveryGuardian internal guardian;
    uint256 internal recoveryKey;
    address internal oldOwner = makeAddr("lostOwner");
    address internal newOwner = makeAddr("newOwner");

    function setUp() public {
        string memory rpc = vm.envOr("KERNEL_FORK_RPC_URL", string(""));
        if (bytes(rpc).length == 0) return;
        vm.createSelectFork(rpc);
        live = true;

        bytes21 root = bytes21(abi.encodePacked(bytes1(0x01), ECDSA_VALIDATOR_31));
        bytes memory init = abi.encodeCall(
            IKernel.initialize, (root, address(0), abi.encodePacked(oldOwner), bytes(""), new bytes[](0))
        );
        kernel = IKernel(IKernelFactory(KERNEL_FACTORY_31).createAccount(init, keccak256("guardian-fork")));
        assertEq(IEcdsaValidator(ECDSA_VALIDATOR_31).ecdsaValidatorStorage(address(kernel)), oldOwner);

        factory = new GuardianFactory();
        address recoveryOwner;
        (recoveryOwner, recoveryKey) = makeAddrAndKey("recoveryOwner");
        address[] memory members = new address[](2);
        members[0] = makeAddr("g1");
        members[1] = makeAddr("g2");
        config = GuardianHashing.GuardianConfig({
            account: address(kernel),
            recoveryOwner: recoveryOwner,
            pauseAuthority: makeAddr("pause"),
            abortAuthority: makeAddr("abort"),
            resumeMembers: members,
            resumeThreshold: 2,
            timelockSeconds: TIMELOCK,
            pauseCeilingSeconds: 50,
            salt: bytes32(0)
        });

        // Setup, as the kit's step does it in one batch: deploy, then install as an executor. The
        // EntryPoint stands in for the owner's UserOp.
        guardian = RecoveryGuardian(factory.deploy(config));
        bytes memory executorData =
            abi.encodePacked(KERNEL_NO_HOOK, abi.encode(bytes(""), bytes("")));
        vm.prank(ENTRY_POINT_07);
        kernel.execute(
            bytes32(0),
            abi.encodePacked(
                address(kernel),
                uint256(0),
                abi.encodeCall(IKernel.installModule, (TYPE_EXECUTOR, address(guardian), executorData))
            )
        );
    }

    struct Execution {
        address target;
        uint256 value;
        bytes callData;
    }

    /// @dev Batch mode: call type 0x01 in the first byte, everything else default.
    bytes32 internal constant MODE_BATCH = bytes32(uint256(0x01) << 248);

    function _intent() internal view returns (GuardianHashing.Intent memory intent) {
        // The account re-keys its own root validator: uninstall clears this account's owner, install
        // sets the new one. The validator keys storage by msg.sender, which is the account.
        Execution[] memory batch = new Execution[](2);
        batch[0] = Execution(ECDSA_VALIDATOR_31, 0, abi.encodeWithSignature("onUninstall(bytes)", bytes("")));
        batch[1] = Execution(ECDSA_VALIDATOR_31, 0, abi.encodeWithSignature("onInstall(bytes)", abi.encodePacked(newOwner)));
        GuardianHashing.Call[] memory calls = new GuardianHashing.Call[](1);
        calls[0] = GuardianHashing.Call({
            target: address(kernel),
            data: abi.encodeCall(IKernel.executeFromExecutor, (MODE_BATCH, abi.encode(batch)))
        });
        GuardianHashing.Check[] memory checks = new GuardianHashing.Check[](1);
        checks[0] = GuardianHashing.Check({
            target: ECDSA_VALIDATOR_31,
            data: abi.encodeCall(IEcdsaValidator.ecdsaValidatorStorage, (address(kernel))),
            resultHash: keccak256(abi.encode(newOwner))
        });
        intent = GuardianHashing.Intent({
            nonce: 0,
            calls: calls,
            checks: checks,
            approvals: new bytes32[](0),
            expiry: uint48(block.timestamp + 1 days)
        });
    }

    function test_kernelInstallsTheGuardianAsAnExecutor() public {
        if (!live) vm.skip(true);
        assertTrue(kernel.isModuleInstalled(TYPE_EXECUTOR, address(guardian), ""));
    }

    function test_recoveryHandsTheKernelRootValidatorToTheNewOwner() public {
        if (!live) vm.skip(true);
        GuardianHashing.Intent memory intent = _intent();
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(recoveryKey, factory.intentDigest(config, intent));
        guardian.initiate(config, intent, abi.encodePacked(r, s, v));

        vm.warp(block.timestamp + TIMELOCK);
        guardian.execute(config, intent);

        assertEq(IEcdsaValidator(ECDSA_VALIDATOR_31).ecdsaValidatorStorage(address(kernel)), newOwner);
        assertEq(kernel.rootValidator(), bytes21(abi.encodePacked(bytes1(0x01), ECDSA_VALIDATOR_31)));
        assertTrue(guardian.spent());
    }

    /// @dev The check is what stops a rotation that "succeeded" without changing the owner.
    function test_aRotationToTheWrongOwnerFailsTheCheckAndLeavesTheGuardianUnspent() public {
        if (!live) vm.skip(true);
        GuardianHashing.Intent memory intent = _intent();
        intent.checks[0].resultHash = keccak256(abi.encode(makeAddr("someoneElse")));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(recoveryKey, factory.intentDigest(config, intent));
        guardian.initiate(config, intent, abi.encodePacked(r, s, v));
        vm.warp(block.timestamp + TIMELOCK);
        vm.expectRevert();
        guardian.execute(config, intent);
        assertFalse(guardian.spent());
        assertEq(IEcdsaValidator(ECDSA_VALIDATOR_31).ecdsaValidatorStorage(address(kernel)), oldOwner);
    }

    function test_changeRootValidatorToTheSameValidatorChangesNothing() public {
        if (!live) vm.skip(true);
        bytes21 root = bytes21(abi.encodePacked(bytes1(0x01), ECDSA_VALIDATOR_31));
        vm.prank(ENTRY_POINT_07);
        kernel.execute(
            bytes32(0),
            abi.encodePacked(
                address(kernel),
                uint256(0),
                abi.encodeCall(IKernel.changeRootValidator, (root, address(0), abi.encodePacked(newOwner), bytes("")))
            )
        );
        assertEq(IEcdsaValidator(ECDSA_VALIDATOR_31).ecdsaValidatorStorage(address(kernel)), oldOwner);
    }
}
