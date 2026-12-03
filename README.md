# recovery-guardian-contracts

On-chain contracts for [nihilium-recovery-sdk](https://github.com/nihilium/recovery-sdk)'s
recovery guardian — identity-gated, condition-based key recovery for self-custodial wallets. Kept
in its own repo, independent of the SDK's TypeScript codebase, so the on-chain code can be
publicly audited on its own.

Recovery guardian is a per-chain concept: each chain gets its own recovery module and its own
implementation, one directory per chain.

| Directory | Chain | Status |
|---|---|---|
| [`evm/`](evm/) | Ethereum and other EVM chains (Foundry) | RecoveryModule 5.0.0, Eip7702RecoveryAccount 3.0.0 and the counterfactual `GuardianFactory` 3.0.0 (ERC-7579 executor hooks, for Kernel/Nexus/Safe7579) live on Sepolia; Arbitrum Sepolia runs module 4.0.0 / 7702 2.0.0 and Arbitrum One module 2.0.0, both with known issues — see [`evm/README.md`](evm/README.md). |
| [`solana/`](solana/) | Solana (Anchor) | Vault 0.8.0 (SPL tokens, stranded-lamport sweep; a **new program id**) and the counterfactual guardian program (Squads, Swig) deployed on devnet, built for SBPF v3; the lamports-only vault 0.7.2 stays live at its old id. See [`solana/README.md`](solana/README.md) |

`nihilium-recovery-sdk` pulls this whole repo in as a single git submodule mounted at `onchain/`,
pinned to a specific reviewed commit rather than tracking `main`, so `onchain/evm/` here lines up
with `onchain/evm/` there.
