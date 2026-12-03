//! Counterfactual, graduated-veto recovery guardian for Solana smart wallets (spec §8).
//!
//! The Solana counterpart of `evm/src/RecoveryGuardian.sol`. A guardian is a PDA of this program,
//! `["guardian", config_hash]`, where `config_hash` commits to the protected wallet, the recovery
//! key, the pause and abort authorities, the resume quorum, the timelock, the pause ceiling and a
//! salt. The address is known before anything exists on chain, so a wallet (a Squads multisig, a
//! Swig wallet) can register it as an authority at setup time. Anyone holding the revealed config
//! can `deploy` it later.
//!
//! **What a guardian does.** The recovery key signs an intent: a list of inner instructions. After
//! the timelock, and unless the veto holders stop it, `execute` runs them with the guardian PDA as
//! a signer (`invoke_signed`). What that can achieve is exactly what the wallet granted the PDA,
//! for example membership of a Squads multisig, or a Swig role.
//!
//! **This is not the vault's confinement.** `nihilium-recovery-vault` never lets the recovery key
//! cause a CPI. A guardian exists to cause CPIs. The bound here is different: the guardian signs
//! only what the recovery key signed, only after the timelock, only when nobody with a veto
//! objected, only once (`spent`), and only with the authority the wallet itself granted.
//!
//! **Why there are no outcome checks, unlike EVM 2.0.0.** On EVM a call can "succeed" while the
//! wallet swallowed the failure (GUARDIAN-1). On Solana a failed CPI cannot be caught: it aborts
//! the whole transaction, `spent` included. Comparing whole accounts after the calls would instead
//! give anyone who still holds a wallet key a way to block recovery forever, by changing any byte
//! of a checked account (a Squads `transaction_index`, for one) between initiate and execute.
//!
//! **Signers.** An inner instruction may mark only two accounts as signers: the guardian PDA, and
//! the transaction's fee payer (`PAYER_INDEX`). The payer is bound as a role, not a key, because a
//! relayer submits and the recovery key cannot know it in advance. Some wallets need a funded
//! signer to pay rent (Squads' `rent_payer` must be system-owned, which the guardian is not), and
//! `max_payer_lamports`, inside the signed intent, bounds what the inner instructions may take from
//! the payer.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{AccountMeta, Instruction};
use anchor_lang::solana_program::program::invoke_signed;
use anchor_lang::solana_program::sysvar::instructions::ID as INSTRUCTIONS_SYSVAR_ID;
use gradual_veto::MAX_RESUME_MEMBERS;
use nihilium_recovery_common::guardian::{
    guardian_config_hash, guardian_intent_digest, guardian_resume_digest, ConfigFields,
    ResolvedInstruction, ResolvedMeta, META_SIGNER, META_WRITABLE,
};
use nihilium_recovery_common::quorum::{check_resume_signers, QuorumError};
use nihilium_recovery_common::verify::verify_detached;

declare_id!("6ekzwBXcK2raT935BLLc7HidWFuYdZNDA9Uf8dYAjR43");

/// Seed of every guardian PDA, followed by its config hash.
pub const GUARDIAN_SEED: &[u8] = b"guardian";
/// `CompiledMeta::index` naming the transaction's fee payer rather than a remaining account.
pub const PAYER_INDEX: u8 = u8::MAX;
/// Inner instructions per intent. A transaction could not carry many more anyway.
pub const MAX_INSTRUCTIONS: usize = 16;

#[program]
pub mod nihilium_recovery_guardian {
    use super::*;

    /// Create the guardian a config commits to. Permissionless, and idempotent.
    ///
    /// `config_hash` is passed alongside `config` only because the PDA seeds need it before the
    /// handler runs; the handler recomputes it and refuses a mismatch. Whoever deploys gets the
    /// identical guardian, so front-running a deploy achieves nothing. A deploy of a guardian that
    /// already exists returns without changing it.
    pub fn deploy(ctx: Context<Deploy>, config: GuardianConfig, config_hash: [u8; 32]) -> Result<()> {
        require!(config.hash() == config_hash, GuardianError::WrongConfig);
        let guardian = &mut ctx.accounts.guardian;
        if guardian.config_hash == config_hash {
            return Ok(());
        }
        config.validate()?;

        guardian.account = config.account;
        guardian.config_hash = config_hash;
        guardian.recovery_owner = config.recovery_owner;
        guardian.pause_authority = config.pause_authority;
        guardian.abort_authority = config.abort_authority;
        guardian.resume_members = config.resume_members.clone();
        guardian.resume_threshold = config.resume_threshold;
        guardian.timelock_seconds = config.timelock_seconds;
        guardian.pause_ceiling_seconds = config.pause_ceiling_seconds;
        guardian.salt = config.salt;
        guardian.nonce = 0;
        guardian.attempt_seq = 0;
        guardian.attempt = AttemptState::default();
        guardian.intent_digest = [0u8; 32];
        guardian.spent = false;
        guardian.bump = ctx.bumps.guardian;

        emit!(GuardianDeployed { account: config.account, guardian: guardian.key(), config_hash, config });
        Ok(())
    }

