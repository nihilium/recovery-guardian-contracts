# Security Review: recovery-guardian-contracts

| | |
|---|---|
| **Date** | 2026-10-22 |
| **Repository** | `nihilium/recovery-guardian-contracts` |
| **Commit reviewed** | `19d7017` (contract sources identical to `1884962`, the commit `recovery-sdk` pins as `onchain/`) |
| **Components** | EVM: `RecoveryModule` 4.0.0, `Eip7702RecoveryAccount` 2.0.0, `GradualVeto`. Solana: `nihilium-recovery-vault` 0.7.2, `gradual-veto`, `nihilium-recovery-common` |
| **Reviewer** | Claude Opus 5.5 (AI-assisted review), requested by Olaf van Wijk |
| **Type** | Manual source review with targeted proof-of-concept tests |

> **Disclaimer.** This is an AI-assisted review, not a substitute for an independent professional
> audit. It reduces risk but cannot prove the absence of vulnerabilities. Obtain an independent
> audit before the Solana program or the 4.0.0 / 2.0.0 EVM contracts hold mainnet value.

---

## 1. Executive summary

**No critical or high-severity vulnerabilities were found.** The central invariant holds in all
three implementations: no veto authority can drive an attempt to `EXECUTED`, and nobody can open an
attempt without the recovery key's signature. Every fix from the 2026-09-28 audit (H-1, H-2, M-1 to
M-4, L-2, L-3) is present and correct in the reviewed code.

The review found one medium and three low-severity issues:

| Severity | Count |
|---|---|
| Critical | 0 |
| High | 0 |
| Medium | 1 |
| Low | 3 |
| Informational | 8 |

The medium finding is a Solana design gap: the vault can only ever pay out native SOL held at one
specific address, so SPL tokens, or SOL sent to the address the SDK calls "the account", are locked
forever. The low findings are a replay path through uninstall on the EVM module, a Solana resume
quorum size that can be configured but never used, and a recovery that cannot complete when it
targets a validator the account already has.

**Before mainnet**, in priority order:

1. Fix OCT-M-01 before the Solana vault holds real value.
2. Make the Solana program immutable (I-01). Its upgrade authority can currently rewrite every vault.
3. Deploy `RecoveryModule` 4.0.0 on Arbitrum One so mainnet accounts can leave v2.0.0 (I-02).
4. Apply the one-line fix for OCT-L-01 and the validation fix for OCT-L-02.

---

## 2. Scope

### In scope

| File | Lines |
|---|---|
| `evm/src/RecoveryModule.sol` | 402 |
| `evm/src/Eip7702RecoveryAccount.sol` | 611 |
| `evm/src/GradualVeto.sol` | 274 |
| `solana/programs/nihilium-recovery-vault/src/lib.rs` | 682 |
| `solana/programs/nihilium-recovery-vault/src/state.rs` | 140 |
| `solana/crates/gradual-veto/src/lib.rs` | 345 |
| `solana/crates/nihilium-recovery-common/src/{verify,digest,cluster,lib}.rs` | 438 |
| **Total** | **2,892** |

Deployment scripts, TypeScript bindings and the SDK's use of these contracts were read where they
affect how the contracts are used, but were not audited in full.

### Out of scope

- Third-party libraries: Solady 0.1.26, Rhinestone ModuleKit, Anchor 0.31.1. Their behaviour was
  checked only where these contracts depend on it, such as Solady's ERC-1271 and EIP-712 paths.
- The identity gate (zkEmail verifiers, DKIM registry) and all off-chain components.
- The ERC-7579 account implementations themselves (Safe7579, Kernel, Nexus).
- Economic, governance and key-management processes of the operators holding veto roles.

### Deployment status at review time

