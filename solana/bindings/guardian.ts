import { sha256 as nobleSha256 } from "@noble/hashes/sha2";
import { PublicKey } from "@solana/web3.js";
import { clusterTag, type ClusterName } from "./digest";

/**
 * The client half of `crates/nihilium-recovery-common/src/guardian.rs` and of the guardian
 * program's address derivation.
 *
 * Written out by hand, not derived from the IDL, for the same reason as `digest.ts`: these values
 * are what a signature, and the guardian's address, commit to. They are pinned to
 * `tests/fixtures/guardian-vectors.json`, which the Rust side writes.
 *
 * **A guardian is an address before it is an account.** `guardianAddress` gives the PDA a wallet
 * registers as an authority. Nothing needs to exist on chain until a recovery is opened; anyone
 * holding the config can `deploy` it then.
 */

/** Seed of every guardian PDA, followed by its 32-byte config hash. */
export const GUARDIAN_SEED = Buffer.from("guardian");
/** `CompiledMeta.index` naming the transaction's fee payer instead of a remaining account. */
export const PAYER_INDEX = 255;
/** Inner-instruction account flags. */
export const META_SIGNER = 1;
export const META_WRITABLE = 2;
/** Most inner instructions one intent may carry. */
export const MAX_GUARDIAN_INSTRUCTIONS = 16;
/**
 * The fee payer, as an intent names it: a role, not a key. The recovery key signs before anyone
 * knows which relayer will submit, and `maxPayerLamports` bounds what the payer can be charged.
 */
export const PAYER = "payer" as const;
export type Payer = typeof PAYER;

const DOMAIN_CONFIG = "nihilium-recovery-solana-guardian-config-v1";
const DOMAIN_INTENT = "nihilium-recovery-solana-guardian-intent-v1";
const DOMAIN_RESUME = "nihilium-recovery-solana-guardian-resume-v1";

function lengthPrefixed(bytes: Uint8Array): Buffer {
    const length = Buffer.alloc(4);
    length.writeUInt32LE(bytes.length);
    return Buffer.concat([length, Buffer.from(bytes)]);
}

function u32(value: number): Buffer {
    const out = Buffer.alloc(4);
    out.writeUInt32LE(value);
    return out;
}

function u64(value: number | bigint): Buffer {
    const out = Buffer.alloc(8);
    out.writeBigUInt64LE(BigInt(value));
    return out;
}

function i64(value: number | bigint): Buffer {
    const out = Buffer.alloc(8);
    out.writeBigInt64LE(BigInt(value));
    return out;
}

function sha256(bytes: Buffer): Buffer {
    return Buffer.from(nobleSha256(bytes));
}

/** `GuardianConfig`: what a guardian's address commits to. */
export interface SolanaGuardianConfig {
    /** The protected wallet (a Squads multisig, a Swig wallet), or `PublicKey.default` for unbound. */
    account: PublicKey;
    /** The recovery key's address (ed25519). */
    recoveryOwner: PublicKey;
    pauseAuthority: PublicKey;
    abortAuthority: PublicKey;
    /** At most `MAX_RESUME_MEMBERS` (8). */
    resumeMembers: PublicKey[];
    resumeThreshold: number;
    timelockSeconds: number | bigint;
    pauseCeilingSeconds: number | bigint;
    /** 32 bytes. Lets one wallet and key set have more than one guardian. */
    salt: Uint8Array;
}

export function guardianConfigHash(
    cluster: ClusterName,
    programId: PublicKey,
    config: SolanaGuardianConfig,
): Buffer {
    if (config.salt.length !== 32) throw new Error(`guardian salt must be 32 bytes, got ${config.salt.length}`);
    return sha256(
        Buffer.concat([
            lengthPrefixed(Buffer.from(DOMAIN_CONFIG)),
            clusterTag(cluster),
            programId.toBuffer(),
            config.account.toBuffer(),
            config.recoveryOwner.toBuffer(),
            config.pauseAuthority.toBuffer(),
            config.abortAuthority.toBuffer(),
            u32(config.resumeMembers.length),
            ...config.resumeMembers.map((m) => m.toBuffer()),
            Buffer.from([config.resumeThreshold]),
            u64(config.timelockSeconds),
            u64(config.pauseCeilingSeconds),
            Buffer.from(config.salt),
        ]),
    );
}

/** The guardian PDA for a config hash: the address the wallet registers. */
export function guardianAddress(programId: PublicKey, configHash: Uint8Array): [PublicKey, number] {
    return PublicKey.findProgramAddressSync([GUARDIAN_SEED, Buffer.from(configHash)], programId);
}

/** One account of one inner instruction, as the signature binds it. `null` is the fee payer. */
export interface ResolvedMeta {
    key: PublicKey | null;
    flags: number;
}

export interface ResolvedInstruction {
    programId: PublicKey;
    metas: ResolvedMeta[];
    data: Uint8Array;
}