    /// Open an attempt. Permissionless to submit: the authority is the recovery key's detached
    /// ed25519 signature over the intent digest. `remaining_accounts` resolve the intent's account
    /// indices, so the signature binds keys, not positions.
    ///
    /// A matured (EXECUTABLE) attempt may be superseded by a fresh intent with the current nonce.
    /// That hands the recovery key nothing new, and it keeps a broken intent (one that can never
    /// execute) from blocking the guardian forever when the abort authority is unreachable.
    pub fn initiate<'info>(
        ctx: Context<'_, '_, 'info, 'info, Initiate<'info>>,
        intent: GuardianIntent,
        ed25519_index: u8,
    ) -> Result<()> {
        let guardian = &mut ctx.accounts.guardian;
        require!(!guardian.spent, GuardianError::Spent);
        let now = Clock::get()?.unix_timestamp;
        require!(intent.expiry > now, GuardianError::IntentExpired);
        require!(intent.nonce == guardian.nonce, GuardianError::WrongNonce);

        let projected = gradual_veto::project(&guardian.veto(), guardian.attempt.to_veto(), now);
        require!(
            matches!(
                projected.state,
                gradual_veto::State::None
                    | gradual_veto::State::Aborted
                    | gradual_veto::State::Executable
            ),
            GuardianError::AttemptInFlight
        );

        let resolved = resolve(&intent, ctx.remaining_accounts, &guardian.key())?;
        let digest = guardian_intent_digest(
            &crate::ID,
            &guardian.key(),
            intent.nonce,
            intent.expiry,
            intent.max_payer_lamports,
            &resolved,
        );
        verify_detached(
            &ctx.accounts.instructions.to_account_info(),
            ed25519_index,
            &[(guardian.recovery_owner, digest)],
        )?;

        let mut attempt = gradual_veto::Attempt::default();
        gradual_veto::start(&mut attempt, now);
        guardian.attempt = AttemptState::from_veto(attempt);
        guardian.intent_digest = digest;
        guardian.attempt_seq = guardian.attempt_seq.saturating_add(1);

        emit!(RecoveryInitiated {
            guardian: guardian.key(),
            intent_digest: digest,
            accounts: ctx.remaining_accounts.iter().map(|a| a.key()).collect(),
            intent,
        });
        Ok(())
    }

    /// INITIATED -> PAUSED, by the pause authority only.
    pub fn pause(ctx: Context<PauseOrAbort>) -> Result<()> {
        let guardian = &mut ctx.accounts.guardian;
        require_keys_eq!(
            ctx.accounts.authority.key(),
            guardian.pause_authority,
            GuardianError::NotPauseAuthority
        );
        apply(guardian, gradual_veto::pause)?;
        // A resume endorsement lifts exactly one pause: signatures from an earlier resume are
        // public and must not undo this one.
        guardian.attempt_seq = guardian.attempt_seq.saturating_add(1);
        emit!(RecoveryPaused { guardian: guardian.key(), intent_digest: guardian.intent_digest });
        Ok(())
    }

    /// PAUSED -> INITIATED, by a threshold of distinct resume-quorum members, whose detached
    /// signatures are in the ed25519 instruction at `ed25519_index`, in the order of `signers`.
    pub fn resume(ctx: Context<Resume>, signers: Vec<Pubkey>, ed25519_index: u8) -> Result<()> {
        let guardian = &mut ctx.accounts.guardian;
        check_resume_signers(&guardian.resume_members, guardian.resume_threshold, &signers)
            .map_err(|e| match e {
                QuorumError::BelowThreshold => GuardianError::BelowResumeThreshold,
                QuorumError::NotMember => GuardianError::NotResumeQuorum,
                QuorumError::Duplicate => GuardianError::DuplicateResumeSigner,
            })?;
        let digest = guardian_resume_digest(
            &crate::ID,
            &guardian.key(),
            &guardian.intent_digest,
            guardian.attempt_seq,
        );
        let expected: Vec<(Pubkey, [u8; 32])> = signers.iter().map(|s| (*s, digest)).collect();
        verify_detached(&ctx.accounts.instructions.to_account_info(), ed25519_index, &expected)?;

        apply(guardian, gradual_veto::resume)?;
        emit!(RecoveryResumed { guardian: guardian.key(), intent_digest: guardian.intent_digest });
        Ok(())
    }

    /// Any non-terminal -> ABORTED, by the abort authority only. Spends the nonce, so the aborted
    /// intent's public signature cannot reopen the attempt.
    pub fn abort(ctx: Context<PauseOrAbort>) -> Result<()> {
        let guardian = &mut ctx.accounts.guardian;
        require_keys_eq!(
            ctx.accounts.authority.key(),
            guardian.abort_authority,
            GuardianError::NotAbortAuthority
        );
        apply(guardian, gradual_veto::abort)?;
        guardian.nonce = guardian.nonce.saturating_add(1);
        emit!(RecoveryAborted { guardian: guardian.key(), intent_digest: guardian.intent_digest });
        Ok(())
    }

    /// EXECUTABLE -> EXECUTED: run the committed instructions, signed by the guardian. Single use.
    ///
    /// Permissionless to submit. The intent is re-supplied and must re-hash, against these
    /// `remaining_accounts`, to the digest the attempt was opened for. `spent` is written before
    /// the inner instructions run, and any failure among them reverts everything, so a guardian is
    /// never spent without its effect.
    pub fn execute<'info>(
        ctx: Context<'_, '_, 'info, 'info, Execute<'info>>,
        intent: GuardianIntent,
    ) -> Result<()> {
        let guardian = &mut ctx.accounts.guardian;
        require!(!guardian.spent, GuardianError::Spent);
        let guardian_key = guardian.key();

        let resolved = resolve(&intent, ctx.remaining_accounts, &guardian_key)?;
        let digest = guardian_intent_digest(
            &crate::ID,
            &guardian_key,
            intent.nonce,
            intent.expiry,
            intent.max_payer_lamports,
            &resolved,
        );
        require!(digest == guardian.intent_digest, GuardianError::UnknownIntent);

        apply(guardian, gradual_veto::execute)?;
        guardian.spent = true;
        guardian.nonce = guardian.nonce.saturating_add(1);
        // Persist before calling out, so nothing an inner instruction can observe sees the
        // guardian unspent.
        guardian.exit(&crate::ID)?;

        let config_hash = guardian.config_hash;
        let bump = [guardian.bump];
        let seeds: &[&[u8]] = &[GUARDIAN_SEED, &config_hash, &bump];

        let payer = ctx.accounts.payer.to_account_info();
        let payer_before = payer.lamports();
        let mut infos: Vec<AccountInfo<'info>> = Vec::with_capacity(ctx.remaining_accounts.len() + 2);
        infos.push(payer.clone());
        infos.push(guardian.to_account_info());
        infos.extend(ctx.remaining_accounts.iter().cloned());

        for ix in &resolved {
            let instruction = Instruction {
                program_id: ix.program_id,
                accounts: ix
                    .metas
                    .iter()
                    .map(|m| AccountMeta {
                        pubkey: m.key.unwrap_or_else(|| payer.key()),
                        is_signer: m.flags & META_SIGNER != 0,
                        is_writable: m.flags & META_WRITABLE != 0,
                    })
                    .collect(),
                data: ix.data.clone(),
            };
            invoke_signed(&instruction, &infos, &[seeds])?;
        }

        let spent_by_payer = payer_before.saturating_sub(payer.lamports());
        require!(spent_by_payer <= intent.max_payer_lamports, GuardianError::PayerOverspent);

        emit!(RecoveryExecuted { guardian: guardian_key, intent_digest: digest });
        Ok(())
    }

    /// Read-only: the state right now, with the clock projected forward (auto-resume included).
    /// For `simulateTransaction`; returns the `gradual_veto::State` ordinal.
    pub fn projected_state(ctx: Context<ProjectedState>) -> Result<u8> {
        let guardian = &ctx.accounts.guardian;
        let now = Clock::get()?.unix_timestamp;
        Ok(gradual_veto::project(&guardian.veto(), guardian.attempt.to_veto(), now).state.ordinal())
    }
}