| Contract | Version | Networks | Notes |
|---|---|---|---|
| RecoveryModule | 2.0.0 | Sepolia, **Arbitrum One** | Known H-1, H-2, M-1, M-2, L-3 |
| RecoveryModule | 3.0.0 | Arbitrum Sepolia | Known H-1, M-1, M-2, L-3 |
| RecoveryModule | 4.0.0 | Sepolia, Arbitrum Sepolia | Reviewed here |
| Eip7702RecoveryAccount | 1.0.0 | Arbitrum Sepolia | Known issues per advisory |
| Eip7702RecoveryAccount | 2.0.0 | Sepolia, Arbitrum Sepolia | Reviewed here |
| nihilium-recovery-vault | 0.7.2 | Solana devnet | Upgradeable; reviewed here |

---

## 3. Methodology

- Line-by-line manual review of all in-scope sources against the documented design: the
  separation-of-powers invariant, confinement of the recovery key, and replay protection.
- Explicit threat model per role: recovery key holder, pause authority, abort authority, resume
  quorum member, account owner, permissionless relayer, and an unprivileged third party.
- Cross-implementation comparison of the Solidity and Rust state machines and of the three
  account types, looking for a protection present in one and missing in another.
- Verification of every fix listed in the 2026-09-28 advisory.
- Test suites run at the reviewed commit: 118 Foundry tests and 29 Rust tests for `gradual-veto`
  and `nihilium-recovery-common`, all passing. The Solana end-to-end suite and the real-account
  integration suite (`npm run test:accounts`) were not run.
- A Foundry proof of concept for OCT-L-01, and a transaction-size measurement for OCT-L-02 built
  with `@solana/web3.js` (see the appendices).

### Severity classification

Severity combines impact and likelihood.

| | **High likelihood** | **Medium likelihood** | **Low likelihood** |
|---|---|---|---|
| **High impact** (loss of funds, takeover, bypass of the veto) | Critical | High | Medium |
| **Medium impact** (recovery blocked or delayed, protection silently disabled) | High | Medium | Low |
| **Low impact** (limited, recoverable inconvenience) | Medium | Low | Low |

**Informational** findings carry no direct security impact but concern code quality, operational
safety or documentation.

Each finding also carries a confidence label. **Confirmed** means reproduced by a test or
measurement. **Plausible** means established from the code but dependent on external behaviour
that was not reproduced.

---

## 4. System overview and trust assumptions

| Role | Can do | Cannot do |
|---|---|---|
| Recovery key (`recoveryOwner`) | Sign one intent per nonce that opens an attempt | Execute before the timelock matures, or stop the veto |
| Pause authority | Pause an `INITIATED` attempt, within a per-attempt budget | Pause past the budget, resume, or execute |
| Resume quorum (k-of-n) | Lift one specific pause | Pause, abort, or execute |
| Abort authority | Abort any non-terminal attempt | Open or execute an attempt |
| Account owner | Uninstall or re-register, and on 7702 and Solana operate the account | Stop an attempt without abort (7702 and Solana) |
| Anyone | Relay signed messages, and execute a matured attempt | Anything without a valid signature |

Assumptions this review relies on:

- The recovery key is produced only by the identity ceremony, which is outside scope.
- At least one veto party is honest and watching during the timelock.
- On 7702, the EOA's original key keeps full control forever. Recovery covers loss, not theft,
  as the README documents.
- The Solana program's upgrade authority is trusted until it is revoked (see I-01).

---

## 5. Findings summary

| ID | Title | Severity | Component | Confidence |
|---|---|---|---|---|
| OCT-M-01 | Only native SOL at one address can leave a Solana vault; anything else is locked forever | Medium | Solana vault | Confirmed |
| OCT-L-01 | Uninstall does not spend the in-flight intent's nonce, so anyone can replay it after a reinstall | Low | RecoveryModule | Confirmed |
| OCT-L-02 | Resume thresholds of 7 or 8 are accepted but can never fit in a Solana transaction | Low | Solana vault | Confirmed |
| OCT-L-03 | A recovery that targets an already-installed validator can never execute and blocks the account | Low | RecoveryModule | Plausible |
| I-01 | Solana program is upgradeable | Info | Solana deployment | Confirmed |
| I-02 | Arbitrum One mainnet still runs RecoveryModule 2.0.0 with known high-severity issues | Info | EVM deployment | Confirmed |
| I-03 | `new_owner_config` is signed but never enforced | Info | Solana vault | Confirmed |
| I-04 | `execute_transfer` emits no event | Info | Solana vault | Confirmed |
| I-05 | Signed `execute` batches do not bind a gas amount | Info | Eip7702RecoveryAccount | Confirmed |
| I-06 | EVM resume signatures are ECDSA-only | Info | RecoveryModule, Eip7702RecoveryAccount | Confirmed |
| I-07 | NatSpec claims `newOwner` is never the recovery key, but nothing enforces it | Info | Eip7702RecoveryAccount | Confirmed |
| I-08 | Plaintext deployer key in the local `.env` | Info | Operations | Confirmed |

