// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { Test, Vm } from "forge-std/Test.sol";
import { ECDSA } from "solady/utils/ECDSA.sol";
import { LibClone } from "solady/utils/LibClone.sol";
import { GradualVeto } from "../src/GradualVeto.sol";
import { GuardianFactory } from "../src/GuardianFactory.sol";
import { GuardianHashing } from "../src/GuardianHashing.sol";
import { RecoveryGuardian } from "../src/RecoveryGuardian.sol";
import {
    CallGuardedWallet,
    Erc1271Member,
    ModuleStyleWallet,
    RevertingTarget,
    SignatureGuardedWallet
} from "./GuardianMocks.sol";

contract RecoveryGuardianTest is Test {
    GuardianFactory internal factory;

    uint256 internal recoveryKey;
    address internal recoveryOwner;
    address internal pauser;
    address internal aborter;
    uint256 internal g1Key;
    address internal g1;
    uint256 internal g2Key;
    address internal g2;
    uint256 internal g3Key;
    address internal g3;

    address internal oldOwner = address(0xA11CE);
    address internal newOwner = address(0xB0B);

    uint64 internal constant TIMELOCK = 100;
    uint64 internal constant CEILING = 50;

    function setUp() public {
        factory = new GuardianFactory();
        (recoveryOwner, recoveryKey) = makeAddrAndKey("recoveryOwner");
        pauser = makeAddr("pauseAuthority");
        aborter = makeAddr("abortAuthority");
        (g1, g1Key) = makeAddrAndKey("guardian1");
        (g2, g2Key) = makeAddrAndKey("guardian2");
        (g3, g3Key) = makeAddrAndKey("guardian3");
        vm.warp(1_700_000_000);
    }

    // ---------------------------------------------------------------------------------------
    // Fixtures
    // ---------------------------------------------------------------------------------------

    function _config(address account)
        internal
        view
        returns (GuardianHashing.GuardianConfig memory config)
    {
        address[] memory members = new address[](3);
        members[0] = g1;
        members[1] = g2;
        members[2] = g3;
        config = GuardianHashing.GuardianConfig({
            account: account,
            recoveryOwner: recoveryOwner,
            pauseAuthority: pauser,
            abortAuthority: aborter,
            resumeMembers: members,
            resumeThreshold: 2,
            timelockSeconds: TIMELOCK,
            pauseCeilingSeconds: CEILING,
            salt: bytes32(0)
        });
    }

    /// @dev An existing wallet: its address is known first, then the guardian committed to it,
    ///      then the wallet records the guardian. The wallet's constructor stands in for that
    ///      later "add guardian" transaction.
    function _callWallet()
        internal
        returns (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config, address g)
    {
        address predictedWallet = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
        config = _config(predictedWallet);
        g = factory.predict(config);
        wallet = new CallGuardedWallet(oldOwner, g);
        assertEq(address(wallet), predictedWallet, "wallet prediction");
    }

    function _signatureWallet()
        internal
        returns (
            SignatureGuardedWallet wallet,
            GuardianHashing.GuardianConfig memory config,
            address g
        )
    {
        address predictedWallet = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
        config = _config(predictedWallet);
        g = factory.predict(config);
        wallet = new SignatureGuardedWallet(oldOwner, g);
        assertEq(address(wallet), predictedWallet, "wallet prediction");
    }

    function _rotateIntent(address wallet, uint256 nonce)
        internal
        view
        returns (GuardianHashing.Intent memory intent)
    {
        GuardianHashing.Call[] memory calls = new GuardianHashing.Call[](1);
        calls[0] = GuardianHashing.Call({
            target: wallet, data: abi.encodeCall(CallGuardedWallet.rotateOwner, (newOwner))
        });
        GuardianHashing.Check[] memory checks = new GuardianHashing.Check[](1);
        checks[0] = GuardianHashing.Check({
            target: wallet,
            data: abi.encodeWithSignature("owner()"),
            resultHash: keccak256(abi.encode(newOwner))
        });
        intent = GuardianHashing.Intent({
            nonce: nonce,
            calls: calls,
            checks: checks,
            approvals: new bytes32[](0),
            expiry: uint48(block.timestamp + 1 days)
        });
    }

    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signIntent(
        GuardianHashing.GuardianConfig memory config,
        GuardianHashing.Intent memory intent
    ) internal view returns (bytes memory) {
        return _sign(recoveryKey, factory.intentDigest(config, intent));
    }

    function _resumeSigs(RecoveryGuardian g, uint256 keyA, uint256 keyB)
        internal
        view
        returns (bytes[] memory sigs)
    {
        bytes32 hash = ECDSA.toEthSignedMessageHash(g.resumeDigest());
        sigs = new bytes[](2);
        sigs[0] = _sign(keyA, hash);
        sigs[1] = _sign(keyB, hash);
    }

    function _pair(address a, address b) internal pure returns (address[] memory out) {
        out = new address[](2);
        out[0] = a;
        out[1] = b;
    }

    function _open(
        GuardianHashing.GuardianConfig memory config,
        GuardianHashing.Intent memory intent
    ) internal returns (RecoveryGuardian g) {
        g = RecoveryGuardian(factory.deployAndInitiate(config, intent, _signIntent(config, intent)));
    }

    // ---------------------------------------------------------------------------------------
    // The address is the commitment
    // ---------------------------------------------------------------------------------------

    function test_counterfactual_noCodeUntilARecoveryStarts() public {
        (CallGuardedWallet wallet,, address g) = _callWallet();
        assertEq(g.code.length, 0, "a protected wallet's guardian does not exist yet");
        assertEq(wallet.guardian(), g);
    }

    function test_predict_equalsDeploy_andDerivationIsReproducible() public {
        GuardianHashing.GuardianConfig memory config = _config(address(0xCAFE));
        address predicted = factory.predict(config);

        // The derivation from the factory header, reproduced with no factory view involved.
        bytes32 configHash = _independentConfigHash(config);
        bytes memory args = abi.encode(configHash, TIMELOCK, CEILING);
        bytes32 initHash = keccak256(LibClone.initCode(address(factory.implementation()), args));
        address manual = vm.computeCreate2Address(configHash, initHash, address(factory));
        assertEq(manual, predicted, "independent derivation");
        assertEq(factory.hashConfig(config), configHash);
        assertEq(factory.initCodeHash(config), initHash);
        assertEq(factory.cloneArgs(config), args);

        address deployed = factory.deploy(config);
        assertEq(deployed, predicted);
        assertEq(RecoveryGuardian(deployed).configHash(), configHash);
        (uint64 t, uint64 c) = RecoveryGuardian(deployed).clock();
        assertEq(t, TIMELOCK);
        assertEq(c, CEILING);
        assertEq(RecoveryGuardian(deployed).factory(), address(factory));
    }

    function test_deploy_isIdempotent_andEmitsOnce() public {
        GuardianHashing.GuardianConfig memory config = _config(address(0xCAFE));
        vm.recordLogs();
        address first = factory.deploy(config);
        address second = factory.deploy(config);
        assertEq(first, second);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 1, "GuardianDeployed is emitted by the first deploy only");
        assertEq(logs[0].topics[0], GuardianFactory.GuardianDeployed.selector);
        assertEq(address(uint160(uint256(logs[0].topics[2]))), first);
        assertEq(logs[0].topics[3], factory.hashConfig(config));
    }

    function test_frontRunDeploy_isHarmless() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config, address g) =
            _callWallet();
        vm.prank(makeAddr("stranger"));
        factory.deploy(config);
        // The recovery still opens, through the same address, with no special handling.
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        assertEq(address(_open(config, intent)), g);
    }

    function test_everyFieldMovesTheAddress() public view {
        GuardianHashing.GuardianConfig memory base = _config(address(0xCAFE));
        address a = factory.predict(base);
        for (uint256 field = 0; field < 9; field++) {
            GuardianHashing.GuardianConfig memory c = _config(address(0xCAFE));
            if (field == 0) c.account = address(0xCAFF);
            if (field == 1) c.recoveryOwner = address(0xD00D);
            if (field == 2) c.pauseAuthority = address(0xD00E);
            if (field == 3) c.abortAuthority = address(0xD00F);
            if (field == 4) c.resumeMembers[2] = address(0xD010);
            if (field == 5) c.resumeThreshold = 3;
            if (field == 6) c.timelockSeconds = TIMELOCK + 1;
            if (field == 7) c.pauseCeilingSeconds = CEILING + 1;
            if (field == 8) c.salt = bytes32(uint256(1));
            assertTrue(factory.predict(c) != a, "a config field the address ignores");
        }
    }

    function test_predict_refusesAnInvalidConfig() public {
        GuardianHashing.GuardianConfig memory c = _config(address(0xCAFE));
        c.recoveryOwner = pauser;
        vm.expectRevert(
            abi.encodeWithSelector(
                GradualVeto.InvalidConfig.selector, "recoveryOwner holds a veto role"
            )
        );
        factory.predict(c);

        c = _config(address(0xCAFE));
        c.recoveryOwner = address(0);
        vm.expectRevert(GuardianFactory.ZeroRecoveryOwner.selector);
        factory.predict(c);

        c = _config(address(0xCAFE));
        c.resumeMembers = new address[](17);
        for (uint256 i = 0; i < 17; i++) {
            c.resumeMembers[i] = address(uint160(0x1000 + i));
        }
        vm.expectRevert(
            abi.encodeWithSelector(GuardianFactory.TooManyResumeMembers.selector, 16, 17)
        );
        factory.predict(c);
    }

    function test_unboundGuardian_isAllowed() public {
        GuardianHashing.GuardianConfig memory c = _config(address(0));
        address g = factory.deploy(c);
        assertEq(g, factory.predict(c));
    }

    function test_implementation_refusesToActAsAGuardian() public {
        RecoveryGuardian impl = factory.implementation();
        GuardianHashing.GuardianConfig memory c = _config(address(0xCAFE));
        vm.expectRevert(RecoveryGuardian.NotAClone.selector);
        impl.configHash();
        vm.prank(pauser);
        vm.expectRevert(RecoveryGuardian.NotAClone.selector);
        impl.pause(c);
    }

    function test_intentDigest_beforeAndAfterDeploy_agree() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        bytes32 before = factory.intentDigest(config, intent);
        RecoveryGuardian g = RecoveryGuardian(factory.deploy(config));
        assertEq(g.hashIntent(intent), before);
        assertEq(factory.intentDigest(config, intent), before);
    }

    // ---------------------------------------------------------------------------------------
    // Config tamper
    // ---------------------------------------------------------------------------------------

    function test_tamperedConfig_isRefusedEverywhere() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);

        address attacker = makeAddr("attacker");
        GuardianHashing.GuardianConfig memory forged = _config(address(wallet));
        forged.pauseAuthority = attacker;
        forged.abortAuthority = attacker;

        vm.startPrank(attacker);
        vm.expectRevert(RecoveryGuardian.WrongConfig.selector);
        g.pause(forged);
        vm.expectRevert(RecoveryGuardian.WrongConfig.selector);
        g.abort(forged);
        vm.stopPrank();

        vm.expectRevert(RecoveryGuardian.WrongConfig.selector);
        g.resume(forged, new address[](0), new bytes[](0));
        vm.expectRevert(RecoveryGuardian.WrongConfig.selector);
        g.execute(forged, intent);

        // A forged recovery owner cannot open an attempt either.
        (address fakeOwner, uint256 fakeKey) = makeAddrAndKey("fakeOwner");
        GuardianHashing.GuardianConfig memory stolen = _config(address(wallet));
        stolen.recoveryOwner = fakeOwner;
        bytes memory sig = _sign(fakeKey, g.hashIntent(_rotateIntent(address(wallet), 1)));
        vm.expectRevert(RecoveryGuardian.WrongConfig.selector);
        g.initiate(stolen, _rotateIntent(address(wallet), 1), sig);
    }

    // ---------------------------------------------------------------------------------------
    // Lifecycle: the call path
    // ---------------------------------------------------------------------------------------

    function test_lifecycle_callPath() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config, address gAddr) =
            _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);
        assertEq(address(g), gAddr);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.INITIATED));
        assertEq(g.nonce(), 1, "initiate consumes the nonce");

        vm.expectRevert(GradualVeto.NotExecutable.selector);
        g.execute(config, intent);

        vm.warp(block.timestamp + TIMELOCK);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.EXECUTABLE));

        vm.prank(makeAddr("anyone"));
        g.execute(config, intent);
        assertEq(wallet.owner(), newOwner);
        assertTrue(g.spent());
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.EXECUTED));
    }

    function test_execute_refusesADifferentIntent() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);
        GuardianHashing.Intent memory other = _rotateIntent(address(wallet), 0);
        other.calls[0].data = abi.encodeCall(CallGuardedWallet.rotateOwner, (makeAddr("thief")));
        vm.expectRevert(RecoveryGuardian.UnknownIntent.selector);
        g.execute(config, other);
    }

    // ---------------------------------------------------------------------------------------
    // Lifecycle: the ERC-1271 path
    // ---------------------------------------------------------------------------------------

    function test_lifecycle_erc1271Path_thirdPartySubmits() public {
        (SignatureGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) =
            _signatureWallet();
        bytes32 rotation = wallet.rotationHash(newOwner);
        bytes32[] memory approvals = new bytes32[](1);
        approvals[0] = rotation;
        GuardianHashing.Intent memory intent = GuardianHashing.Intent({
            nonce: 0,
            calls: new GuardianHashing.Call[](0),
            checks: new GuardianHashing.Check[](0),
            approvals: approvals,
            expiry: uint48(block.timestamp + 1 days)
        });
        RecoveryGuardian g = _open(config, intent);

        assertEq(g.isValidSignature(rotation, ""), bytes4(0xffffffff), "not before execution");
        vm.expectRevert(SignatureGuardedWallet.GuardianDidNotApprove.selector);
        wallet.rotateOwner(newOwner);

        vm.warp(block.timestamp + TIMELOCK);
        g.execute(config, intent);
        assertEq(g.isValidSignature(rotation, ""), bytes4(0x1626ba7e));
        assertEq(g.isValidSignature(keccak256("other"), ""), bytes4(0xffffffff));

        wallet.rotateOwner(newOwner);
        assertEq(wallet.owner(), newOwner);
    }

    function test_erc1271_approvalsAreVisibleInsideTheRecoveryCall() public {
        (SignatureGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) =
            _signatureWallet();
        bytes32[] memory approvals = new bytes32[](1);
        approvals[0] = wallet.rotationHash(newOwner);
        GuardianHashing.Call[] memory calls = new GuardianHashing.Call[](1);
        calls[0] = GuardianHashing.Call({
            target: address(wallet),
            data: abi.encodeCall(SignatureGuardedWallet.rotateOwner, (newOwner))
        });
        GuardianHashing.Intent memory intent = GuardianHashing.Intent({
            nonce: 0, calls: calls, checks: new GuardianHashing.Check[](0), approvals: approvals, expiry: uint48(block.timestamp + 1 days)
        });
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);
        g.execute(config, intent);
        assertEq(wallet.owner(), newOwner);
    }

    // ---------------------------------------------------------------------------------------
    // Spent only if the recovery happened
    // ---------------------------------------------------------------------------------------

    /// @dev A Safe-style wallet: its guardian is a module, and the rotation goes through
    ///      `execTransactionFromModule`, which swallows a failed inner call.
    function _moduleWallet()
        internal
        returns (ModuleStyleWallet wallet, GuardianHashing.GuardianConfig memory config, address g)
    {
        address predictedWallet = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
        config = _config(predictedWallet);
        g = factory.predict(config);
        wallet = new ModuleStyleWallet(oldOwner, g);
        assertEq(address(wallet), predictedWallet, "wallet prediction");
    }

    function _moduleIntent(address wallet, bool withCheck)
        internal
        view
        returns (GuardianHashing.Intent memory)
    {
        GuardianHashing.Call[] memory calls = new GuardianHashing.Call[](1);
        calls[0] = GuardianHashing.Call({
            target: wallet,
            data: abi.encodeCall(
                ModuleStyleWallet.execTransactionFromModule,
                (wallet, 0, abi.encodeCall(ModuleStyleWallet.swapOwner, (newOwner)), 0)
            )
        });
        GuardianHashing.Check[] memory checks = new GuardianHashing.Check[](withCheck ? 1 : 0);
        if (withCheck) {
            checks[0] = GuardianHashing.Check({
                target: wallet,
                data: abi.encodeCall(ModuleStyleWallet.isOwner, (newOwner)),
                resultHash: keccak256(abi.encode(true))
            });
        }
        return GuardianHashing.Intent({
            nonce: 0,
            calls: calls,
            checks: checks,
            approvals: new bytes32[](0),
            expiry: uint48(block.timestamp + 1 days)
        });
    }

    /// @dev Every gas limit from too little to plenty, each from the same matured state. Returns
    ///      how many limits left the guardian spent with the old owner still in place.
    function _burnsAcrossGasLimits(
        ModuleStyleWallet wallet,
        GuardianHashing.GuardianConfig memory config,
        RecoveryGuardian g,
        GuardianHashing.Intent memory intent
    ) internal returns (uint256 burned, uint256 executed) {
        bytes memory payload = abi.encodeCall(RecoveryGuardian.execute, (config, intent));
        for (uint256 gasLimit = 40_000; gasLimit <= 400_000; gasLimit += 1_000) {
            uint256 snapshot = vm.snapshotState();
            // A hostile submitter's choice of gas, as a top-level call would have it.
            (bool ok,) = address(g).call{ gas: gasLimit }(payload);
            if (ok && g.spent() && wallet.owner() == oldOwner) burned++;
            if (ok && wallet.owner() == newOwner) executed++;
            if (!ok) assertFalse(g.spent(), "a reverted execute spends nothing");
            vm.revertToState(snapshot);
        }
    }

    function test_checks_aSwallowedFailureCannotSpendTheGuardian_atAnyGasLimit() public {
        (ModuleStyleWallet wallet, GuardianHashing.GuardianConfig memory config,) = _moduleWallet();
        GuardianHashing.Intent memory intent = _moduleIntent(address(wallet), true);
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);

        (uint256 burned, uint256 executed) = _burnsAcrossGasLimits(wallet, config, g, intent);
        assertEq(burned, 0, "no gas limit spends the guardian without rotating the owner");
        assertGt(executed, 0, "and enough gas does rotate it");
    }

    /// @dev The control: the same wallet and the same sweep, with no check. This is the attack the
    ///      checks exist for, so the test proves it is real rather than assuming it.
    function test_checks_withoutThem_aStarvedSubmitBurnsTheGuardian() public {
        (ModuleStyleWallet wallet, GuardianHashing.GuardianConfig memory config,) = _moduleWallet();
        GuardianHashing.Intent memory intent = _moduleIntent(address(wallet), false);
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);

        (uint256 burned,) = _burnsAcrossGasLimits(wallet, config, g, intent);
        assertGt(burned, 0, "some gas limit leaves the guardian spent and the owner unchanged");
    }

    function test_checks_aFailedCheckRevertsAndTheSameIntentStillExecutesLater() public {
        (ModuleStyleWallet wallet, GuardianHashing.GuardianConfig memory config,) = _moduleWallet();
        GuardianHashing.Intent memory intent = _moduleIntent(address(wallet), true);
        // The intent rotates to `newOwner`; make the inner swap fail by pre-empting the module.
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);

        // Starved: the module call returns false, the check sees the old owner.
        bytes memory payload = abi.encodeCall(RecoveryGuardian.execute, (config, intent));
        bool sawCheckFailure;
        for (uint256 gasLimit = 40_000; gasLimit <= 400_000 && !sawCheckFailure; gasLimit += 1_000) {
            (bool ok, bytes memory ret) = address(g).call{ gas: gasLimit }(payload);
            if (!ok && ret.length >= 4 && bytes4(ret) == RecoveryGuardian.CheckFailed.selector) {
                sawCheckFailure = true;
            }
        }
        assertTrue(sawCheckFailure, "a starved submit fails on the check");
        assertFalse(g.spent());
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.EXECUTABLE));

        g.execute(config, intent);
        assertTrue(g.spent());
        assertEq(wallet.owner(), newOwner);
    }

    function test_checks_aWrongResultReverts() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        intent.checks[0].resultHash = keccak256(abi.encode(oldOwner));
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);
        vm.expectRevert(
            abi.encodeWithSelector(RecoveryGuardian.CheckFailed.selector, 0, abi.encode(newOwner))
        );
        g.execute(config, intent);
        assertFalse(g.spent());
    }

    function test_checks_areSigned() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);
        GuardianHashing.Intent memory unchecked_ = _rotateIntent(address(wallet), 0);
        delete unchecked_.checks;
        vm.expectRevert(RecoveryGuardian.UnknownIntent.selector);
        g.execute(config, unchecked_);
    }

    // ---------------------------------------------------------------------------------------
    // Initiation rules
    // ---------------------------------------------------------------------------------------

    function test_initiate_refusesBadInput() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        RecoveryGuardian g = RecoveryGuardian(factory.deploy(config));
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);

        (, uint256 wrongKey) = makeAddrAndKey("notTheRecoveryKey");
        bytes memory wrongSig = _sign(wrongKey, g.hashIntent(intent));
        vm.expectRevert(RecoveryGuardian.BadSignature.selector);
        g.initiate(config, intent, wrongSig);

        GuardianHashing.Intent memory stale = _rotateIntent(address(wallet), 1);
        bytes memory staleSig = _signIntent(config, stale);
        vm.expectRevert(abi.encodeWithSelector(RecoveryGuardian.WrongNonce.selector, 0, 1));
        g.initiate(config, stale, staleSig);

        GuardianHashing.Intent memory expired = _rotateIntent(address(wallet), 0);
        expired.expiry = uint48(block.timestamp);
        bytes memory expiredSig = _signIntent(config, expired);
        vm.expectRevert(RecoveryGuardian.IntentExpired.selector);
        g.initiate(config, expired, expiredSig);

        GuardianHashing.Intent memory empty = GuardianHashing.Intent({
            nonce: 0,
            calls: new GuardianHashing.Call[](0),
            checks: new GuardianHashing.Check[](0),
            approvals: new bytes32[](0),
            expiry: uint48(block.timestamp + 1 days)
        });
        bytes memory emptySig = _signIntent(config, empty);
        vm.expectRevert(RecoveryGuardian.EmptyIntent.selector);
        g.initiate(config, empty, emptySig);
    }

    function test_initiate_oneAttemptAtATime() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        RecoveryGuardian g = _open(config, _rotateIntent(address(wallet), 0));
        GuardianHashing.Intent memory second = _rotateIntent(address(wallet), 1);
        bytes memory secondSig = _signIntent(config, second);
        vm.expectRevert(RecoveryGuardian.AttemptInFlight.selector);
        g.initiate(config, second, secondSig);

        vm.prank(pauser);
        g.pause(config);
        vm.expectRevert(RecoveryGuardian.AttemptInFlight.selector);
        g.initiate(config, second, secondSig);
    }

    function test_abortedIntent_cannotBeResubmitted() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        bytes memory sig = _signIntent(config, intent);
        RecoveryGuardian g = RecoveryGuardian(factory.deployAndInitiate(config, intent, sig));

        vm.prank(aborter);
        g.abort(config);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.ABORTED));

        // The aborted intent's calldata is public; replaying it must not reopen the attempt.
        vm.expectRevert(abi.encodeWithSelector(RecoveryGuardian.WrongNonce.selector, 1, 0));
        g.initiate(config, intent, sig);

        // A freshly signed intent may start over.
        GuardianHashing.Intent memory next = _rotateIntent(address(wallet), 1);
        g.initiate(config, next, _signIntent(config, next));
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.INITIATED));
    }

    function test_singleUse_noAttemptAfterExecution() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);
        g.execute(config, intent);

        GuardianHashing.Intent memory again = _rotateIntent(address(wallet), 1);
        bytes memory againSig = _signIntent(config, again);
        vm.expectRevert(RecoveryGuardian.Spent.selector);
        g.initiate(config, again, againSig);
        vm.expectRevert(GradualVeto.NotExecutable.selector);
        g.execute(config, intent);
    }

    function test_maturedAttemptWithABrokenAction_canBeSuperseded() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        RevertingTarget broken = new RevertingTarget();
        GuardianHashing.Call[] memory calls = new GuardianHashing.Call[](1);
        calls[0] = GuardianHashing.Call({
            target: address(broken), data: abi.encodeCall(RevertingTarget.poke, ())
        });
        GuardianHashing.Intent memory bad = GuardianHashing.Intent({
            nonce: 0,
            calls: calls,
            checks: new GuardianHashing.Check[](0),
            approvals: new bytes32[](0),
            expiry: uint48(block.timestamp + 1 days)
        });
        RecoveryGuardian g = _open(config, bad);
        vm.warp(block.timestamp + TIMELOCK);

        vm.expectRevert(
            abi.encodeWithSelector(
                RecoveryGuardian.CallReverted.selector,
                0,
                abi.encodeWithSelector(RevertingTarget.Nope.selector)
            )
        );
        g.execute(config, bad);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.EXECUTABLE), "nothing half-applied");
        assertFalse(g.spent());

        GuardianHashing.Intent memory good = _rotateIntent(address(wallet), 1);
        good.expiry = uint48(block.timestamp + 1 days);
        g.initiate(config, good, _signIntent(config, good));
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.INITIATED), "timelock restarts");

        vm.expectRevert(RecoveryGuardian.UnknownIntent.selector);
        g.execute(config, bad);
        vm.warp(block.timestamp + TIMELOCK);
        g.execute(config, good);
        assertEq(wallet.owner(), newOwner);
    }

    // ---------------------------------------------------------------------------------------
    // Veto
    // ---------------------------------------------------------------------------------------

    function test_pause_and_abort_areSenderGated() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        RecoveryGuardian g = _open(config, _rotateIntent(address(wallet), 0));
        vm.expectRevert(RecoveryGuardian.NotPauseAuthority.selector);
        g.pause(config);
        vm.expectRevert(RecoveryGuardian.NotAbortAuthority.selector);
        g.abort(config);
        vm.prank(aborter);
        vm.expectRevert(RecoveryGuardian.NotPauseAuthority.selector);
        g.pause(config);
    }

    function test_resume_liftsExactlyOnePause() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        RecoveryGuardian g = _open(config, _rotateIntent(address(wallet), 0));

        vm.warp(block.timestamp + 10);
        vm.prank(pauser);
        g.pause(config);
        bytes[] memory sigs = _resumeSigs(g, g1Key, g2Key);
        g.resume(config, _pair(g1, g2), sigs);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.INITIATED));

        vm.warp(block.timestamp + 10);
        vm.prank(pauser);
        g.pause(config);
        vm.expectRevert(RecoveryGuardian.BadSignature.selector);
        g.resume(config, _pair(g1, g2), sigs);
        g.resume(config, _pair(g1, g2), _resumeSigs(g, g1Key, g2Key));

        (,, GradualVeto.State stored, uint64 accrued, uint64 paused,) = g.attemptOf();
        assertEq(uint8(stored), uint8(GradualVeto.State.INITIATED));
        assertEq(accrued, 20, "the clock stopped while paused, it did not reset");
        assertEq(paused, 0);
    }

    function test_resume_refusesBadQuorums() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        RecoveryGuardian g = _open(config, _rotateIntent(address(wallet), 0));
        vm.prank(pauser);
        g.pause(config);

        bytes[] memory sigs = _resumeSigs(g, g1Key, g1Key);
        vm.expectRevert(abi.encodeWithSelector(RecoveryGuardian.DuplicateResumeSigner.selector, g1));
        g.resume(config, _pair(g1, g1), sigs);

        (address outsider, uint256 outsiderKey) = makeAddrAndKey("outsider");
        bytes[] memory outsiderSigs = _resumeSigs(g, g1Key, outsiderKey);
        vm.expectRevert(RecoveryGuardian.NotResumeQuorum.selector);
        g.resume(config, _pair(g1, outsider), outsiderSigs);

        address[] memory one = new address[](1);
        one[0] = g1;
        bytes[] memory oneSig = new bytes[](1);
        oneSig[0] = _resumeSigs(g, g1Key, g2Key)[0];
        vm.expectRevert(RecoveryGuardian.NotResumeQuorum.selector);
        g.resume(config, one, oneSig);

        // A raw-digest signature (no EIP-191 prefix) is not an endorsement.
        bytes32 rawDigest = g.resumeDigest();
        bytes[] memory raw = new bytes[](2);
        raw[0] = _sign(g1Key, rawDigest);
        raw[1] = _sign(g2Key, rawDigest);
        vm.expectRevert(RecoveryGuardian.BadSignature.selector);
        g.resume(config, _pair(g1, g2), raw);
    }

    function test_resume_acceptsAContractMember() public {
        (, uint256 safeOwnerKey) = makeAddrAndKey("safeOwner");
        Erc1271Member member = new Erc1271Member(vm.addr(safeOwnerKey));

        address predictedWallet = vm.computeCreateAddress(address(this), vm.getNonce(address(this)));
        GuardianHashing.GuardianConfig memory config = _config(predictedWallet);
        config.resumeMembers[2] = address(member);
        CallGuardedWallet wallet = new CallGuardedWallet(oldOwner, factory.predict(config));

        RecoveryGuardian g = _open(config, _rotateIntent(address(wallet), 0));
        vm.prank(pauser);
        g.pause(config);
        g.resume(config, _pair(g1, address(member)), _resumeSigs(g, g1Key, safeOwnerKey));
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.INITIATED));
    }

    function test_pauseCeiling_autoResumes() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);
        vm.prank(pauser);
        g.pause(config);
        vm.warp(block.timestamp + CEILING + TIMELOCK);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.EXECUTABLE));
        g.execute(config, intent);
        assertEq(wallet.owner(), newOwner);
    }

    function test_abort_isFinalForTheAttempt() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g = _open(config, intent);
        vm.warp(block.timestamp + TIMELOCK);
        vm.prank(aborter);
        g.abort(config);
        vm.expectRevert(GradualVeto.NotExecutable.selector);
        g.execute(config, intent);
        assertEq(wallet.owner(), oldOwner);
    }

    // ---------------------------------------------------------------------------------------
    // Fuzz
    // ---------------------------------------------------------------------------------------

    function testFuzz_predictEqualsDeploy(
        address account,
        bytes32 salt,
        uint64 timelock,
        uint64 ceiling,
        uint8 threshold
    ) public {
        timelock = uint64(bound(timelock, 1, type(uint64).max));
        ceiling = uint64(bound(ceiling, 1, type(uint64).max));
        threshold = uint8(bound(threshold, 1, 3));
        GuardianHashing.GuardianConfig memory c = _config(account);
        c.salt = salt;
        c.timelockSeconds = timelock;
        c.pauseCeilingSeconds = ceiling;
        c.resumeThreshold = threshold;
        address predicted = factory.predict(c);
        assertEq(factory.deploy(c), predicted);
        (uint64 t, uint64 ce) = RecoveryGuardian(predicted).clock();
        assertEq(t, timelock);
        assertEq(ce, ceiling);
        assertEq(RecoveryGuardian(predicted).configHash(), _independentConfigHash(c));
    }

    // ---------------------------------------------------------------------------------------
    // Independent EIP-712 derivation
    // ---------------------------------------------------------------------------------------

    // ---------------------------------------------------------------------------------------
    // ERC-7579 executor hooks (3.0.0)
    // ---------------------------------------------------------------------------------------

    function test_hooks_reportAnExecutorAndAcceptAnyInstall() public {
        RecoveryGuardian g = RecoveryGuardian(factory.deploy(_config(address(0xACC0))));
        assertTrue(g.isModuleType(2), "executor");
        assertFalse(g.isModuleType(1), "not a validator");
        assertFalse(g.isModuleType(3), "not a fallback");
        assertFalse(g.isModuleType(4), "not a hook");
        assertTrue(g.isInitialized(address(0xACC0)));
        g.onInstall("");
        g.onUninstall(hex"1234");
    }

    /// @dev Installing, or calling the hooks from anywhere, must change nothing a recovery reads.
    function test_hooks_leaveTheGuardianUntouched() public {
        (CallGuardedWallet wallet, GuardianHashing.GuardianConfig memory config,) = _callWallet();
        GuardianHashing.Intent memory intent = _rotateIntent(address(wallet), 0);
        RecoveryGuardian g =
            RecoveryGuardian(factory.deployAndInitiate(config, intent, _signIntent(config, intent)));
        bytes32 hashBefore = g.configHash();
        uint256 seqBefore = g.attemptSeq();
        uint256 nonceBefore = g.nonce();

        vm.prank(makeAddr("stranger"));
        g.onInstall(abi.encode(newOwner));
        vm.prank(address(wallet));
        g.onUninstall("");

        assertEq(g.configHash(), hashBefore);
        assertEq(g.attemptSeq(), seqBefore);
        assertEq(g.nonce(), nonceBefore);
        assertEq(uint8(g.stateOf()), uint8(GradualVeto.State.INITIATED));

        vm.warp(block.timestamp + TIMELOCK);
        g.execute(config, intent);
        assertEq(wallet.owner(), newOwner);
    }

    /// @dev Installing the shared implementation instead of a clone would make an executor that
    ///      can never act. It fails at install time instead.
    function test_hooks_refuseOnTheImplementation() public {
        RecoveryGuardian impl = RecoveryGuardian(factory.implementation());
        vm.expectRevert(RecoveryGuardian.NotAClone.selector);
        impl.onInstall("");
        vm.expectRevert(RecoveryGuardian.NotAClone.selector);
        impl.onUninstall("");
        vm.expectRevert(RecoveryGuardian.NotAClone.selector);
        impl.isInitialized(address(this));
    }

    /// @dev Written from the type string, not from `GuardianHashing`, so a slip in the library's
    ///      encoding shows up as a mismatch rather than agreeing with itself.
    function _independentConfigHash(GuardianHashing.GuardianConfig memory c)
        internal
        pure
        returns (bytes32)
    {
        bytes memory members;
        for (uint256 i = 0; i < c.resumeMembers.length; i++) {
            members = bytes.concat(members, abi.encode(c.resumeMembers[i]));
        }
        return keccak256(
            abi.encode(
                keccak256(
                    "GuardianConfig(address account,address recoveryOwner,address pauseAuthority,address abortAuthority,address[] resumeMembers,uint8 resumeThreshold,uint64 timelockSeconds,uint64 pauseCeilingSeconds,bytes32 salt)"
                ),
                c.account,
                c.recoveryOwner,
                c.pauseAuthority,
                c.abortAuthority,
                keccak256(members),
                uint256(c.resumeThreshold),
                uint256(c.timelockSeconds),
                uint256(c.pauseCeilingSeconds),
                c.salt
            )
        );
    }
}