/// Resolve a compiled intent against the accounts this transaction supplied, enforcing the signer
/// and target rules. Run at both `initiate` and `execute`, so an intent that could never execute
/// cannot be opened either.
fn resolve(
    intent: &GuardianIntent,
    remaining: &[AccountInfo],
    guardian: &Pubkey,
) -> Result<Vec<ResolvedInstruction>> {
    require!(!intent.instructions.is_empty(), GuardianError::EmptyIntent);
    require!(intent.instructions.len() <= MAX_INSTRUCTIONS, GuardianError::TooManyInstructions);

    let key_at = |index: u8| -> Result<Pubkey> {
        remaining
            .get(usize::from(index))
            .map(|a| a.key())
            .ok_or_else(|| error!(GuardianError::AccountIndexOutOfRange))
    };

    let mut out = Vec::with_capacity(intent.instructions.len());
    for ix in &intent.instructions {
        require!(ix.program_index != PAYER_INDEX, GuardianError::AccountIndexOutOfRange);
        let program_id = key_at(ix.program_index)?;
        // A guardian calling its own program could act on a guardian mid-execute. Nothing a
        // wallet needs, so it is refused outright.
        require_keys_neq!(program_id, crate::ID, GuardianError::SelfCall);

        let mut metas = Vec::with_capacity(ix.accounts.len());
        for meta in &ix.accounts {
            require!(meta.flags & !(META_SIGNER | META_WRITABLE) == 0, GuardianError::UnknownMetaFlags);
            let key = if meta.index == PAYER_INDEX { None } else { Some(key_at(meta.index)?) };
            if meta.flags & META_SIGNER != 0 {
                // Only the guardian (signing by seeds) and the fee payer (who signed the
                // transaction knowing `max_payer_lamports`) may sign an inner instruction.
                require!(
                    key.is_none() || key == Some(*guardian),
                    GuardianError::ForeignSigner
                );
            }
            metas.push(ResolvedMeta { key, flags: meta.flags });
        }
        out.push(ResolvedInstruction { program_id, metas, data: ix.data.clone() });
    }
    Ok(out)
}

