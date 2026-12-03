/**
 * The entire surface `@nihilium/recovery-settlement-solana` is allowed to import from this package:
 * the generated IDL, an address book, the PDA derivations, and the client half of what a signature
 * commits to.
 *
 * Nothing here reaches into Rust source, and nothing in Rust reaches into TypeScript. That is the
 * whole point of the boundary — the programs remain independently auditable, and a Rust change
 * reaches the SDK only through a regenerated artifact. `evm/bindings/index.ts` keeps the same rule.
 *
 * The digest builders and the ed25519 packer are here rather than in the SDK because they are the
 * counterpart of program code: get either wrong and every signature is rejected, or worse, accepted
 * for the wrong reason. Keeping them beside the program is what lets one commit change both.
 */

import { PublicKey } from "@solana/web3.js";

export {
    ed25519MultiSignatureInstruction,
    signAll,
} from "./ed25519";

export { clusterTag, digestsFor, vetoFingerprint } from "./digest";
export type { ClusterName, Intent, VetoConfig } from "./digest";

/**
 * The generated IDL, as a value, and the type that goes with it.
 *
 * The EVM sibling exports `recoveryModuleAbi` from a generated `.ts`; Anchor generates `.json` for
 * the value and a separate `.ts` for the type, so this re-exports both. Consumers need the value at
 * runtime — `new Program(idl, provider)` reads `idl.address` — and the type to get anything back
 * from `program.methods`.
 *
 * **Use the type.** Without it every instruction is `Program<Idl>` and `program.methods.register(…)`
 * takes `any[]`, which is exactly where a wrong argument order becomes a silent encoding bug rather
 * than a compile error. `register` alone takes a pubkey, a config struct, a `u64` and a `u8`; three
 * of those four are plausible in the wrong place.
 *
 * ```ts
 * import { recoveryVaultIdl, type NihiliumRecoveryVault } from "@nihilium/recovery-onchain-solana";
 * const program = new Program<NihiliumRecoveryVault>(recoveryVaultIdl, provider);
 * ```
 *
 * `recoveryVaultIdl.address` is the address of the build this IDL came from.
 * `recoveryVaultProgramIds` stays the address book — prefer it when you know the cluster.
 */
import idlJson from "./idl.generated.json";
import type { NihiliumRecoveryVault } from "./idl.generated.js";

export const recoveryVaultIdl = idlJson as NihiliumRecoveryVault;
export type { NihiliumRecoveryVault };

/**
 * Named arguments for `register`, `initiate_recovery` and `execute_recovery`.
 *
 * Anchor's generated type cannot check those three — a `defined` struct argument collapses the
 * whole tuple to `any`, so neither their types nor their *arity* is enforced. See `args.ts`.
 */
export {
    executeRecoveryArgs,
    initiateRecoveryArgs,
    registerArgs,
} from "./args";
export type { IntentArg, VetoConfigArg } from "./args";
export { guardianDeployArgs, guardianExecuteArgs, guardianInitiateArgs, guardianResumeArgs } from "./args";
export type { GuardianConfigArg, GuardianIntentArg } from "./args";

export {
    GUARDIAN_SEED,
    MAX_GUARDIAN_INSTRUCTIONS,
    META_SIGNER,
    META_WRITABLE,
    PAYER,
    PAYER_INDEX,
    compileGuardianIntent,
    describeSolanaGuardian,
    guardianAddress,
    guardianConfigHash,
    guardianIntentDigest,
    guardianResumeDigest,
    resolveGuardianIntent,
    solanaGuardianConfigFromJson,
    solanaGuardianConfigToJson,
    verifySolanaGuardian,
} from "./guardian";
export type {
    CompiledGuardianIntent,
    CompiledInstruction,
    CompiledMeta,
    GuardianInstructionInput,
    GuardianIntentFields,
    GuardianRemainingAccount,
    Payer,
    ResolvedInstruction,
    ResolvedMeta,
    SolanaGuardianConfig,
    SolanaGuardianConfigJson,
    SolanaGuardianDescription,
} from "./guardian";

import guardianIdlJson from "./guardian.idl.generated.json";
import type { NihiliumRecoveryGuardian } from "./guardian.idl.generated.js";

/**
 * The counterfactual guardian program's IDL (`nihilium-recovery-guardian`). Separate from the
 * vault's: a guardian is a different construction (an authority a smart wallet registers), not a
 * vault holding assets.
 */
export const recoveryGuardianIdl = guardianIdlJson as NihiliumRecoveryGuardian;
export type { NihiliumRecoveryGuardian };

/**
 * Where the guardian program is deployed, as recorded under `deployments/`: an id here is a claim
 * about a chain. Localnet deploys per run from `target/deploy`, at `recoveryGuardianIdl.address`.
 */
export const recoveryGuardianProgramIds: Record<string, string> = {
    // deployments/devnet-guardian.json: deployed 2026-12-03, slot 529011675, SBPF v3, upgradeable.
    devnet: "6ekzwBXcK2raT935BLLc7HidWFuYdZNDA9Uf8dYAjR43",
    // "mainnet-beta": not deployed. It must be immutable (upgrade authority None) before it is.
};

