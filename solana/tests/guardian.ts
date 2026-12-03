import * as anchor from "@coral-xyz/anchor";
import {
    ComputeBudgetProgram, Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram,
    SYSVAR_INSTRUCTIONS_PUBKEY, Transaction, TransactionInstruction,
} from "@solana/web3.js";
import { assert, expect } from "chai";
import nacl from "tweetnacl";
import * as multisig from "@sqds/multisig";
import * as swig from "@swig-wallet/classic";
import { Actions, createEd25519AuthorityInfo } from "@swig-wallet/lib";
import { signAll } from "../bindings/ed25519";
import {
    PAYER, PAYER_INDEX, META_SIGNER, compileGuardianIntent, describeSolanaGuardian,
    guardianAddress, guardianConfigHash, guardianIntentDigest, guardianResumeDigest,
    type CompiledGuardianIntent, type GuardianInstructionInput, type SolanaGuardianConfig,
} from "../bindings/guardian";
import { ed25519ForgeryAcrossInstructions, SINGLE_SIGNATURE_MESSAGE_OFFSET } from "./ed25519-forgery";

/**
 * The counterfactual guardian against a local validator, including real Squads v4 and Swig
 * programs dumped from mainnet (`scripts/fetch-test-programs.sh`, loaded by
 * `scripts/test-validator.sh`).
 *
 * The generic cases use the SPL Memo program as the inner instruction: it fails unless every
 * account it is handed signed, which is exactly what proves the guardian PDA signs by seeds.
 *
 * Timelock and ceiling are seconds, since time has to actually pass on a validator; the clock
 * arithmetic itself is covered by the Rust differential replay in `crates/gradual-veto`.
 */

const TIMELOCK = 4;
const CEILING = 3;
const CLUSTER = "localnet" as const;
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");
const sleep = (seconds: number) => new Promise((r) => setTimeout(r, seconds * 1000 + 500));