/// Run one veto transition against the stored attempt.
fn apply(
    guardian: &mut Account<Guardian>,
    transition: fn(
        &gradual_veto::Config,
        &mut gradual_veto::Attempt,
        i64,
    ) -> core::result::Result<(), gradual_veto::VetoError>,
) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let config = guardian.veto();
    let mut attempt = guardian.attempt.to_veto();
    require!(attempt.state != gradual_veto::State::None, GuardianError::NoAttempt);
    transition(&config, &mut attempt, now).map_err(map_veto_error)?;
    guardian.attempt = AttemptState::from_veto(attempt);
    Ok(())
}

// --- Types ----------------------------------------------------------------------------------

/// The values a guardian's address commits to. One-to-one with `GuardianHashing.GuardianConfig`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct GuardianConfig {
    /// The protected wallet, or `Pubkey::default()` for an unbound guardian.
    pub account: Pubkey,
    /// The address of the recovery key (ed25519), derived by the identity ceremony.
    pub recovery_owner: Pubkey,
    pub pause_authority: Pubkey,
    pub abort_authority: Pubkey,
    pub resume_members: Vec<Pubkey>,
    pub resume_threshold: u8,
    pub timelock_seconds: u64,
    pub pause_ceiling_seconds: u64,
    pub salt: [u8; 32],
}

impl GuardianConfig {
    pub fn hash(&self) -> [u8; 32] {
        guardian_config_hash(
            &crate::ID,
            &ConfigFields {
                account: &self.account,
                recovery_owner: &self.recovery_owner,
                pause_authority: &self.pause_authority,
                abort_authority: &self.abort_authority,
                resume_members: &self.resume_members,
                resume_threshold: self.resume_threshold,
                timelock_seconds: self.timelock_seconds,
                pause_ceiling_seconds: self.pause_ceiling_seconds,
                salt: &self.salt,
            },
        )
    }