export interface GuardianIntentFields {
    nonce: number | bigint;
    /** Unix seconds. */
    expiry: number | bigint;
    maxPayerLamports: number | bigint;
    instructions: ResolvedInstruction[];
}

export function guardianIntentDigest(
    cluster: ClusterName,
    programId: PublicKey,
    guardian: PublicKey,
    intent: GuardianIntentFields,
): Buffer {
    const parts: Buffer[] = [
        lengthPrefixed(Buffer.from(DOMAIN_INTENT)),
        clusterTag(cluster),
        programId.toBuffer(),
        guardian.toBuffer(),
        u64(intent.nonce),
        i64(intent.expiry),
        u64(intent.maxPayerLamports),
        u32(intent.instructions.length),
    ];
    for (const ix of intent.instructions) {
        parts.push(ix.programId.toBuffer(), u32(ix.metas.length));
        for (const meta of ix.metas) {
            parts.push(meta.key === null ? Buffer.from([1]) : Buffer.concat([Buffer.from([0]), meta.key.toBuffer()]));
            parts.push(Buffer.from([meta.flags]));
        }
        parts.push(lengthPrefixed(ix.data));
    }
    return sha256(Buffer.concat(parts));
}

export function guardianResumeDigest(
    cluster: ClusterName,
    programId: PublicKey,
    guardian: PublicKey,
    intentDigest: Uint8Array,
    attemptSeq: number | bigint,
): Buffer {
    return sha256(
        Buffer.concat([
            lengthPrefixed(Buffer.from(DOMAIN_RESUME)),
            clusterTag(cluster),
            programId.toBuffer(),
            guardian.toBuffer(),
            Buffer.from(intentDigest),
            u64(attemptSeq),
        ]),
    );
}

// --- Compiling an intent --------------------------------------------------------------------

/** An inner instruction as a wallet integration writes it: web3.js-shaped, plus `PAYER`. */
export interface GuardianInstructionInput {
    programId: PublicKey;
    keys: { pubkey: PublicKey | Payer; isSigner: boolean; isWritable: boolean }[];
    data: Uint8Array;
}

/** `CompiledMeta` / `CompiledInstruction` as the program takes them. */
export interface CompiledMeta {
    index: number;
    flags: number;
}
export interface CompiledInstruction {
    programIndex: number;
    accounts: CompiledMeta[];
    data: Uint8Array;
}

/** A remaining account the transaction must supply, with the privileges its uses need. */
export interface GuardianRemainingAccount {
    pubkey: PublicKey;
    isSigner: false;
    isWritable: boolean;
}

export interface CompiledGuardianIntent {
    /** The resolved form: what the digest covers. */
    resolved: ResolvedInstruction[];
    /** The compiled form: what `initiate` and `execute` take. */
    instructions: CompiledInstruction[];
    /** `remaining_accounts`, in index order. The same list at initiate and at execute. */
    remainingAccounts: GuardianRemainingAccount[];
}

/**
 * Compile inner instructions against one shared account list, and enforce the program's rules
 * here too, so an intent the program would refuse is never signed.
 *
 * Only the guardian and `PAYER` may be signers. The guardian signs by seeds inside `execute`, so
 * at the transaction level no remaining account is a signer.
 */
export function compileGuardianIntent(
    programId: PublicKey,
    guardian: PublicKey,
    inputs: GuardianInstructionInput[],
): CompiledGuardianIntent {
    if (inputs.length === 0) throw new Error("a guardian intent needs at least one instruction");
    if (inputs.length > MAX_GUARDIAN_INSTRUCTIONS) {
        throw new Error(`a guardian intent carries at most ${MAX_GUARDIAN_INSTRUCTIONS} instructions`);
    }
    const remaining: GuardianRemainingAccount[] = [];
    const indexOf = (key: PublicKey, writable: boolean): number => {
        let i = remaining.findIndex((r) => r.pubkey.equals(key));
        if (i === -1) {
            i = remaining.length;
            remaining.push({ pubkey: key, isSigner: false, isWritable: false });
        }
        if (writable) remaining[i]!.isWritable = true;
        if (i >= PAYER_INDEX) throw new Error("a guardian intent can reference at most 255 accounts");
        return i;
    };

    const resolved: ResolvedInstruction[] = [];
    const instructions: CompiledInstruction[] = [];
    for (const input of inputs) {
        if (input.programId.equals(programId)) throw new Error("a guardian may not call its own program");
        const programIndex = indexOf(input.programId, false);
        const metas: ResolvedMeta[] = [];
        const accounts: CompiledMeta[] = [];
        for (const key of input.keys) {
            const flags = (key.isSigner ? META_SIGNER : 0) | (key.isWritable ? META_WRITABLE : 0);
            if (key.pubkey === PAYER) {
                metas.push({ key: null, flags });
                accounts.push({ index: PAYER_INDEX, flags });
                continue;
            }
            if (key.isSigner && !key.pubkey.equals(guardian)) {
                throw new Error(
                    `only the guardian and the fee payer may sign an inner instruction; ${key.pubkey.toBase58()} cannot`,
                );
            }
            metas.push({ key: key.pubkey, flags });
            accounts.push({ index: indexOf(key.pubkey, key.isWritable), flags });
        }
        resolved.push({ programId: input.programId, metas, data: Uint8Array.from(input.data) });
        instructions.push({ programIndex, accounts, data: Uint8Array.from(input.data) });
    }
    return { resolved, instructions, remainingAccounts: remaining };
}

