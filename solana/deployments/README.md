# Deployment records

One file per cluster, written on a real deploy. These are committed: a program id is shared by
every vault on a cluster, so it is part of the repo's public record rather than local scratch state.

## What replaces EVM's `initCodeHash`

On the EVM side the address *is* the checkable artifact — CREATE2 makes it a pure function of the
source, so anyone can recompute `initCodeHash` and confirm the deployed code is this code.

**That property does not port.** A Solana program id is a keypair, chosen rather than derived, so
the id says nothing about what is deployed at it. `binarySha256` is the substitute here: the hash of
the `.so` that was deployed, which anyone can compare against `solana program dump`. It is weaker
than CREATE2 — it proves the deployed bytes match a recorded hash, not that they match this source —
and the real answer is a `solana-verify` reproducible build, which is why `Cargo.lock` is committed.

## `immutable` is the field that matters

The EVM modules have no owner, no admin and no upgrade path, because whoever holds an upgrade key
could rewrite the veto rules on every account at once. Solana programs are upgradeable **by
default**, so that guarantee has to be taken away deliberately by setting the upgrade authority to
`None`.

`immutable: false` therefore means *this deployment does not yet have the EVM security property*.
That is correct for devnet, where the program is still being iterated on and burning the id would
waste it. It must be `true` before anything on mainnet holds value.

## Upgrades need headroom, planned in advance

A Solana program account is sized at deploy time and **an upgrade that grows the binary fails**
unless the account was extended first — and `solana program extend` refuses anything under 10240
bytes. So a deploy that fits exactly is a deploy that cannot be upgraded without a separate
transaction and more rent.

This has no EVM counterpart: there, a changed module is simply a new address. Here, deploy with
room to grow. `dataLength` in each record is the *account* size, not the binary's.

## Clusters

| Cluster | Program id | Immutable |
|---|---|---|
| devnet | vault 0.8.0 `G6fjmpEyDTDSQNW3zmVdgV51yuEEh2Gdf2AUBoZBJh4K` ([`devnet.json`](devnet.json)) | no — upgrade authority retained for iteration |
| devnet | guardian 0.1.0 `6ekzwBXcK2raT935BLLc7HidWFuYdZNDA9Uf8dYAjR43` ([`devnet-guardian.json`](devnet-guardian.json)) | no — upgrade authority retained for iteration |
| devnet | vault 0.7.2 `DaLebS3k5gD1k42uGU6LPnSP9qTNwYxaKqLQBb7BqgkG` ([`devnet-vault-0.7.2.json`](devnet-vault-0.7.2.json)), lamports only, superseded | no |
| mainnet-beta | not deployed | — |

### Why vault 0.8.0 has a new id

`G6fjmpEyDTDSQNW3zmVdgV51yuEEh2Gdf2AUBoZBJh4K` is the 0.8.0 SPL-token build, with a new id rather
than an upgrade lineage. Two independent reasons: the v0 binary is 363,248 bytes against the
349,736-byte account 0.7.2 was sized to, so it would not have fitted without an
`solana program extend` planned in advance; and a program id is a keypair, not a function of the
source, so the running program cannot become that code at all.

### SBPF v3, and what was tested where

Devnet (Agave 4.5) refuses to deploy SBPF v0, v1 and v2 binaries ("Detected sbpf_version required by
the executable which are not enabled"), so both 2026-12-03 deployments are `--arch v3` builds, which
is why `binaryLength` differs from the local v0 build. The local test validator (Agave 2.3.13) cannot
load v3, so the anchor suites run the v0 build of the same source; the v3 binaries were checked live:
the vault by `scripts/devnet-smoke.ts`, the guardian by the SDK's devnet end-to-end runs (full
lifecycle, and a Squads multisig recovery). Solana CLI 2.3.13 cannot parse a v3 ELF either, so the
buffers were written with a small web3.js uploader and compared byte for byte with the file before
deploying; `solana program dump` matches `binarySha256`.

### Cluster tags are not interchangeable

Each build bakes in one `CLUSTER_TAG` and folds it into every digest, standing in for the
`block.chainid` an EVM contract gets for free. A devnet-built program refuses a signature made for
mainnet and vice versa, which `scripts/devnet-smoke.ts` asserts live. Deploying a binary built for
the wrong cluster produces a program nobody can sign for — check `buildFeatures` here against the
`nihilium-cluster:` string in the deployed binary before trusting a deployment.