    fn veto(&self) -> gradual_veto::Config {
        gradual_veto::Config {
            pause_authority: self.pause_authority.to_bytes(),
            abort_authority: self.abort_authority.to_bytes(),
            resume_members: self.resume_members.iter().map(|m| m.to_bytes()).collect(),
            resume_threshold: self.resume_threshold,
            timelock_seconds: self.timelock_seconds,
            pause_ceiling_seconds: self.pause_ceiling_seconds,
        }
    }

    /// The veto rules `GradualVeto.validate` enforces, plus: the recovery key exists and holds no
    /// veto role (it would otherwise be able to wave its own attempt through).
    fn validate(&self) -> Result<()> {
        require_keys_neq!(self.recovery_owner, Pubkey::default(), GuardianError::ZeroRecoveryOwner);
        gradual_veto::validate(&self.veto()).map_err(map_veto_error)?;
        require!(
            self.recovery_owner != self.pause_authority
                && self.recovery_owner != self.abort_authority
                && !self.resume_members.contains(&self.recovery_owner),
            GuardianError::RecoveryOwnerHoldsVetoRole
        );
        Ok(())
    }
}

/// One account of one inner instruction: an index into `remaining_accounts`, or `PAYER_INDEX`,
/// and `META_SIGNER | META_WRITABLE` flags.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct CompiledMeta {
    pub index: u8,
    pub flags: u8,
}

/// One inner instruction, compiled against `remaining_accounts` so each key is carried once.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct CompiledInstruction {
    pub program_index: u8,
    pub accounts: Vec<CompiledMeta>,
    pub data: Vec<u8>,
}

/// What the recovery key signs, in compiled form. The digest covers the resolved form.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug, PartialEq, Eq)]
pub struct GuardianIntent {
    pub nonce: u64,
    /// Unix seconds after which this intent may no longer open an attempt. A matured attempt
    /// does not expire.
    pub expiry: i64,
    /// The most lamports the inner instructions may take from the transaction's fee payer.
    pub max_payer_lamports: u64,
    pub instructions: Vec<CompiledInstruction>,
}

/// One attempt's clock, as stored. `state` is the `gradual_veto::State` ordinal.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, Debug, Default)]
pub struct AttemptState {
    pub state: u8,
    pub accrued_seconds: u64,
    pub paused_seconds: u64,
    pub checkpoint_time: i64,
}

impl AttemptState {
    fn to_veto(self) -> gradual_veto::Attempt {
        gradual_veto::Attempt {
            state: gradual_veto::State::from_ordinal(self.state).unwrap_or(gradual_veto::State::None),
            accrued_seconds: self.accrued_seconds,
            paused_seconds: self.paused_seconds,
            checkpoint_time: self.checkpoint_time,
        }
    }

    fn from_veto(attempt: gradual_veto::Attempt) -> Self {
        Self {
            state: attempt.state.ordinal(),
            accrued_seconds: attempt.accrued_seconds,
            paused_seconds: attempt.paused_seconds,
            checkpoint_time: attempt.checkpoint_time,
        }
    }
}

/// A guardian's state account, at its own PDA.
///
/// `account` and `config_hash` come first so `getProgramAccounts` can find a wallet's guardians
/// with a memcmp at a fixed offset (8, after the discriminator). The config is stored, unlike on
/// EVM, because a transaction (1232 bytes) cannot carry it on every call.
#[account]
#[derive(InitSpace)]
pub struct Guardian {
    pub account: Pubkey,
    pub config_hash: [u8; 32],
    pub recovery_owner: Pubkey,
    pub pause_authority: Pubkey,
    pub abort_authority: Pubkey,
    #[max_len(MAX_RESUME_MEMBERS)]
    pub resume_members: Vec<Pubkey>,
    pub resume_threshold: u8,
    pub timelock_seconds: u64,
    pub pause_ceiling_seconds: u64,
    pub salt: [u8; 32],
    pub nonce: u64,
    /// Bumped on every `initiate` and every `pause`; folded into the resume digest.
    pub attempt_seq: u64,
    pub attempt: AttemptState,
    pub intent_digest: [u8; 32],
    pub spent: bool,
    pub bump: u8,
}

impl Guardian {
    fn veto(&self) -> gradual_veto::Config {
        gradual_veto::Config {
            pause_authority: self.pause_authority.to_bytes(),
            abort_authority: self.abort_authority.to_bytes(),
            resume_members: self.resume_members.iter().map(|m| m.to_bytes()).collect(),
            resume_threshold: self.resume_threshold,
            timelock_seconds: self.timelock_seconds,
            pause_ceiling_seconds: self.pause_ceiling_seconds,
        }
    }
}