describe("nihilium-recovery-guardian", () => {
    anchor.setProvider(anchor.AnchorProvider.env());
    const provider = anchor.getProvider() as anchor.AnchorProvider;
    const connection = provider.connection;
    // Untyped, as in vault.ts: the generated types exceed TypeScript's instantiation limit.
    const program = anchor.workspace.nihiliumRecoveryGuardian as any;
    const programId: PublicKey = program.programId;
    const payer = provider.wallet.publicKey;

    const airdrop = async (to: PublicKey, sol = 1) =>
        connection.confirmTransaction(await connection.requestAirdrop(to, sol * LAMPORTS_PER_SOL));

    const configArg = (c: SolanaGuardianConfig) => ({
        account: c.account,
        recoveryOwner: c.recoveryOwner,
        pauseAuthority: c.pauseAuthority,
        abortAuthority: c.abortAuthority,
        resumeMembers: c.resumeMembers,
        resumeThreshold: c.resumeThreshold,
        timelockSeconds: new anchor.BN(c.timelockSeconds.toString()),
        pauseCeilingSeconds: new anchor.BN(c.pauseCeilingSeconds.toString()),
        salt: Array.from(c.salt),
    });

    /** A guardian config and its address. Nothing on chain yet. */
    function freshGuardian(opts: { account?: PublicKey; timelock?: number; ceiling?: number } = {}) {
        const recovery = Keypair.generate();
        const pause = Keypair.generate();
        const abort = Keypair.generate();
        const members = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
        const config: SolanaGuardianConfig = {
            account: opts.account ?? Keypair.generate().publicKey,
            recoveryOwner: recovery.publicKey,
            pauseAuthority: pause.publicKey,
            abortAuthority: abort.publicKey,
            resumeMembers: members.map((m) => m.publicKey),
            resumeThreshold: 2,
            timelockSeconds: opts.timelock ?? TIMELOCK,
            pauseCeilingSeconds: opts.ceiling ?? CEILING,
            salt: nacl.randomBytes(32),
        };
        const hash = guardianConfigHash(CLUSTER, programId, config);
        const [guardian] = guardianAddress(programId, hash);
        return { recovery, pause, abort, members, config, hash, guardian };
    }
    type Ctx = ReturnType<typeof freshGuardian>;

    const deployIx = (ctx: Ctx, by: PublicKey = payer) =>
        program.methods.deploy(configArg(ctx.config), Array.from(ctx.hash))
            .accountsPartial({ payer: by, guardian: ctx.guardian, systemProgram: SystemProgram.programId })
            .instruction();

    const deploy = async (ctx: Ctx) => provider.sendAndConfirm(new Transaction().add(await deployIx(ctx)));

    interface Opened {
        compiled: CompiledGuardianIntent;
        arg: any;
        digest: Buffer;
    }

    function intentFor(
        ctx: Ctx,
        inputs: GuardianInstructionInput[],
        o: { nonce: number; maxPayerLamports?: number; expiry?: number },
    ): Opened {
        const compiled = compileGuardianIntent(programId, ctx.guardian, inputs);
        const expiry = o.expiry ?? Math.floor(Date.now() / 1000) + 3600;
        const maxPayerLamports = o.maxPayerLamports ?? 0;
        const digest = guardianIntentDigest(CLUSTER, programId, ctx.guardian, {
            nonce: o.nonce, expiry, maxPayerLamports, instructions: compiled.resolved,
        });
        const arg = {
            nonce: new anchor.BN(o.nonce),
            expiry: new anchor.BN(expiry),
            maxPayerLamports: new anchor.BN(maxPayerLamports),
            instructions: compiled.instructions.map((ix) => ({
                programIndex: ix.programIndex, accounts: ix.accounts, data: Buffer.from(ix.data),
            })),
        };
        return { compiled, arg, digest };
    }

    const initiateIx = (ctx: Ctx, opened: Opened) =>
        program.methods.initiate(opened.arg, 0)
            .accountsPartial({ guardian: ctx.guardian, instructions: SYSVAR_INSTRUCTIONS_PUBKEY })
            .remainingAccounts(opened.compiled.remainingAccounts)
            .instruction();

    /** Open a recovery: [ed25519, (deploy), initiate] in one transaction. */
    async function initiate(ctx: Ctx, opened: Opened, o: { deployFirst?: boolean } = {}) {
        const tx = new Transaction().add(signAll([ctx.recovery], opened.digest));
        if (o.deployFirst) tx.add(await deployIx(ctx));
        tx.add(await initiateIx(ctx, opened));
        return provider.sendAndConfirm(tx);
    }

    async function execute(ctx: Ctx, opened: Opened, accounts = opened.compiled.remainingAccounts) {
        const ix = await program.methods.execute(opened.arg)
            .accountsPartial({ guardian: ctx.guardian, payer })
            .remainingAccounts(accounts)
            .instruction();
        return provider.sendAndConfirm(
            new Transaction().add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }), ix),
        );
    }

    const fetchGuardian = (ctx: Ctx) => program.account.guardian.fetch(ctx.guardian);
    const memoBy = (ctx: Ctx, text = "recovered"): GuardianInstructionInput => ({
        programId: MEMO,
        keys: [{ pubkey: ctx.guardian, isSigner: true, isWritable: false }],
        data: Buffer.from(text),
    });

    async function expectError(promise: Promise<unknown>, pattern: RegExp) {
        try {
            await promise;
        } catch (e: any) {
            const text = `${e}\n${(e.logs ?? e.transactionLogs ?? []).join("\n")}`;
            expect(text).to.match(pattern);
            return;
        }
        assert.fail(`expected ${pattern}`);
    }

    // 0 = NONE, 1 = INITIATED, 2 = PAUSED, 3 = EXECUTABLE, 4 = EXECUTED, 5 = ABORTED

    describe("address and deployment", () => {
        it("is known before anything exists, and deploying lands exactly there", async () => {
            const ctx = freshGuardian();
            expect(await connection.getAccountInfo(ctx.guardian)).to.equal(null);
            const description = describeSolanaGuardian({ cluster: CLUSTER, programId, config: ctx.config });
            expect(description.address).to.equal(ctx.guardian.toBase58());

            await deploy(ctx);
            const g = await fetchGuardian(ctx);
            expect(Buffer.from(g.configHash).toString("hex")).to.equal(description.configHash);
            expect(g.account.toBase58()).to.equal(ctx.config.account.toBase58());
            expect(g.recoveryOwner.toBase58()).to.equal(ctx.config.recoveryOwner.toBase58());
            expect(g.bump).to.equal(description.bump);
            expect(g.spent).to.equal(false);
        });

        it("deploys idempotently, from anyone", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const stranger = Keypair.generate();
            await airdrop(stranger.publicKey);
            await provider.sendAndConfirm(new Transaction().add(await deployIx(ctx, stranger.publicKey)), [stranger]);
            expect((await fetchGuardian(ctx)).nonce.toNumber()).to.equal(0);
        });

        it("still deploys when someone funded the address first", async () => {
            // Anyone can send lamports to an address. A bare `create_account` would then fail and
            // the guardian could never be created; Anchor's init tops up and assigns instead.
            const ctx = freshGuardian();
            await provider.sendAndConfirm(new Transaction().add(
                SystemProgram.transfer({ fromPubkey: payer, toPubkey: ctx.guardian, lamports: 1_000_000 }),
            ));
            await deploy(ctx);
            expect((await fetchGuardian(ctx)).spent).to.equal(false);
        });

        it("refuses a config that does not hash to the seed", async () => {
            const ctx = freshGuardian();
            const other = freshGuardian();
            const ix = await program.methods.deploy(configArg(other.config), Array.from(ctx.hash))
                .accountsPartial({ payer, guardian: ctx.guardian, systemProgram: SystemProgram.programId })
                .instruction();
            await expectError(provider.sendAndConfirm(new Transaction().add(ix)), /WrongConfig/);
        });

        it("refuses a recovery key that also holds a veto role", async () => {
            const ctx = freshGuardian();
            const config = { ...ctx.config, pauseAuthority: ctx.config.recoveryOwner };
            const hash = guardianConfigHash(CLUSTER, programId, config);
            const [guardian] = guardianAddress(programId, hash);
            await expectError(deploy({ ...ctx, config, hash, guardian }), /RecoveryOwnerHoldsVetoRole/);
        });
    });

    describe("recovery lifecycle", () => {
        it("deploys and opens in one transaction, waits out the timelock, signs as the guardian, once", async () => {
            const ctx = freshGuardian();
            const opened = intentFor(ctx, [memoBy(ctx)], { nonce: 0 });
            await initiate(ctx, opened, { deployFirst: true });
            expect((await fetchGuardian(ctx)).attempt.state).to.equal(1);

            await expectError(execute(ctx, opened), /NotExecutable/);
            await sleep(TIMELOCK);
            await execute(ctx, opened);

            const g = await fetchGuardian(ctx);
            expect(g.spent).to.equal(true);
            expect(g.attempt.state).to.equal(4);

            const again = intentFor(ctx, [memoBy(ctx, "again")], { nonce: g.nonce.toNumber() });
            await expectError(initiate(ctx, again), /Spent/);
            await expectError(execute(ctx, opened), /Spent/);
        });

        it("a pause holds the clock until a quorum of distinct members resumes", async () => {
            const ctx = freshGuardian({ timelock: TIMELOCK, ceiling: 30 });
            await deploy(ctx);
            const opened = intentFor(ctx, [memoBy(ctx)], { nonce: 0 });
            await initiate(ctx, opened);

            await program.methods.pause()
                .accountsPartial({ guardian: ctx.guardian, authority: ctx.pause.publicKey })
                .signers([ctx.pause]).rpc();
            await sleep(TIMELOCK);
            await expectError(execute(ctx, opened), /NotExecutable/);

            const g = await fetchGuardian(ctx);
            const digest = guardianResumeDigest(CLUSTER, programId, ctx.guardian, opened.digest, g.attemptSeq.toNumber());
            const [m1, m2] = ctx.members;
            // A repeated member is not two endorsements.
            await expectError(
                program.methods.resume([m1!.publicKey, m1!.publicKey], 0)
                    .accountsPartial({ guardian: ctx.guardian, instructions: SYSVAR_INSTRUCTIONS_PUBKEY })
                    .preInstructions([signAll([m1!, m1!], digest)]).rpc(),
                /DuplicateResumeSigner/,
            );
            await program.methods.resume([m1!.publicKey, m2!.publicKey], 0)
                .accountsPartial({ guardian: ctx.guardian, instructions: SYSVAR_INSTRUCTIONS_PUBKEY })
                .preInstructions([signAll([m1!, m2!], digest)]).rpc();
            await sleep(TIMELOCK);
            await execute(ctx, opened);
            expect((await fetchGuardian(ctx)).spent).to.equal(true);
        });

        it("only the pause authority pauses and only the abort authority aborts", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            await initiate(ctx, intentFor(ctx, [memoBy(ctx)], { nonce: 0 }));
            const stranger = Keypair.generate();
            await expectError(
                program.methods.pause().accountsPartial({ guardian: ctx.guardian, authority: stranger.publicKey })
                    .signers([stranger]).rpc(),
                /NotPauseAuthority/,
            );
            await expectError(
                program.methods.abort().accountsPartial({ guardian: ctx.guardian, authority: ctx.pause.publicKey })
                    .signers([ctx.pause]).rpc(),
                /NotAbortAuthority/,
            );
        });

        it("an abort spends the nonce, so the aborted intent cannot reopen", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const opened = intentFor(ctx, [memoBy(ctx)], { nonce: 0 });
            await initiate(ctx, opened);
            await program.methods.abort()
                .accountsPartial({ guardian: ctx.guardian, authority: ctx.abort.publicKey })
                .signers([ctx.abort]).rpc();
            const g = await fetchGuardian(ctx);
            expect(g.attempt.state).to.equal(5);
            expect(g.nonce.toNumber()).to.equal(1);
            await expectError(initiate(ctx, opened), /WrongNonce/);
            await sleep(TIMELOCK);
            await expectError(execute(ctx, opened), /NotExecutable/);
        });

        it("a matured attempt can be superseded, and the superseded intent no longer executes", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const first = intentFor(ctx, [memoBy(ctx, "first")], { nonce: 0 });
            await initiate(ctx, first);
            // In flight: no second attempt.
            const second = intentFor(ctx, [memoBy(ctx, "second")], { nonce: 0 });
            await expectError(initiate(ctx, second), /AttemptInFlight/);

            await sleep(TIMELOCK);
            await initiate(ctx, second);
            await expectError(execute(ctx, first), /UnknownIntent/);
            await expectError(execute(ctx, second), /NotExecutable/);
        });

        it("a failing inner instruction reverts everything, and the guardian stays unspent", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            // Memo fails when any account it is given did not sign.
            const failing: GuardianInstructionInput = {
                programId: MEMO,
                keys: [{ pubkey: Keypair.generate().publicKey, isSigner: false, isWritable: false }],
                data: Buffer.from("nobody signed"),
            };
            const opened = intentFor(ctx, [failing], { nonce: 0 });
            await initiate(ctx, opened);
            await sleep(TIMELOCK);
            await expectError(execute(ctx, opened), /Missing required signature|failed/i);
            const g = await fetchGuardian(ctx);
            expect(g.spent).to.equal(false);
            expect(g.attempt.state).to.equal(1); // stored state is pre-projection; it projects as EXECUTABLE
        });

        it("refuses execute against different accounts than the intent was signed over", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const opened = intentFor(ctx, [memoBy(ctx)], { nonce: 0 });
            await initiate(ctx, opened);
            await sleep(TIMELOCK);
            const swapped = [...opened.compiled.remainingAccounts];
            swapped[0] = { pubkey: Keypair.generate().publicKey, isSigner: false, isWritable: false };
            await expectError(execute(ctx, opened, swapped), /UnknownIntent|failed/);
        });
    });

    describe("what an intent may sign", () => {
        /** A compiled intent built by hand, past the client checks, to test the program's. */
        function rawIntent(ctx: Ctx, accounts: PublicKey[], ix: { programIndex: number; metas: { index: number; flags: number }[] }) {
            const arg = {
                nonce: new anchor.BN(0),
                expiry: new anchor.BN(Math.floor(Date.now() / 1000) + 3600),
                maxPayerLamports: new anchor.BN(0),
                instructions: [{ programIndex: ix.programIndex, accounts: ix.metas, data: Buffer.from("x") }],
            };
            return {
                arg,
                remaining: accounts.map((pubkey) => ({ pubkey, isSigner: false, isWritable: false })),
            };
        }

        async function initiateRaw(ctx: Ctx, raw: ReturnType<typeof rawIntent>) {
            const tx = new Transaction()
                .add(signAll([ctx.recovery], Buffer.alloc(32, 1)))
                .add(await program.methods.initiate(raw.arg, 0)
                    .accountsPartial({ guardian: ctx.guardian, instructions: SYSVAR_INSTRUCTIONS_PUBKEY })
                    .remainingAccounts(raw.remaining).instruction());
            return provider.sendAndConfirm(tx);
        }

        it("refuses a signer other than the guardian or the fee payer", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const victim = Keypair.generate().publicKey;
            await expectError(
                initiateRaw(ctx, rawIntent(ctx, [MEMO, victim], { programIndex: 0, metas: [{ index: 1, flags: META_SIGNER }] })),
                /ForeignSigner/,
            );
            // The client refuses to compile it in the first place.
            expect(() => compileGuardianIntent(programId, ctx.guardian, [{
                programId: MEMO, keys: [{ pubkey: victim, isSigner: true, isWritable: false }], data: Buffer.from("x"),
            }])).to.throw(/only the guardian and the fee payer/);
        });

        it("refuses a call into the guardian program itself", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            await expectError(
                initiateRaw(ctx, rawIntent(ctx, [programId], { programIndex: 0, metas: [] })),
                /SelfCall/,
            );
        });

        it("refuses the payer index as a program", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            await expectError(
                initiateRaw(ctx, rawIntent(ctx, [MEMO], { programIndex: PAYER_INDEX, metas: [] })),
                /AccountIndexOutOfRange/,
            );
        });

        it("holds the fee payer to the signed lamport cap", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const sink = Keypair.generate().publicKey;
            await airdrop(sink); // rent-exempt destination
            const take = (lamports: number): GuardianInstructionInput => {
                const ix = SystemProgram.transfer({ fromPubkey: payer, toPubkey: sink, lamports });
                return {
                    programId: ix.programId,
                    keys: ix.keys.map((k) => ({ ...k, pubkey: k.pubkey.equals(payer) ? PAYER : k.pubkey })),
                    data: ix.data,
                };
            };
            const greedy = intentFor(ctx, [memoBy(ctx), take(2_000_000)], { nonce: 0, maxPayerLamports: 1_000_000 });
            await initiate(ctx, greedy);
            await sleep(TIMELOCK);
            await expectError(execute(ctx, greedy), /PayerOverspent/);
            expect((await fetchGuardian(ctx)).spent).to.equal(false);

            // Within the cap the same shape executes. (Superseding the matured, broken attempt.)
            const fair = intentFor(ctx, [memoBy(ctx), take(1_000_000)], { nonce: 0, maxPayerLamports: 1_000_000 });
            await initiate(ctx, fair);
            await sleep(TIMELOCK);
            const before = await connection.getBalance(sink);
            await execute(ctx, fair);
            expect((await connection.getBalance(sink)) - before).to.equal(1_000_000);
        });

        it("refuses an ed25519 signature that points at another instruction's message", async () => {
            const ctx = freshGuardian();
            await deploy(ctx);
            const opened = intentFor(ctx, [memoBy(ctx)], { nonce: 0 });
            const unrelated = Buffer.alloc(32, 0x5a);
            const carrier = signAll([ctx.recovery], unrelated);
            const forged = ed25519ForgeryAcrossInstructions({
                publicKey: ctx.recovery.publicKey.toBytes(),
                signature: nacl.sign.detached(unrelated, ctx.recovery.secretKey),
                decoyMessage: opened.digest,
                messageInstructionIndex: 1,
                messageOffset: SINGLE_SIGNATURE_MESSAGE_OFFSET,
            });
            const tx = new Transaction().add(forged, carrier, await initiateIx(ctx, opened));
            await expectError(provider.sendAndConfirm(tx), /ForeignInstructionReference/);
            expect((await fetchGuardian(ctx)).attempt.state).to.equal(0);
        });
    });

    /** Replace a placeholder key with `PAYER` in a third-party instruction. */
    function withPayer(ix: TransactionInstruction, placeholder: PublicKey): GuardianInstructionInput {
        return {
            programId: ix.programId,
            keys: ix.keys.map((k) => ({ ...k, pubkey: k.pubkey.equals(placeholder) ? PAYER : k.pubkey })),
            data: ix.data,
        };
    }

    describe("on a real Squads v4 multisig, guardian as a member", () => {
        it("rotates the multisig's members in one execute", async () => {
            const owner = Keypair.generate();
            const newOwner = Keypair.generate().publicKey;
            const createKey = Keypair.generate();
            const [multisigPda] = multisig.getMultisigPda({ createKey: createKey.publicKey });
            const ctx = freshGuardian({ account: multisigPda });

            // Setup, as a user would do it: an ordinary autonomous multisig with the guardian's
            // (not yet deployed) address as a full member. Threshold 1, no time lock.
            const [programConfigPda] = multisig.getProgramConfigPda({});
            const programConfig = await multisig.accounts.ProgramConfig.fromAccountAddress(connection, programConfigPda);
            await provider.sendAndConfirm(new Transaction().add(multisig.instructions.multisigCreateV2({
                treasury: programConfig.treasury,
                creator: payer,
                multisigPda,
                configAuthority: null,
                threshold: 1,
                members: [
                    { key: owner.publicKey, permissions: multisig.types.Permissions.all() },
                    { key: ctx.guardian, permissions: multisig.types.Permissions.all() },
                ],
                timeLock: 0,
                createKey: createKey.publicKey,
                rentCollector: null,
            })), [createKey]);
            expect(await connection.getAccountInfo(ctx.guardian)).to.equal(null);

            // The recovery: one config transaction, proposed, approved and executed by the guardian.
            const ms = await multisig.accounts.Multisig.fromAccountAddress(connection, multisigPda);
            const index = BigInt(ms.transactionIndex.toString()) + 1n;
            const placeholder = Keypair.generate().publicKey;
            const inputs = [
                multisig.instructions.configTransactionCreate({
                    multisigPda, transactionIndex: index, creator: ctx.guardian, rentPayer: placeholder,
                    actions: [
                        { __kind: "AddMember", newMember: { key: newOwner, permissions: multisig.types.Permissions.all() } },
                        { __kind: "RemoveMember", oldMember: owner.publicKey },
                    ],
                }),
                multisig.instructions.proposalCreate({ multisigPda, creator: ctx.guardian, rentPayer: placeholder, transactionIndex: index }),
                multisig.instructions.proposalApprove({ multisigPda, transactionIndex: index, member: ctx.guardian }),
                multisig.instructions.configTransactionExecute({ multisigPda, transactionIndex: index, member: ctx.guardian, rentPayer: placeholder }),
            ].map((ix) => withPayer(ix, placeholder));

            const opened = intentFor(ctx, inputs, { nonce: 0, maxPayerLamports: 50_000_000 });
            await initiate(ctx, opened, { deployFirst: true });
            await sleep(TIMELOCK);
            await execute(ctx, opened);

            const after = await multisig.accounts.Multisig.fromAccountAddress(connection, multisigPda);
            const keys = after.members.map((m) => m.key.toBase58());
            expect(keys).to.include(newOwner.toBase58());
            expect(keys).to.not.include(owner.publicKey.toBase58());
            expect(keys).to.include(ctx.guardian.toBase58());
            expect((await fetchGuardian(ctx)).spent).to.equal(true);
        });
    });

    describe("on a real Swig wallet, guardian as a role", () => {
        it("adds the new owner and removes the old root in one execute", async function () {
            const owner = Keypair.generate();
            await airdrop(owner.publicKey);
            const newOwner = Keypair.generate().publicKey;
            const id = nacl.randomBytes(32);
            const swigAddress = swig.findSwigPda(id);
            const ctx = freshGuardian({ account: swigAddress });

            // Setup: a wallet whose root is the owner, plus the guardian address as a role that may
            // manage authorities.
            try {
                await provider.sendAndConfirm(new Transaction().add(await swig.getCreateSwigInstruction({
                    payer, id, actions: Actions.set().all().get(), authorityInfo: createEd25519AuthorityInfo(owner.publicKey),
                })));
            } catch (e: any) {
                // Mainnet Swig is built for SBPFv3, which an Agave 2.x test validator cannot load.
                // Skipped visibly rather than passed: run the suite under an Agave 4.x validator.
                if (/Program is not deployed|Unsupported program id/.test(`${e}\n${(e.logs ?? []).join("\n")}`)) {
                    console.log("      (skipped: this validator cannot load the SBPFv3 Swig binary; use Agave >= 4)");
                    this.skip();
                }
                throw e;
            }
            let wallet = await swig.fetchSwig(connection, swigAddress);
            const rootRole = wallet.findRolesByEd25519SignerPk(owner.publicKey)[0]!;
            await provider.sendAndConfirm(new Transaction().add(...await swig.getAddAuthorityInstructions(
                wallet, rootRole.id, createEd25519AuthorityInfo(ctx.guardian), Actions.set().manageAuthority().get(),
                { payer },
            )), [owner]);
            wallet = await swig.fetchSwig(connection, swigAddress);
            const guardianRole = wallet.findRolesByEd25519SignerPk(ctx.guardian)[0]!;

            const placeholder = Keypair.generate().publicKey;
            const add = await swig.getAddAuthorityInstructions(
                wallet, guardianRole.id, createEd25519AuthorityInfo(newOwner), Actions.set().all().get(),
                { payer: placeholder },
            );
            const remove = await swig.getRemoveAuthorityInstructions(wallet, guardianRole.id, rootRole.id, { payer: placeholder });
            const inputs = [...add, ...remove].map((ix) => withPayer(ix, placeholder));

            const opened = intentFor(ctx, inputs, { nonce: 0, maxPayerLamports: 50_000_000 });
            await initiate(ctx, opened, { deployFirst: true });
            await sleep(TIMELOCK);
            await execute(ctx, opened);

            wallet = await swig.fetchSwig(connection, swigAddress);
            expect(wallet.findRolesByEd25519SignerPk(newOwner)).to.have.length(1);
            expect(wallet.findRolesByEd25519SignerPk(owner.publicKey)).to.have.length(0);
            expect((await fetchGuardian(ctx)).spent).to.equal(true);
        });
    });
});