---

## 6. Detailed findings

### OCT-M-01 — Only native SOL at one address can leave a Solana vault; anything else is locked forever

**Severity:** Medium (impact high, likelihood low to medium) · **Confidence:** Confirmed

**Location:** `solana/programs/nihilium-recovery-vault/src/lib.rs:364-384`;
SDK `packages/adapters/settlement-solana/src/addresses.ts`

**Description.** Each vault has two addresses. `vault` is the program-owned state account, and
`vault_sol` is a system-owned PDA that holds lamports. The only instruction that moves value,
`execute_transfer`, performs a System Program transfer out of `vault_sol`. No instruction can move:

1. lamports sent to the `vault` state account, which the program owns but never debits, or
2. SPL Token or Token-2022 balances held by token accounts whose authority is `vault` or
   `vault_sol`. There is no token CPI anywhere in the program.

The SDK makes the first case likely. It defines `vault`, not `vault_sol`, as
`ChainContext.accountId` and describes it as "the protected account". That is the address a wallet
UI would naturally display. Separately, most value Solana users hold is in SPL tokens such as USDC,
which this vault cannot hold in a recoverable way.

**Impact.** Permanent loss of anything sent to either destination. Both the owner and a recovered
owner are locked out, so the recovery guarantee covers only native SOL in `vault_sol`.

**Likelihood.** Low today, because the program is only on devnet. It becomes medium once users fund
real vaults, since the risky action is an ordinary deposit to the advertised account address.

**Recommendation.**

1. Add owner-gated token transfers: a `transfer_checked` CPI to Token and Token-2022, signed with
   the `vault_sol` seeds. Alternatively, add a general owner-gated execution instruction in which
   `vault_sol` is the only PDA the program signs for.
2. Add an owner-gated sweep that moves lamports above the rent-exempt minimum out of the `vault`
   state account. The program owns that account, so it can debit it directly.
3. In the SDK, expose `vault_sol` as the deposit address, and state plainly that the state PDA is
   not one.
4. Add end-to-end tests for each asset type the vault claims to protect.

---

### OCT-L-01 — Uninstall does not spend the in-flight intent's nonce, so anyone can replay it after a reinstall

**Severity:** Low (impact medium, likelihood low) · **Confidence:** Confirmed by proof of concept (Appendix A)

**Location:** `evm/src/RecoveryModule.sol:149-156`

**Description.** The 4.0.0 fix for M-1 established that killing an attempt must spend its nonce,
because the intent's signature is public calldata. `abort` now does that. `onUninstall` is the
account owner's other way to kill an attempt: it deletes `_attempts[account]` but leaves
`config.nonce` unchanged. If the account later reinstalls the module with the same recovery owner
before the intent's `expiry`, any third party can resubmit the original `initiateRecovery` calldata.
The killed attempt then restarts with a fresh timelock.

The SDK's re-seal path performs exactly this uninstall-then-install sequence in one batch
(`module-settlement.ts:227`).

**Impact.** An attempt the owner deliberately killed comes back. It still needs to mature, and the
veto still applies. It completes unless the veto holders catch it a second time.

**Likelihood.** Low. The replay requires a reinstall with the same recovery key while the intent is
unexpired, and the SDK's default intent lifetime is one hour.

**Recommendation.** Spend the nonce on every uninstall:

```solidity
function onUninstall(bytes calldata) external override {
    AccountConfig storage config = _configs[msg.sender];
    if (!config.installed) revert NotInstalled(msg.sender);
    config.installed = false;
    config.recoveryOwner = address(0);
    config.nonce += 1; // spend any in-flight or signed-but-unsubmitted intent
    delete config.veto;
    delete _attempts[msg.sender];
}
```

`Eip7702RecoveryAccount` and the Solana vault have no unregister path, so they are not affected.

---

### OCT-L-02 — Resume thresholds of 7 or 8 are accepted but can never fit in a Solana transaction

**Severity:** Low (impact medium, likelihood low) · **Confidence:** Confirmed by measurement (Appendix B)

**Location:** `solana/crates/gradual-veto/src/lib.rs:72-83`;
`solana/programs/nihilium-recovery-vault/src/lib.rs:263-289`;
`solana/crates/nihilium-recovery-common/src/verify.rs:155-160`

**Description.** `MAX_RESUME_MEMBERS = 8` was derived from 110 bytes per signer in the ed25519
instruction. The `resume` instruction also takes `signers: Vec<Pubkey>`, which costs another 32
bytes per signer. `verify_detached` deliberately forbids the ed25519 instruction from referencing
bytes in other instructions, so those keys cannot be shared. The real cost is about 142 bytes per
signer, and the largest resume that fits the 1,232-byte limit carries 6 signatures:

| Signers | Legacy transaction size |
|---|---|
| 6 | 1,171 bytes |
| 7 | 1,313 bytes, too large |
| 8 | 1,455 bytes, too large |

Address lookup tables do not help, because the overflow is instruction data rather than account
keys. `register` accepts any `resume_threshold` up to 8.

**Impact.** With a threshold of 7 or 8, the resume quorum can never lift a pause. Every pause runs
to the full pause budget before auto-resuming. Recovery still completes, but the configured
defence is silently inoperative. That is the failure the cap's own comment says registration should
rule out. Wallets that prepend compute-budget instructions also shrink the 61-byte margin left at
6 signers.

**Recommendation.** The preferred fix is to drop the `signers` argument and read the signer keys
from the ed25519 instruction itself, checking membership and distinctness there. This removes 32
bytes per signer and brings an 8-signer resume to about 1,195 bytes. The simpler alternative is to
reject `resume_threshold > 6` in `validate` and mirror that limit in the bindings. Either way, add
an end-to-end test at the maximum allowed threshold.

---

### OCT-L-03 — A recovery that targets an already-installed validator can never execute and blocks the account

**Severity:** Low (impact medium, likelihood low) · **Confidence:** Plausible. The contract
behaviour is certain. Whether a given account and validator reject a second install was not
reproduced here.

**Location:** `evm/src/RecoveryModule.sol:185-212`, `evm/src/RecoveryModule.sol:284-310`

**Description.** `initiateRecovery` accepts any non-zero `newValidator`. `executeRecovery` then calls
`installModule(TYPE_VALIDATOR, newValidator, initData)` on the account. ERC-7579 accounts commonly
refuse to install a module that is already installed. Many validators also refuse a second
`onInstall` for the same account. In either case `executeRecovery` reverts after the full timelock.
The attempt stays `EXECUTABLE` indefinitely and blocks every new attempt with `AttemptInFlight` until
the abort authority aborts it.

The SDK defaults `newValidator` to Rhinestone's `OwnableValidator`, which is also a common primary
validator. The integration suite only installs a fresh `MockValidator`, so this case is untested.

**Impact.** A legitimate recovery fails at its last step. The user then needs the abort authority to
cooperate and must wait a second full timelock. No funds are at risk.

**Recommendation.** In `initiateRecovery`, revert when
`IERC7579Account(intent.account).isModuleInstalled(MODULE_TYPE_VALIDATOR, intent.newValidator, "")`
returns true. Add the same preflight check in the SDK, and an integration test in which the account
already has the target validator installed.

---

## 7. Informational findings