// --- Accounts -------------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(config: GuardianConfig, config_hash: [u8; 32])]
pub struct Deploy<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(
        init_if_needed,
        payer = payer,
        space = 8 + Guardian::INIT_SPACE,
        seeds = [GUARDIAN_SEED, config_hash.as_ref()],
        bump,
    )]
    pub guardian: Account<'info, Guardian>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Initiate<'info> {
    #[account(mut, seeds = [GUARDIAN_SEED, guardian.config_hash.as_ref()], bump = guardian.bump)]
    pub guardian: Account<'info, Guardian>,
    /// CHECK: address-checked against the instructions sysvar.
    #[account(address = INSTRUCTIONS_SYSVAR_ID)]
    pub instructions: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct PauseOrAbort<'info> {
    #[account(mut, seeds = [GUARDIAN_SEED, guardian.config_hash.as_ref()], bump = guardian.bump)]
    pub guardian: Account<'info, Guardian>,
    pub authority: Signer<'info>,
}

#[derive(Accounts)]
pub struct Resume<'info> {
    #[account(mut, seeds = [GUARDIAN_SEED, guardian.config_hash.as_ref()], bump = guardian.bump)]
    pub guardian: Account<'info, Guardian>,
    /// CHECK: address-checked against the instructions sysvar.
    #[account(address = INSTRUCTIONS_SYSVAR_ID)]
    pub instructions: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct Execute<'info> {
    #[account(mut, seeds = [GUARDIAN_SEED, guardian.config_hash.as_ref()], bump = guardian.bump)]
    pub guardian: Account<'info, Guardian>,
    /// The transaction's fee payer, which `PAYER_INDEX` names. Whoever submits.
    #[account(mut)]
    pub payer: Signer<'info>,
}

#[derive(Accounts)]
pub struct ProjectedState<'info> {
    pub guardian: Account<'info, Guardian>,
}

// --- Events ---------------------------------------------------------------------------------

#[event]
pub struct GuardianDeployed {
    pub account: Pubkey,
    pub guardian: Pubkey,
    pub config_hash: [u8; 32],
    pub config: GuardianConfig,
}

/// Carries the whole intent and the accounts it resolves against, so a watcher sees exactly what
/// the guardian will sign.
#[event]
pub struct RecoveryInitiated {
    pub guardian: Pubkey,
    pub intent_digest: [u8; 32],
    pub accounts: Vec<Pubkey>,
    pub intent: GuardianIntent,
}

#[event]
pub struct RecoveryPaused {
    pub guardian: Pubkey,
    pub intent_digest: [u8; 32],
}

#[event]
pub struct RecoveryResumed {
    pub guardian: Pubkey,
    pub intent_digest: [u8; 32],
}

#[event]
pub struct RecoveryAborted {
    pub guardian: Pubkey,
    pub intent_digest: [u8; 32],
}

#[event]
pub struct RecoveryExecuted {
    pub guardian: Pubkey,
    pub intent_digest: [u8; 32],
}

// --- Errors ---------------------------------------------------------------------------------

fn map_veto_error(error: gradual_veto::VetoError) -> Error {
    use gradual_veto::VetoError as V;
    match error {
        V::NotInitiated => GuardianError::NotInitiated.into(),
        V::NotPaused => GuardianError::NotPaused.into(),
        V::NotExecutable => GuardianError::NotExecutable.into(),
        V::AlreadyTerminal => GuardianError::AlreadyTerminal.into(),
        V::PauseBudgetExhausted => GuardianError::PauseBudgetExhausted.into(),
        V::PauseAuthorityIsZero => GuardianError::PauseAuthorityIsZero.into(),
        V::AbortAuthorityIsZero => GuardianError::AbortAuthorityIsZero.into(),
        V::ResumeQuorumIsEmpty => GuardianError::ResumeQuorumIsEmpty.into(),
        V::ResumeThresholdIsZero => GuardianError::ResumeThresholdIsZero.into(),
        V::ResumeThresholdExceedsMembership => GuardianError::ResumeThresholdExceedsMembership.into(),
        V::TimelockIsZero => GuardianError::TimelockIsZero.into(),
        V::PauseCeilingIsZero => GuardianError::PauseCeilingIsZero.into(),
        V::PauseAndAbortHeldByOneParty => GuardianError::PauseAndAbortHeldByOneParty.into(),
        V::PauseAndResumeHeldByOneParty => GuardianError::PauseAndResumeHeldByOneParty.into(),
        V::ResumeAndAbortHeldByOneParty => GuardianError::ResumeAndAbortHeldByOneParty.into(),
        V::ResumeQuorumContainsZeroAddress => GuardianError::ResumeQuorumContainsZeroAddress.into(),
        V::ResumeQuorumContainsDuplicate => GuardianError::ResumeQuorumContainsDuplicate.into(),
        V::TooManyResumeMembers => GuardianError::TooManyResumeMembers.into(),
    }
}

