// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { Test } from "forge-std/Test.sol";
import { GuardianFactory } from "../src/GuardianFactory.sol";
import { GuardianHashing } from "../src/GuardianHashing.sol";

/**
 * @notice Golden vectors for every value a guardian address is derived from, shared with the
 *         TypeScript bindings (`bindings/guardian.ts`), which must reproduce them byte for byte.
 *
 * @dev A wrong commitment fails silently — the SDK would hand a wallet an address no factory will
 *      ever deploy to, and nobody would notice until a recovery. So the two implementations are
 *      pinned to one file, the way `veto-traces.json` pins the veto machine:
 *
 *        forge test --match-contract GuardianVectors        # fails if the fixture has drifted
 *        WRITE_GUARDIAN_VECTORS=true forge test --match-contract GuardianVectors   # regenerate
 *
 *      Every expected value is computed by the factory's own views, not by this file.
 */
contract GuardianVectorsTest is Test {
    string internal constant PATH = "./test/fixtures/guardian-vectors.json";
    GuardianFactory internal factory;

    function setUp() public {
        // Salted so the factory (and the implementation it creates) sit at the same addresses on
        // every run, whatever else the suite deploys first.
        factory = new GuardianFactory{ salt: keccak256("guardian-vectors") }();
    }

    function test_vectors_matchTheFixture() public {
        string memory generated = _render();
        if (vm.envOr("WRITE_GUARDIAN_VECTORS", false)) {
            vm.writeFile(PATH, generated);
            return;
        }
        string memory fixture = vm.readFile(PATH);
        assertEq(
            keccak256(bytes(fixture)),
            keccak256(bytes(generated)),
            "guardian-vectors.json has drifted from the contracts; regenerate it and re-run the TS pin"
        );
    }

    // ---------------------------------------------------------------------------------------
    // Cases
    // ---------------------------------------------------------------------------------------

    function _cases()
        internal
        pure
        returns (
            GuardianHashing.GuardianConfig[] memory configs,
            GuardianHashing.Intent[] memory intents
        )
    {
        configs = new GuardianHashing.GuardianConfig[](3);
        intents = new GuardianHashing.Intent[](3);

        // 0: the ordinary shape — bound, 2-of-3, one rotation call.
        address[] memory three = new address[](3);
        three[0] = address(0x1111111111111111111111111111111111111111);
        three[1] = address(0x2222222222222222222222222222222222222222);
        three[2] = address(0x3333333333333333333333333333333333333333);
        configs[0] = GuardianHashing.GuardianConfig({
            account: address(0xCAfe00000000000000000000000000000000CAfe),
            recoveryOwner: address(0x4444444444444444444444444444444444444444),
            pauseAuthority: address(0x5555555555555555555555555555555555555555),
            abortAuthority: address(0x6666666666666666666666666666666666666666),
            resumeMembers: three,
            resumeThreshold: 2,
            timelockSeconds: 1_209_600,
            pauseCeilingSeconds: 259_200,
            salt: bytes32(0)
        });
        GuardianHashing.Call[] memory one = new GuardianHashing.Call[](1);
        one[0] = GuardianHashing.Call({
            target: address(0xCAfe00000000000000000000000000000000CAfe),
            data: hex"a6f9dae1000000000000000000000000b0b0000000000000000000000000000000000b0b"
        });
        GuardianHashing.Check[] memory oneCheck = new GuardianHashing.Check[](1);
        oneCheck[0] = GuardianHashing.Check({
            target: address(0x5555555555555555555555555555555555555555),
            data: abi.encodeWithSignature(
                "isOwner(address)", address(0x6666666666666666666666666666666666666666)
            ),
            resultHash: keccak256(abi.encode(true))
        });
        intents[0] = GuardianHashing.Intent({
            nonce: 0, calls: one, checks: oneCheck, approvals: new bytes32[](0), expiry: 1_800_000_000
        });

        // 1: unbound, salted, 1-of-1, two calls and two approvals.
        address[] memory single = new address[](1);
        single[0] = address(0x7777777777777777777777777777777777777777);
        configs[1] = GuardianHashing.GuardianConfig({
            account: address(0),
            recoveryOwner: address(0x8888888888888888888888888888888888888888),
            pauseAuthority: address(0x9999999999999999999999999999999999999999),
            abortAuthority: address(0xaAaAaAaaAaAaAaaAaAAAAAAAAaaaAaAaAaaAaaAa),
            resumeMembers: single,
            resumeThreshold: 1,
            timelockSeconds: 1,
            pauseCeilingSeconds: 1,
            salt: keccak256("second guardian")
        });
        GuardianHashing.Call[] memory two = new GuardianHashing.Call[](2);
        two[0] = GuardianHashing.Call({
            target: address(0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB), data: hex""
        });
        two[1] = GuardianHashing.Call({
            target: address(0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC), data: hex"deadbeef"
        });
        bytes32[] memory approvals = new bytes32[](2);
        approvals[0] = keccak256("approval one");
        approvals[1] = keccak256("approval two");
        GuardianHashing.Check[] memory twoChecks = new GuardianHashing.Check[](2);
        twoChecks[0] = GuardianHashing.Check({
            target: address(0xbBbBBBBbbBBBbbbBbbBbbbbBBbBbbbbBbBbbBBbB),
            data: hex"",
            resultHash: keccak256("")
        });
        twoChecks[1] = GuardianHashing.Check({
            target: address(0xCcCCccccCCCCcCCCCCCcCcCccCcCCCcCcccccccC),
            data: hex"8da5cb5b",
            resultHash: keccak256(abi.encode(address(0x7777777777777777777777777777777777777777)))
        });
        intents[1] = GuardianHashing.Intent({
            nonce: 7, calls: two, checks: twoChecks, approvals: approvals, expiry: type(uint48).max
        });

        // 2: the extremes — sixteen members, threshold 9, maximal clock, approvals only.
        address[] memory sixteen = new address[](16);
        for (uint256 i = 0; i < 16; i++) {
            sixteen[i] = address(uint160(0x1000 + i));
        }
        configs[2] = GuardianHashing.GuardianConfig({
            account: address(0xDDdDddDdDdddDDddDDddDDDDdDdDDdDDdDDDDDDd),
            recoveryOwner: address(0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE),
            pauseAuthority: address(0x2000),
            abortAuthority: address(0x2001),
            resumeMembers: sixteen,
            resumeThreshold: 9,
            timelockSeconds: type(uint64).max,
            pauseCeilingSeconds: type(uint64).max,
            salt: bytes32(type(uint256).max)
        });
        bytes32[] memory onlyApproval = new bytes32[](1);
        onlyApproval[0] = bytes32(uint256(1));
        intents[2] = GuardianHashing.Intent({
            nonce: type(uint256).max,
            calls: new GuardianHashing.Call[](0),
            checks: new GuardianHashing.Check[](0),
            approvals: onlyApproval,
            expiry: 1
        });
    }

    // ---------------------------------------------------------------------------------------
    // Rendering
    // ---------------------------------------------------------------------------------------

    function _render() internal view returns (string memory json) {
        (GuardianHashing.GuardianConfig[] memory configs, GuardianHashing.Intent[] memory intents) =
            _cases();
        json = string.concat(
            "{\n",
            '  "chainId": ',
            vm.toString(block.chainid),
            ",\n",
            '  "factory": "',
            vm.toString(address(factory)),
            '",\n',
            '  "implementation": "',
            vm.toString(address(factory.implementation())),
            '",\n',
            '  "cases": [\n'
        );
        for (uint256 i = 0; i < configs.length; i++) {
            json = string.concat(
                json, _case(configs[i], intents[i]), i + 1 < configs.length ? ",\n" : "\n"
            );
        }
        json = string.concat(json, "  ]\n}\n");
    }

    function _case(GuardianHashing.GuardianConfig memory c, GuardianHashing.Intent memory intent)
        internal
        view
        returns (string memory)
    {
        address guardian = factory.predict(c);
        bytes32 intentHash = factory.intentDigest(c, intent);
        return string.concat(
            "    {\n",
            '      "config": ',
            _config(c),
            ",\n",
            '      "configHash": "',
            vm.toString(factory.hashConfig(c)),
            '",\n',
            '      "cloneArgs": "',
            vm.toString(factory.cloneArgs(c)),
            '",\n',
            '      "initCodeHash": "',
            vm.toString(factory.initCodeHash(c)),
            '",\n',
            '      "guardian": "',
            vm.toString(guardian),
            '",\n',
            '      "intent": ',
            _intent(intent),
            ",\n",
            '      "intentDigest": "',
            vm.toString(intentHash),
            '",\n',
            '      "resume": { "attemptSeq": "3", "digest": "',
            vm.toString(GuardianHashing.resumeDigest(guardian, intentHash, 3)),
            '" }\n',
            "    }"
        );
    }

    function _config(GuardianHashing.GuardianConfig memory c)
        internal
        pure
        returns (string memory)
    {
        string memory members = "[";
        for (uint256 i = 0; i < c.resumeMembers.length; i++) {
            members = string.concat(
                members, i == 0 ? "" : ", ", '"', vm.toString(c.resumeMembers[i]), '"'
            );
        }
        members = string.concat(members, "]");
        return string.concat(
            "{ ",
            '"account": "',
            vm.toString(c.account),
            '", ',
            '"recoveryOwner": "',
            vm.toString(c.recoveryOwner),
            '", ',
            '"pauseAuthority": "',
            vm.toString(c.pauseAuthority),
            '", ',
            '"abortAuthority": "',
            vm.toString(c.abortAuthority),
            '", ',
            '"resumeMembers": ',
            members,
            ", ",
            '"resumeThreshold": ',
            vm.toString(uint256(c.resumeThreshold)),
            ", ",
            '"timelockSeconds": "',
            vm.toString(uint256(c.timelockSeconds)),
            '", ',
            '"pauseCeilingSeconds": "',
            vm.toString(uint256(c.pauseCeilingSeconds)),
            '", ',
            '"salt": "',
            vm.toString(c.salt),
            '" }'
        );
    }

    function _intent(GuardianHashing.Intent memory intent) internal pure returns (string memory) {
        string memory calls = "[";
        for (uint256 i = 0; i < intent.calls.length; i++) {
            calls = string.concat(
                calls,
                i == 0 ? "" : ", ",
                '{ "target": "',
                vm.toString(intent.calls[i].target),
                '", "data": "',
                vm.toString(intent.calls[i].data),
                '" }'
            );
        }
        calls = string.concat(calls, "]");
        string memory checks = "[";
        for (uint256 i = 0; i < intent.checks.length; i++) {
            checks = string.concat(
                checks,
                i == 0 ? "" : ", ",
                '{ "target": "',
                vm.toString(intent.checks[i].target),
                '", "data": "',
                vm.toString(intent.checks[i].data),
                '", "resultHash": "',
                vm.toString(intent.checks[i].resultHash),
                '" }'
            );
        }
        checks = string.concat(checks, "]");
        string memory approvals = "[";
        for (uint256 i = 0; i < intent.approvals.length; i++) {
            approvals = string.concat(
                approvals, i == 0 ? "" : ", ", '"', vm.toString(intent.approvals[i]), '"'
            );
        }
        approvals = string.concat(approvals, "]");
        return string.concat(
            "{ ",
            '"nonce": "',
            vm.toString(intent.nonce),
            '", ',
            '"calls": ',
            calls,
            ", ",
            '"checks": ',
            checks,
            ", ",
            '"approvals": ',
            approvals,
            ", ",
            '"expiry": "',
            vm.toString(uint256(intent.expiry)),
            '" }'
        );
    }
}