/**
 * `gradual_veto::State` ordinals, as stored on-chain.
 *
 * Identical to `evm/bindings/index.ts`'s and to the Solidity enum's, because all three are pinned
 * to the same trace fixture. `NONE` has no counterpart in the TypeScript `VetoState` union: an
 * attempt that does not exist is represented there by the absence of a record rather than a state.
 */
export const VetoStateOrdinal = {
    NONE: 0,
    INITIATED: 1,
    PAUSED: 2,
    EXECUTABLE: 3,
    EXECUTED: 4,
    ABORTED: 5,
} as const;

export type VetoStateOrdinal = (typeof VetoStateOrdinal)[keyof typeof VetoStateOrdinal];

/**
 * Most resume-quorum members a vault may name.
 *
 * Mirrors `gradual_veto::MAX_RESUME_MEMBERS`, and exists for a reason with no EVM counterpart: a
 * resume carries k detached signatures inside a 1232-byte transaction. A wallet offering more
 * guardians than this would build configurations whose pause could never be lifted.
 */
export const MAX_RESUME_MEMBERS = 8;

/**
 * Deployed program ids per cluster. An absent entry means "not deployed", which is not the same as
 * the default address and must not be treated as one.
 *
 * **Unlike EVM, this is not derivable from the source.** A Solana program id is a keypair, so
 * CREATE2's "anyone can recompute the address from the code" property does not port. The substitute
 * is a `solana-verify` reproducible build, whose hash is recorded per deployment alongside the id.
 */
export const recoveryVaultProgramIds: Record<string, string> = {
    // Localnet is deployed per-run from target/deploy, so it has no fixed address.
    //
    // A program id here says nothing about what is deployed at it -- see deployments/README.md.
    // Check the binary's cluster tag matches the cluster you are talking to before trusting one.
    //
    // This id is the SPL-token-capable build (0.8.0). It is a **new id, not an upgrade**: the
    // lamports-only 0.7.2 program stays live at
    // DaLebS3k5gD1k42uGU6LPnSP9qTNwYxaKqLQBb7BqgkG and cannot be turned into this code, because a
    // program id is a keypair rather than a function of the source. `crate::ID` is an input to every
    // registration, intent and resume digest, so signatures minted for the old program can never be
    // replayed against this one. Deployed 2026-12-03 (deployments/devnet.json, slot 529011680, SBPF v3);
    // the 0.7.2 record is deployments/devnet-vault-0.7.2.json.
    devnet: "G6fjmpEyDTDSQNW3zmVdgV51yuEEh2Gdf2AUBoZBJh4K",
    // "mainnet-beta": not deployed. It must be immutable (upgrade authority None) before it is.
};

export const VAULT_SEED = Buffer.from("vault");
export const SOL_SEED = Buffer.from("sol");

/**
 * The vault's address.
 *
 * Seeded by `creator` and `vaultId` and **never by `owner`**: a recovery rotates the owner, and if
 * the owner were in the seeds the vault's address would move with it. The SDK derives recovery keys
 * against this address (`accountId` is a KDF input), so an address that moved would orphan every
 * seal made before the recovery.
 */
export function vaultAddress(
    programId: PublicKey,
    creator: PublicKey,
    vaultId: Uint8Array,
): [PublicKey, number] {
    return PublicKey.findProgramAddressSync(
        [VAULT_SEED, creator.toBuffer(), Buffer.from(vaultId)],
        programId,
    );
}

/** The system-owned account that holds the vault's lamports and owns its token accounts. */
export function vaultSolAddress(programId: PublicKey, vault: PublicKey): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([SOL_SEED, vault.toBuffer()], programId);
}

/** The classic SPL Token program, `TokenkegQ...`. */
export const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");

/** The Token-2022 program, `TokenzQdBNbL...`. The program accepts either, never a third. */
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

/** The associated-token-account program, which derives the vault's token accounts. */
export const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey(
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
);

/**
 * The token account a given mint lands in for this vault.
 *
 * A vault never needs an instruction to receive tokens: this address is derivable by anyone, and a
 * token account owned by it costs the creator rent, not the vault. The owner is the vault's `sol`
 * PDA -- the same account `execute_transfer` signs from and the same one that holds the lamports --
 * so a recovery rotates `owner` without any token holding being re-pointed.
 *
 * **`allowOwnerOffCurve` is not optional here.** An associated token account is derived from its
 * owner's address, and a program-derived address is deliberately never on the ed25519 curve, so the
 * ordinary `getAssociatedTokenAddress` helper throws unless it is told to allow exactly this. A
 * caller that reaches for that helper and leaves the flag out gets an error, not a wrong address --
 * which is the good outcome, since a token account derived from the curve-checked form is simply a
 * different account.
 *
 * Pass the token program the mint actually belongs to. The two programs are not interchangeable:
 * `execute_token_transfer` refuses a source account, destination account and mint that do not all
 * sit under the one it is named.
 */
export function vaultTokenAddress(
    programId: PublicKey,
    vault: PublicKey,
    mint: PublicKey,
    tokenProgram: PublicKey,
): PublicKey {
    const [owner] = vaultSolAddress(programId, vault);
    const [ata] = PublicKey.findProgramAddressSync(
        [owner.toBuffer(), tokenProgram.toBuffer(), mint.toBuffer()],
        ASSOCIATED_TOKEN_PROGRAM_ID,
    );
    return ata;
}