/// Appended, never inserted: Anchor numbers error codes by position, and clients match on them.
#[error_code]
pub enum GuardianError {
    #[msg("the config does not hash to the guardian's commitment")]
    WrongConfig,
    #[msg("this guardian has already executed its one recovery")]
    Spent,
    #[msg("this intent has expired")]
    IntentExpired,
    #[msg("this intent is for a different nonce")]
    WrongNonce,
    #[msg("an intent needs at least one instruction")]
    EmptyIntent,
    #[msg("too many instructions in one intent")]
    TooManyInstructions,
    #[msg("an intent index points past the supplied accounts")]
    AccountIndexOutOfRange,
    #[msg("a guardian may not call its own program")]
    SelfCall,
    #[msg("an account meta has flags other than signer and writable")]
    UnknownMetaFlags,
    #[msg("only the guardian and the fee payer may sign an inner instruction")]
    ForeignSigner,
    #[msg("the inner instructions took more from the fee payer than the intent allows")]
    PayerOverspent,
    #[msg("a recovery attempt is already in flight")]
    AttemptInFlight,
    #[msg("this guardian has no recovery attempt")]
    NoAttempt,
    #[msg("this is not the intent the attempt was opened for")]
    UnknownIntent,
    #[msg("signer is not the pause authority")]
    NotPauseAuthority,
    #[msg("signer is not the abort authority")]
    NotAbortAuthority,
    #[msg("a named signer is not a member of the resume quorum")]
    NotResumeQuorum,
    #[msg("fewer distinct endorsements than the resume threshold")]
    BelowResumeThreshold,
    #[msg("a resume signer was named twice; plurality is counted over distinct members")]
    DuplicateResumeSigner,
    #[msg("the recovery owner cannot be the zero address")]
    ZeroRecoveryOwner,
    #[msg("the recovery owner cannot also hold a veto role")]
    RecoveryOwnerHoldsVetoRole,
    #[msg("pause is only legal from INITIATED")]
    NotInitiated,
    #[msg("resume is only legal from PAUSED")]
    NotPaused,
    #[msg("execute is only legal once the timelock has matured")]
    NotExecutable,
    #[msg("this recovery is already over")]
    AlreadyTerminal,
    #[msg("this attempt's pause budget (pauseCeilingSeconds) is spent")]
    PauseBudgetExhausted,
    #[msg("pauseAuthority is zero")]
    PauseAuthorityIsZero,
    #[msg("abortAuthority is zero")]
    AbortAuthorityIsZero,
    #[msg("resume quorum is empty")]
    ResumeQuorumIsEmpty,
    #[msg("resume threshold is zero")]
    ResumeThresholdIsZero,
    #[msg("resume threshold exceeds membership")]
    ResumeThresholdExceedsMembership,
    #[msg("timelockSeconds is zero")]
    TimelockIsZero,
    #[msg("pauseCeilingSeconds is zero, so no pause would ever be possible")]
    PauseCeilingIsZero,
    #[msg("pause and abort held by one party")]
    PauseAndAbortHeldByOneParty,
    #[msg("pause and resume held by one party")]
    PauseAndResumeHeldByOneParty,
    #[msg("resume and abort held by one party")]
    ResumeAndAbortHeldByOneParty,
    #[msg("resume quorum contains the zero address")]
    ResumeQuorumContainsZeroAddress,
    #[msg("resume quorum contains a duplicate")]
    ResumeQuorumContainsDuplicate,
    #[msg("resume quorum is larger than a resume transaction can carry")]
    TooManyResumeMembers,
}