**I-01 — Solana program is upgradeable.** The devnet deployment keeps upgrade authority
`7hn12mi6F3TFiy6JQZw3DpB1mhDAdNE5y7Aufu3px9a7`. Whoever holds it can replace the program and move
every vault's funds, which defeats the "no admin" property the EVM design relies on. The team
documents this as a devnet-only state. Treat revoking the authority (`--final`) and publishing a
`solana-verify` reproducible-build hash as release gates for mainnet.

**I-02 — Arbitrum One mainnet still runs RecoveryModule 2.0.0.** The fixed 4.0.0 module is deployed
only on Sepolia and Arbitrum Sepolia. Accounts on Arbitrum One have no fixed version to migrate to.
Deploy 4.0.0 there, and have the SDK and watchtower prompt v1 and v2 accounts to migrate.

**I-03 — `new_owner_config` is signed but never enforced.** The Solana intent commits to
`new_owner_config`, but the program never stores or applies it. A signer or reviewer could believe
it constrains the post-recovery owner. Either document it as an opaque commitment for off-chain use,
or remove it.

**I-04 — `execute_transfer` emits no event.** Every veto transition emits an event, but outflows do
not. Emit one with the destination and amount so watchtowers can index withdrawals from program
logs.

**I-05 — Signed `execute` batches do not bind a gas amount.** `Eip7702RecoveryAccount.execute` is
relayable by anyone, and the signature does not commit to gas. A relayer can supply just enough gas
for the outer call while an inner call runs out of gas. Because any failing call reverts the batch,
this only matters for targets that swallow inner failures. Consider signing a minimum gas value per
call, as ERC-4337 accounts do.

**I-06 — EVM resume signatures are ECDSA-only.** Resume members must be EOAs, so a Safe or other
contract wallet cannot hold a resume seat. The 7702 owner path already falls back to ERC-1271.
Using `SignatureCheckerLib` for resume members would allow the same, at the cost of an external
call per signer.

**I-07 — NatSpec claims `newOwner` is never the recovery key.** The `Intent.newOwner` comment in
`Eip7702RecoveryAccount` says it is "never the recovery key itself", but nothing enforces this.
Enforcing it would add little, because the key holder can name any other address. Reword the
comment so it does not suggest an on-chain guarantee.

**I-08 — Plaintext deployer key in the local `.env`.** `evm/.env` sets `PRIVATE_KEY` locally. It is
gitignored and has never been committed, and the deployer holds no privileges over the deployed
contracts. For mainnet deployments, follow the README's own advice and use an encrypted keystore or
a hardware wallet.

---

## 8. Areas reviewed with no issues found

- **Signature domains.** EIP-712 type strings and encodings, including nested `VetoConfig` and
  `Call[]`, are correct. The domain binds the chain ID and verifying contract. Under 7702 the
  verifying contract is the delegating EOA, because Solady rebuilds the separator whenever
  `address(this)` differs from the cached one. On Solana, intent, resume and register digests are
  domain-separated, length-prefixed, and bound to the program ID, the vault and a compiled-in
  cluster tag.
- **Replay protection.** `epoch`, `nonce`, `configNonce`, `execNonce` and `attemptSeq` each
  invalidate what they should. No counter resets on uninstall or on attempt completion. The single
  exception is the nonce on uninstall, covered in OCT-L-01.
- **ed25519 introspection.** The check requires the exact signature count, rejects any offset that
  references another instruction, fixes the message length at 32 bytes, bounds-checks every slice,
  and requires equality on both key and message. The instructions sysvar is address-checked.
- **Veto state machine.** Solidity and Rust agree. The pause budget is cumulative per attempt. A
  backwards Solana clock is clamped, and all arithmetic is checked or saturating. No underflow is
  reachable, because configuration cannot change while an attempt is live.
- **Separation of powers.** The pause, abort and resume roles are pairwise disjoint. Resume members
  are distinct and non-zero, and the recovery key holds no veto role. All of this is enforced on
  chain at install and register time.
- **Confinement.** `RecoveryModule` can only make one call, `installModule(TYPE_VALIDATOR, …)` on
  the recovering account. The 7702 recovery and the Solana recovery only rotate a stored owner.
