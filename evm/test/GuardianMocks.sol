// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

interface IERC1271 {
    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4);
}

/// @notice A wallet whose guardian rotates the owner by calling it: `msg.sender` is the check.
contract CallGuardedWallet {
    address public owner;
    address public immutable guardian;

    error NotGuardian();

    constructor(address owner_, address guardian_) {
        owner = owner_;
        guardian = guardian_;
    }

    function rotateOwner(address newOwner) external {
        if (msg.sender != guardian) revert NotGuardian();
        owner = newOwner;
    }
}

/**
 * @notice A wallet whose guardian approves a rotation by ERC-1271: anyone may submit, and the
 *         wallet asks the guardian whether it signed the rotation's hash. Works whether the
 *         submitter is the guardian (inside `execute`) or a third party afterwards.
 */
contract SignatureGuardedWallet {
    address public owner;
    address public immutable guardian;
    uint256 public rotationNonce;

    error GuardianDidNotApprove();

    constructor(address owner_, address guardian_) {
        owner = owner_;
        guardian = guardian_;
    }

    function rotationHash(address newOwner) public view returns (bytes32) {
        return keccak256(abi.encode(address(this), block.chainid, newOwner, rotationNonce));
    }

    function rotateOwner(address newOwner) external {
        bytes4 answer = IERC1271(guardian).isValidSignature(rotationHash(newOwner), "");
        if (answer != 0x1626ba7e) revert GuardianDidNotApprove();
        rotationNonce += 1;
        owner = newOwner;
    }
}

/// @notice Always reverts; stands in for a recovery action that cannot succeed.
contract RevertingTarget {
    error Nope();

    function poke() external pure {
        revert Nope();
    }
}

/// @notice A resume member that is a contract (a Safe, say), answering ERC-1271 for hashes its
///         owner key signed.
contract Erc1271Member {
    address public immutable signer;

    constructor(address signer_) {
        signer = signer_;
    }

    function isValidSignature(bytes32 hash, bytes calldata signature)
        external
        view
        returns (bytes4)
    {
        if (signature.length != 65) return 0xffffffff;
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 0x20))
            v := byte(0, calldataload(add(signature.offset, 0x40)))
        }
        return ecrecover(hash, v, r, s) == signer ? bytes4(0x1626ba7e) : bytes4(0xffffffff);
    }
}
