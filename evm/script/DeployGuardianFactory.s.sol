// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { Script } from "forge-std/Script.sol";
import { VmSafe } from "forge-std/Vm.sol";
import { console2 } from "forge-std/console2.sol";
import { GuardianFactory } from "../src/GuardianFactory.sol";
import { RecoveryGuardian } from "../src/RecoveryGuardian.sol";

/**
 * @title DeployGuardianFactory
 * @notice Deploys `GuardianFactory` deterministically via CREATE2; its constructor creates the
 *         `RecoveryGuardian` implementation.
 *
 * @dev Same shape as `DeployRecoveryModule` — chain allowlist, idempotent, sanity checks on the
 * live
 *      bytecode, a versioned record on a real broadcast — for the same reasons. One thing is
 *      stricter here: **guardian addresses are handed out before anything is deployed at them**,
 * and
 *      each commits to this factory's address and its implementation's. A factory listed in the
 *      bindings has to stay deployable at exactly this address, so the salt is versioned and the
 *      record keeps both addresses.
 */
contract DeployGuardianFactory is Script {
    string internal constant DEFAULT_SALT = "nihilium-recovery-guardian-factory-v2";
    string internal constant EXPECTED_VERSION = "2.0.0";

    uint256 internal constant CHAIN_SEPOLIA = 11_155_111;
    uint256 internal constant CHAIN_ARBITRUM_SEPOLIA = 421_614;
    uint256 internal constant CHAIN_ANVIL = 31_337;

    function run() external returns (GuardianFactory factory) {
        _guardChain();

        bytes32 salt = keccak256(bytes(_envOr("GUARDIAN_FACTORY_SALT", DEFAULT_SALT)));
        bytes32 initCodeHash = keccak256(type(GuardianFactory).creationCode);
        address predicted = vm.computeCreate2Address(salt, initCodeHash, CREATE2_FACTORY);

        console2.log("chain id       ", block.chainid);
        console2.log("salt           ", vm.toString(salt));
        console2.log("initcode hash  ", vm.toString(initCodeHash));
        console2.log("predicted      ", predicted);

        if (predicted.code.length != 0) {
            console2.log("Already deployed at the predicted address; nothing to broadcast.");
            factory = GuardianFactory(predicted);
        } else {
            require(
                CREATE2_FACTORY.code.length != 0, "CREATE2 factory is not deployed on this chain"
            );
            _startBroadcast();
            factory = new GuardianFactory{ salt: salt }();
            vm.stopBroadcast();
            require(address(factory) == predicted, "CREATE2 address mismatch");
            console2.log("Deployed       ", address(factory));
        }

        console2.log("implementation ", address(factory.implementation()));
        _assertSane(factory);
        _writeDeployment(factory, salt, initCodeHash);
    }

    function _guardChain() internal view {
        if (_isSet("ALLOW_ANY_CHAIN") && vm.envBool("ALLOW_ANY_CHAIN")) return;
        require(
            block.chainid == CHAIN_SEPOLIA || block.chainid == CHAIN_ARBITRUM_SEPOLIA
                || block.chainid == CHAIN_ANVIL,
            "Refusing to deploy: chain is not a supported testnet (Ethereum Sepolia, Arbitrum Sepolia, Anvil). Set ALLOW_ANY_CHAIN=true to override."
        );
    }

    function _startBroadcast() internal {
        if (_isSet("PRIVATE_KEY")) {
            vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        } else {
            vm.startBroadcast();
        }
    }

    /// @dev Empty counts as unset; see `DeployRecoveryModule._isSet`.
    function _isSet(string memory key) internal view returns (bool) {
        return bytes(vm.envOr(key, string(""))).length != 0;
    }

    function _envOr(string memory key, string memory fallbackValue)
        internal
        view
        returns (string memory)
    {
        string memory value = vm.envOr(key, string(""));
        return bytes(value).length == 0 ? fallbackValue : value;
    }

    function _assertSane(GuardianFactory factory) internal view {
        RecoveryGuardian impl = factory.implementation();
        require(address(impl).code.length != 0, "implementation missing");
        require(impl.factory() == address(factory), "implementation not created by this factory");
        require(
            keccak256(bytes(factory.name())) == keccak256("NihiliumRecoveryGuardianFactory"),
            "unexpected name"
        );
        require(
            keccak256(bytes(factory.version())) == keccak256(bytes(EXPECTED_VERSION)),
            "unexpected factory version"
        );
        require(
            keccak256(bytes(impl.version())) == keccak256(bytes(EXPECTED_VERSION)),
            "unexpected guardian version"
        );
    }

    /// @dev `deployments/guardian-factory/<version>/<chainid>.json`; see `DeployRecoveryModule`.
    function _writeDeployment(GuardianFactory factory, bytes32 salt, bytes32 initCodeHash)
        internal
    {
        if (!vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) {
            console2.log("Dry run: no deployment file written.");
            return;
        }
        if (block.chainid == CHAIN_ANVIL) {
            console2.log("Local chain: no deployment file written.");
            return;
        }

        string memory dir = string.concat("deployments/guardian-factory/", factory.version());
        if (!vm.exists(dir)) vm.createDir(dir, true);

        string memory json = "deployment";
        vm.serializeUint(json, "chainId", block.chainid);
        vm.serializeAddress(json, "guardianFactory", address(factory));
        vm.serializeAddress(json, "implementation", address(factory.implementation()));
        vm.serializeBytes32(json, "salt", salt);
        vm.serializeBytes32(json, "initCodeHash", initCodeHash);
        vm.serializeString(json, "version", factory.version());
        string memory out = vm.serializeUint(json, "deployedAtBlock", block.number);

        string memory path = string.concat(dir, "/", vm.toString(block.chainid), ".json");
        vm.writeJson(out, path);
        console2.log("Wrote          ", path);
    }
}