- **Storage.** The 7702 ERC-7201 slot matches `cast index-erc7201`. The v1 and v2 layouts are
  identical, so re-delegating from v1 to v2 preserves state.
- **Reentrancy.** State is updated before every external call. Reentry gains nothing without a fresh
  signature.
- **Solana accounts.** Vault creation needs the creator's signature, so it cannot be front-run.
  Anchor checks the owner and discriminator. The `vault_sol` seeds are tied to the vault, and the
  owner check comes before any transfer.

### Verification of fixes from the 2026-09-28 audit

| Issue | Fix present in |
|---|---|
| H-1 Resume replay across pauses | `pause` bumps `attemptSeq` in all three implementations |
| H-2 Resume replay across attempts and reinstall | `attemptSeq` is kept outside the deleted attempt state |
| M-1 Aborted intent replay | `abort` bumps `nonce` in all three |
| M-2 Unbounded pause | Cumulative `pausedSeconds` budget in Solidity and Rust |
| M-3 7702 `register` during a live attempt | Refused in 7702 and on Solana |
| M-4 7702 cannot receive tokens or answer ERC-1271 | Solady `Receiver` and `ERC1271` with ERC-7739 |
| L-2 Contract owner cannot operate a 7702 account | ERC-1271 fallback in `_isOwnerSignature` |
| L-3 Recovery key in a veto role | `validateRecoveryOwner`, and the equivalent check on Solana |

### Accepted limitations

The team's documented limitations are reasonable and are not re-reported here: a matured attempt
never expires, 7702 recovery covers loss rather than theft, and a stale `installed` flag can be left
by accounts that ignore a failing `onUninstall`.

---

## Appendix A — Proof of concept for OCT-L-01

Run it from `evm/` by placing the file in `test/` and running
`forge test --match-test test_poc`. It passed at the reviewed commit.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import { GradualVeto } from "../src/GradualVeto.sol";
import { RecoveryModule } from "../src/RecoveryModule.sol";
import { RecoveryModuleTest } from "./RecoveryModule.t.sol";

contract AuditPoC_UninstallReplay is RecoveryModuleTest {
    function test_poc_uninstallDoesNotSpendTheInFlightNonce() public {
        // 1. An attempt is opened. Its signature is now public calldata.
        RecoveryModule.Intent memory intent = _intent(0, 0);
        bytes memory sig = _sign(recoveryKey, module.hashIntent(intent));
        module.initiateRecovery(intent, sig);

        // 2. The owner kills it by uninstalling, then re-enables recovery with the same key.
        vm.prank(address(account));
        module.onUninstall("");
        assertEq(uint8(module.stateOf(address(account))), uint8(GradualVeto.State.NONE));
        vm.prank(address(account));
        module.onInstall(abi.encode(recoveryOwner, _veto()));

        // 3. Any third party replays the old calldata, and the killed attempt is back.
        vm.prank(address(0xBAD));
        module.initiateRecovery(intent, sig);
        assertEq(uint8(module.stateOf(address(account))), uint8(GradualVeto.State.INITIATED));

        // 4. Unless the veto holders notice again, it completes.
        vm.warp(block.timestamp + TIMELOCK);
        module.executeRecovery(intent);
        assertEq(uint8(module.stateOf(address(account))), uint8(GradualVeto.State.EXECUTED));
    }
}
```

## Appendix B — Solana resume transaction size for OCT-L-02

Measured with `@solana/web3.js`. Each transaction holds one fee payer, one ed25519 instruction packed
exactly as `bindings/ed25519.ts` packs it with the shared 32-byte message stored once, and one
`resume` instruction carrying `signers` plus the vault and instructions-sysvar accounts.

| Signers | Size | Fits 1,232 bytes? |
|---|---|---|
| 1 | 460 | yes |
| 2 | 602 | yes |
| 3 | 744 | yes |
| 4 | 887 | yes |
| 5 | 1,029 | yes |
| 6 | 1,171 | yes |
| 7 | 1,313 | **no** |
| 8 | 1,455 | **no** |
