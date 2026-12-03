# Deployment records

The deploy scripts write a record here on a real broadcast (never on a dry run), one folder per
contract and version:

    recovery-module/<version>/<chainid>.json              DeployRecoveryModule
    eip7702-recovery-account/<version>/<chainid>.json     DeployEip7702RecoveryAccount
    guardian-factory/<version>/<chainid>.json             DeployGuardianFactory (also records the implementation)

Versioned so a new release can never overwrite an older one's record: every version stays
on-chain for good, so its record has to as well. These files are committed — the contracts are
immutable and shared by every account on a chain, so their address, salt and initcode hash are part
of the repo's public record, not local scratch state.

The fixed releases from the 2026-09-28 audit — RecoveryModule 4.0.0 and Eip7702RecoveryAccount
2.0.0 — are deployed on Ethereum Sepolia and Arbitrum Sepolia. Both have since been found to reject
the SDK's EIP-191 resume endorsements (SDK-1), and the module carries OCT-L-01 and OCT-L-03; the
fixes are RecoveryModule 5.0.0 and Eip7702RecoveryAccount 3.0.0, deployed on Ethereum Sepolia on
2026-11-30 (Arbitrum Sepolia still runs the old ones). Every older
version below has known security issues; see the advisory in [`../README.md`](../README.md).

`initCodeHash` is the value that makes the address checkable. Anyone can recompute it from this
source tree at the pinned solc version and confirm the address is what CREATE2 must have produced.

## Chains

### RecoveryModule v5.0.0 — current

| Chain | Chain id | Address | |
|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0xb9cad1EE970794F6aB70D0eD508166B54eaE1681` | block 12245574, Etherscan, verified |

### Eip7702RecoveryAccount v3.0.0 — current

| Chain | Chain id | Address | |
|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0x1A6dEB8FF423858ed6D75df501D1494C909Ff2dE` | block 12245575, Etherscan, verified |

### GuardianFactory v3.0.0 — current

| Chain | Chain id | Factory | Implementation | |
|---|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0x3b5976204D93b83B9C3F8f0C0498c143c74407bf` | `0xD66B40D6D3eBC2A31f2A4da39c7941feB1d85e71` | block 12262575, both Etherscan-verified |

### GuardianFactory v2.0.0 — superseded (no known issue; lacks the ERC-7579 hooks)

| Chain | Chain id | Factory | Implementation | |
|---|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0xd4Ce5759D399149ecE820Dd324A04b7F66A30cC7` | `0xA69A7EB41aef9898cB91254266da4c8CF42CB21E` | block 12250211, both Etherscan-verified |

### GuardianFactory v1.0.0 — superseded (GUARDIAN-1)

| Chain | Chain id | Factory | Implementation | |
|---|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0xC5d7C0409c078BA6A6c68db3AF890D868CD11a19` | `0x9cBdc39DBB9Bc79FDa1d459187c39a848B74afA9` | block 12245577, both Etherscan-verified |

Guardian addresses commit to the factory *and* its implementation, so a factory listed in the
bindings must remain deployable at that address for as long as any guardian derived from it might
be needed.

### RecoveryModule v4.0.0 — superseded on Sepolia (SDK-1, OCT-L-01, OCT-L-03)

| Chain | Chain id | Address | |
|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0xCB129Ff40DaBf0954585Ff5e3b264a028fb61Ab0` | Etherscan, verified |
| Arbitrum Sepolia | 421614 | `0xCB129Ff40DaBf0954585Ff5e3b264a028fb61Ab0` | Arbiscan, verified — still current there |

### Eip7702RecoveryAccount v2.0.0 — superseded on Sepolia (SDK-1)

| Chain | Chain id | Address | |
|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0xE64f4F8515B872aeEf99989eDFd12759caa0eD6f` | Etherscan, verified |
| Arbitrum Sepolia | 421614 | `0xE64f4F8515B872aeEf99989eDFd12759caa0eD6f` | still current there |

Deploying on Sepolia needs `--skip-simulation`: Sepolia now prices contract creation far above what
Foundry's local EVM simulates (the node estimates ~17.4M gas for the module where forge simulates
~3.4M), so a simulated gas limit runs out of gas. With `--skip-simulation` forge uses the node's own
estimate.

### RecoveryModule v3.0.0 — resume signatures bound to the attempt

| Chain | Id | Address |
|---|---|---|
| Arbitrum Sepolia | 421614 | `0xb1e4b94804a0E770A8c84C2BD62B2Ee6F93AD4E9` |

### Eip7702RecoveryAccount v1.0.0

| Chain | Id | Address |
|---|---|---|
| Arbitrum Sepolia | 421614 | `0xF5768f61C8739727cf392C8655E0a67BEb25B872` |

### RecoveryModule v2.0.0 — veto clock in wall-clock seconds

| Chain | Id | Address | Explorer |
|---|---|---|---|
| Ethereum Sepolia | 11155111 | `0x55c469aBe9D19db9f88ef023af759FF540B3bCD8` | Etherscan, verified |
| Arbitrum One | 42161 | `0x55c469aBe9D19db9f88ef023af759FF540B3bCD8` | Arbiscan, verified |

### v1.0.0 — superseded (veto clock in block heights)

| Chain | Id | Address |
|---|---|---|
| Ethereum Sepolia | 11155111 | `0x00339522A395f0d0838Ad5cf979fAdc8B9c6269B` |
| Arbitrum One | 42161 | `0x00339522A395f0d0838Ad5cf979fAdc8B9c6269B` |

Still deployed, and permanently so — the module has no upgrade path by design, so v2 is a different
contract at a different address rather than a replacement. v1 predates these records; its addresses
live in `bindings/index.ts` as `legacyRecoveryModuleAddresses`.

Same address on both, and that is CREATE2 working as intended rather than a coincidence: one
initcode hash and one salt give one address on every chain. The deployed codehash has been compared
across the two and is identical.

## `deployedAtBlock` on Arbitrum is an L1 block

Solidity's `block.number` on Arbitrum returns the **L1** block, not the L2 height Arbiscan indexes —
a Nitro quirk the deploy script cannot work around, because `ArbSys` is a node-level precompile and
`forge script` executes against forked state in its own EVM.

So `recovery-module/2.0.0/42161.json` records an Ethereum block number. Locate that deployment by address, or by its
transaction:

- v2: L2 block `503406623`, tx `0x8310d02e7b0b5fb05daeddf4b3ce942f606a2baa734d09d92c142105848569c4`
- v1: L2 block `503398159`, tx `0x6d39886829b5ad234f8bc529e3c4f72a29bc035ba381b4348f775aa6415317ce`

Records for a non-Arbitrum chain are unaffected.