/** Re-resolve a compiled intent against its account list (for a relayer re-deriving the digest). */
export function resolveGuardianIntent(
    instructions: CompiledInstruction[],
    accounts: PublicKey[],
): ResolvedInstruction[] {
    const at = (i: number): PublicKey => {
        const key = accounts[i];
        if (key === undefined) throw new Error(`guardian intent index ${i} is past the ${accounts.length} accounts`);
        return key;
    };
    return instructions.map((ix) => ({
        programId: at(ix.programIndex),
        metas: ix.accounts.map((m) => ({ key: m.index === PAYER_INDEX ? null : at(m.index), flags: m.flags })),
        data: ix.data,
    }));
}

// --- Description: everything a user needs to check an address independently ----------------

export interface SolanaGuardianConfigJson {
    account: string;
    recoveryOwner: string;
    pauseAuthority: string;
    abortAuthority: string;
    resumeMembers: string[];
    resumeThreshold: number;
    timelockSeconds: string;
    pauseCeilingSeconds: string;
    /** 32 bytes, hex, no prefix. */
    salt: string;
}

/**
 * Every input and output of the derivation, so the address can be checked without this package:
 * sha256 over the documented preimage gives `configHash`, and `findProgramAddress(["guardian",
 * configHash], programId)` gives `address`.
 */
export interface SolanaGuardianDescription {
    version: 1;
    cluster: ClusterName;
    programId: string;
    config: SolanaGuardianConfigJson;
    /** hex, no prefix. */
    configHash: string;
    address: string;
    bump: number;
}

export function solanaGuardianConfigToJson(config: SolanaGuardianConfig): SolanaGuardianConfigJson {
    return {
        account: config.account.toBase58(),
        recoveryOwner: config.recoveryOwner.toBase58(),
        pauseAuthority: config.pauseAuthority.toBase58(),
        abortAuthority: config.abortAuthority.toBase58(),
        resumeMembers: config.resumeMembers.map((m) => m.toBase58()),
        resumeThreshold: config.resumeThreshold,
        timelockSeconds: BigInt(config.timelockSeconds).toString(),
        pauseCeilingSeconds: BigInt(config.pauseCeilingSeconds).toString(),
        salt: Buffer.from(config.salt).toString("hex"),
    };
}

export function solanaGuardianConfigFromJson(json: SolanaGuardianConfigJson): SolanaGuardianConfig {
    const salt = Buffer.from(json.salt, "hex");
    if (salt.length !== 32 || salt.toString("hex") !== json.salt.toLowerCase()) {
        throw new Error("guardian salt must be 32 bytes of hex");
    }
    return {
        account: new PublicKey(json.account),
        recoveryOwner: new PublicKey(json.recoveryOwner),
        pauseAuthority: new PublicKey(json.pauseAuthority),
        abortAuthority: new PublicKey(json.abortAuthority),
        resumeMembers: json.resumeMembers.map((m) => new PublicKey(m)),
        resumeThreshold: json.resumeThreshold,
        timelockSeconds: BigInt(json.timelockSeconds),
        pauseCeilingSeconds: BigInt(json.pauseCeilingSeconds),
        salt,
    };
}

export function describeSolanaGuardian(args: {
    cluster: ClusterName;
    programId: PublicKey;
    config: SolanaGuardianConfig;
}): SolanaGuardianDescription {
    const configHash = guardianConfigHash(args.cluster, args.programId, args.config);
    const [address, bump] = guardianAddress(args.programId, configHash);
    return {
        version: 1,
        cluster: args.cluster,
        programId: args.programId.toBase58(),
        config: solanaGuardianConfigToJson(args.config),
        configHash: configHash.toString("hex"),
        address: address.toBase58(),
        bump,
    };
}

/** Recompute a description from its own config. Throws, naming the first value that disagrees. */
export function verifySolanaGuardian(description: SolanaGuardianDescription): void {
    const again = describeSolanaGuardian({
        cluster: description.cluster,
        programId: new PublicKey(description.programId),
        config: solanaGuardianConfigFromJson(description.config),
    });
    for (const field of ["configHash", "address", "bump"] as const) {
        if (again[field] !== description[field]) {
            throw new Error(`guardian description ${field} does not follow from its config: ${description[field]} != ${again[field]}`);
        }
    }
}
