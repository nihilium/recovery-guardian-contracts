# solana

The Anchor implementation of the recovery guardian for
[nihilium-recovery-sdk](https://github.com/nihilium/recovery-sdk). See the
[repo root](../README.md) for how this fits alongside other chains.

**Status: the lamports-only build is deployed on devnet; the SPL-token build has a new id and is
not deployed yet.** `nihilium-recovery-vault` 0.7.2 passes an end-to-end suite on a local validator
and a live smoke test against
[`DaLebS3k5gD1k42uGU6LPnSP9qTNwYxaKqLQBb7BqgkG`](https://explorer.solana.com/address/DaLebS3k5gD1k42uGU6LPnSP9qTNwYxaKqLQBb7BqgkG?cluster=devnet)
on devnet — see [`deployments/`](deployments/). Token support arrived in 0.8.0 under a **new program
id**, `G6fjmpEyDTDSQNW3zmVdgV51yuEEh2Gdf2AUBoZBJh4K`, rather than as an upgrade of that deployment;
see [Why token support is a new program id](#why-token-support-is-a-new-program-id). The Squads
guard is not written yet.

## Recovery on Solana has to be set up in advance, and cannot be retrofitted

This is the one structural difference from `evm/`, and it is not a limitation of this
implementation — it is a property of the chain.

On EVM an account's address is independent of its signing key, so recovery *rotates* the key and
the address survives. Both EVM constructions rest on that: `RecoveryModule.sol` installs a new
ERC-7579 validator, and `Eip7702RecoveryAccount.sol` rotates a stored `owner` on a delegating EOA.

**A Solana keypair's address *is* its ed25519 public key.** There is no EIP-7702 analogue — no way
to attach code to a keypair address after the fact — so a lost Solana key means a permanently lost
address, and no program can change that. Recovery here therefore only protects assets that live in
a **program-owned account from the start**. A wallet that already holds funds at a plain keypair
address cannot be brought under this guardian retroactively; the assets have to be moved.

That is the honest answer to "why does the Solana version need setting up beforehand when the EVM
one doesn't", and it is why both planned constructions are account types rather than modules
bolted onto an existing one.

## What Solana gives back

- **`rk_pk` is already an address.** The recovery key is ed25519, so the derived key *is* a
  `Pubkey` — no `ecrecover`, no address derivation. The SDK's `key-solana` adapter already says so.
- **Wall-clock seconds are native.** `Clock::unix_timestamp` is exactly the unit the EVM veto moved
  to in v2.0.0, so the clock arithmetic ports with no change of meaning.
- **The fee payer is a separate signer**, so "a relayer broadcasts for a user with no funds" costs
  nothing and needs no meta-transaction plumbing.
- **The differential test needs no validator.** It is a plain `cargo test` over pure functions.

Be honest about the clock, though: Solana's `unix_timestamp` comes from validator votes and has
historically drifted from real time by more than the seconds an Ethereum proposer can shift it.
Against a timelock measured in days that is immaterial, and it is the only unit under which this
implementation and the oracle mean the same thing.

## What exists today

| Path | What it is |
|---|---|
| [`programs/nihilium-recovery-vault/`](programs/nihilium-recovery-vault/) | The vault program: a stored `owner` that a completed recovery rotates, with `execute_transfer`, `execute_token_transfer` and `sweep_state_lamports` — the only three instructions that can move value — gated on whoever `owner` currently is. |
| [`crates/gradual-veto/`](crates/gradual-veto/) | The §6.3 state machine, ported from `evm/src/GradualVeto.sol`. Pure Rust, **no Solana dependency** — addresses are `[u8; 32]` and the clock arrives as an `i64`, so it is auditable and testable on its own. |
| [`crates/nihilium-recovery-common/`](crates/nihilium-recovery-common/) | What a signature commits to (`digest.rs`), the cluster domain separator (`cluster.rs`), and ed25519 instruction introspection (`verify.rs`). Shared, so two programs never carry two copies of one security primitive. |
| [`bindings/`](bindings/) | The only surface the SDK may import: PDA derivations, state ordinals, and the client half of the digests and the ed25519 packer. |
| [`tests/`](tests/) | End-to-end against a local validator, including the confinement property and the ed25519 attacks. |

Not yet written: `nihilium-recovery-squads` (a guard over an external Squads smart account), the
deploy script, and the generated IDL address book.

```bash
npm run test:veto      # the veto port and digests: no validator needed, runs in milliseconds
npm run build          # anchor build (localnet) + IDL
npm run test:program   # end to end on a local validator
npm test               # both

npm run build:devnet   # rebuild with the devnet cluster tag
npm run deploy:devnet   # needs PRIVATE_KEY in .env
npm run smoke:devnet    # live check against the deployed program
```

**The cluster tag is chosen at build time, and the wrong one is silently useless.** `npm run build`
produces a *localnet* binary; deploying that to devnet gives a program whose digests nobody can
match. Always rebuild with the matching feature before deploying, and check the result:

```bash
strings target/deploy/nihilium_recovery_vault.so | grep -o 'nihilium-cluster:[a-z-]*'
```

### The toolchain needs platform-tools v1.53

`anchor build` defaults to platform-tools v1.48, whose bundled cargo is 1.84 and cannot parse
dependencies that now require edition 2024. v1.53 ships rustc 1.89 and builds cleanly, so the build
script passes `--tools-version v1.53`. The IDL step runs under the *host* toolchain and must not
receive that flag, which is why `npm run build` is two commands rather than a plain `anchor build`.

### `anchor test` needs a free gossip port, and fails misleadingly without one

`solana-test-validator` binds gossip port 8000 by default, and Anchor forwards no override for it —
arguments after `--` go to `cargo build-sbf`, not to the validator. So whatever else is listening on
8000 (a dev server, an editor's preview pane) makes the whole suite die with
`Unable to get latest blockhash. Test validator does not look started`, which reads like a slow
startup and is actually a port clash. The real reason is in
`.anchor/test-ledger/validator.log`, not in the console output. Start the validator yourself and tell
Anchor not to start its own:

```bash
solana-test-validator --ledger /tmp/nihilium-test-ledger --gossip-port 8010 --reset &
anchor test --skip-build --skip-local-validator
```

## The two instructions that carry the design

**`execute_recovery` rotates the owner and can do nothing else.** It moves no lamports and makes no
CPI; its only effect is `owner = intent.new_owner` plus the epoch and nonce bump. So whoever
extracts the raw recovery key gets the committed, vetoable rotation and never the funds — §15's
confinement property, asserted in `tests/` rather than trusted.

**`register` requires two independent signatures**, following `Eip7702RecoveryAccount.register`:
the current owner signs the transaction, and the claimed recovery key signs a registration digest
detached. Only the identity ceremony can mint the recovery key; only the owner can consent to it
being installed. A single-signature version leaves a window in which anyone binds their own key to
a freshly created vault.

## SPL tokens

A vault holds SPL tokens in a token account owned by the **same `sol` PDA that holds its lamports**,
and withdraws them through `execute_token_transfer` — gated on `owner` on exactly the same terms as
`execute_transfer`, which is why adding a second way for value to leave did not weaken confinement
and did not change the `Vault` layout either.

Both token programs work through that one instruction. The CPI is routed to whichever program the
caller names, `Interface` admits exactly `TokenkegQ…` and `TokenzQdBNbL…` and nothing else, and the
base `TransferChecked` layout is byte-identical across the two.

**Nothing has to happen on-chain for a vault to receive tokens.** The account a payment lands in is
derivable by anyone — `bindings/` exports `vaultTokenAddress` — and creating it costs the sender rent,
not the vault. There is no deposit instruction, no accept-list and no rent logic, which is the same
unconditional acceptance `Eip7702RecoveryAccount` gives an ERC-20 pushed at it with a plain
`transfer`. The one trap sits on the sender's side, and it is loud rather than quiet: the owner is a
PDA, so the derivation must allow an off-curve owner, and the ordinary helper throws until it does.

**`TransferChecked`, never `Transfer`.** Decimals come from the mint account rather than from the
caller, so a client that guesses them cannot move the wrong quantity by a power of ten.

**What the token standard can do to a vault that this program cannot stop.** Accepting any mint is a
deliberate choice, and it inherits three properties from Token-2022:

| Extension | What it means here |
|---|---|
| `transfer_fee` | The destination receives `amount - fee`. A withdrawal's requested amount is not its delivered amount, so anything that reconciles balances must read the destination rather than trust the request. |
| `permanent_delegate` | The mint authority can move the vault's tokens **without this program ever being called**. Nothing here prevents that; only not holding such a mint does. |
| `transfer_hook` | Transfers CPI into a hook program and need account metas this instruction does not supply, so they fail. It fails closed — someone else's code is never reached — but a vault holding such a mint cannot withdraw it. |

Freeze authority behaves ordinarily: a frozen token account cannot withdraw, as it cannot anywhere
else. There is no `close_account` path, so the rent inside an emptied token account stays where it
is, and there is no sweep-all. The EVM side has no rescue function either, and adding one here would
mean an instruction that moves value on terms other than `owner == vault.owner`.

## Lamports sent to the wrong vault address

A vault has two addresses and only one of them is meant to hold anything. `execute_transfer` pays from
the `sol` PDA; the vault address itself is the account holding the `Vault` struct, owned by this
program. That second address is what `bindings/` publishes and what the SDK hands out as `accountId`,
so it is precisely the address a sender pays when they mean to fund the vault — and the runtime does
not refuse a program-owned transfer destination, which was checked rather than assumed. The lamports
land, and before `sweep_state_lamports` nothing in the program could reach them.

The sweep moves everything above the account's own rent-exempt minimum and not one lamport more:
draining the floor would make the vault's *state* the thing that gets reclaimed, which is worse than
the dust it recovered. The floor is read from the rent sysvar against the account's actual data
length rather than hardcoded, and there is no amount argument, because a partial sweep of stray dust
has no use — anything meant to be spent should be funded through `vault_sol` and sent by
`execute_transfer`. The destination must already be rent-exempt, a Solana rule rather than one this
program re-checks, so sweeping a small amount into a brand-new wallet fails with a runtime error.

It is gated on `owner` on exactly the same terms as the other two, so it is a third way for value to
leave rather than a fourth way around the design, and `tests/` asserts the recovery key, both veto
authorities and the resume quorum all get `NotOwner` — including with dust actually sitting in the
account, which is the state where a mistake here would matter. It cannot reach `vault_sol` either: the
sweep writes only the state account's balance, so the real holdings still leave exclusively through
`execute_transfer`.

## Why token support is a new program id

Token support ships under a fresh id rather than as an upgrade of the running devnet deployment, for
a reason this directory keeps running into: a program id is a keypair, not a function of the source,
so the old deployment cannot become the new code. It also would not have fit — the devnet account was
extended to 349,736 bytes of headroom, and the 0.8.0 binary is 363,248 bytes, so an upgrade would
have needed an `solana program extend` planned first. A new id leaves the running program and every
vault on it exactly as they were.

**The two programs cannot share signatures, which is the point.** `crate::ID` is an input to the
registration, intent and resume digests, so nothing signed for one id verifies against the other. A
recovery key bound to the lamports-only program can authorise nothing on the token-capable one.

`deployments/` records which id is actually deployed. Until a record names the new one,
`recoveryVaultProgramIds.devnet` in `bindings/` is ahead of the chain.

## Detached signatures, and the attack they invite

Authority comes from ed25519 signatures carried in the transaction's `Ed25519SigVerify` instruction
rather than from its signers, so an intent can be signed once, offline, and broadcast by a relayer
for a user with no funded account.

**The precompile cannot be called and verifies whatever it was asked to verify.** A program that
merely confirms "a valid ed25519 instruction is present" accepts an attacker's own key over an
attacker's own message. Worse, because the precompile reads the signed message from whichever
instruction the offsets name while an introspecting program reads from the instruction it was
handed, the two can be pointed at *different places* — and then any signature the recovery key ever
published authorises any recovery.

`verify.rs` closes that by requiring every offset to reference the instruction under inspection, and
`tests/vault.ts` builds the full forgery to prove it: with that one check removed, the attack
succeeds and the test fails.

A consequence with no EVM counterpart: a resume carries k signatures inside a 1232-byte
transaction. Members share one 32-byte digest so each costs 110 bytes, which is where
`MAX_RESUME_MEMBERS = 8` comes from — a quorum larger than that is a pause that could never be
lifted, so it is refused at registration.

## The oracle, and why the fixture is duplicated

`packages/veto/src/machine.ts` in the SDK repo is the oracle. Every chain replays the *same*
traces against its own implementation: Solidity via `evm/test/VetoDifferential.t.sol`, Rust via
`crates/gradual-veto/tests/differential.rs`.

The fixture therefore exists twice, once per chain directory, so each directory stays
self-contained — and both copies are written from one in-memory value by
`packages/veto/scripts/generate-veto-traces.mjs`, then checked byte-for-byte against each other by
`packages/veto/test/traces.test.ts`. Two implementations pinned to two *different* fixtures are not
pinned to each other at all, and that failure would be invisible from inside either chain's own
suite. Regenerate with:

```bash
node packages/veto/scripts/generate-veto-traces.mjs   # writes every chain's copy
```

Only regenerate when the derivation was *meant* to change: regenerating is how you would "fix" a
failing differential test by moving the target.

## Two things a Solana port can silently lose

Recorded here because both are EVM guarantees that do not come for free on this chain, and neither
failure is visible from reading the program.

1. **Immutability.** The EVM modules have "no owner, no admin and no upgrade path" — whoever holds
   an upgrade key could rewrite the veto rules on every account at once, which would undo the
   separation of powers the design rests on. Solana programs are upgradeable **by default**, so
   this has to be taken away deliberately: set the upgrade authority to `None` after deployment,
   and assert it in the deploy script.
2. **Address determinism.** `evm/` deploys through CREATE2, so the address is a pure function of
   the source and anyone can recompute it to check the deployed code. A Solana program id is a
   keypair, not a function of the source, so that property **does not port**. The substitute is a
   `solana-verify` reproducible build with the verified hash recorded per deployment — which is
   also why `Cargo.lock` is committed.
