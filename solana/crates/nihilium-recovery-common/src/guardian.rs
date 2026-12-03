//! What a counterfactual guardian commits to and what its signatures cover.
//!
//! The Solana counterpart of `evm/src/GuardianHashing.sol`. A guardian is a PDA of the guardian
//! program, seeded by the hash of its whole configuration, so its address is known (and can be
//! registered with a wallet) before anything exists on chain, and anyone holding the revealed
//! configuration can create it later.
//!
//! Same discipline as [`crate::digest`]: every field is fixed-width or length-prefixed, each
//! digest has its own length-prefixed domain, and [`CLUSTER_TAG`] separates deployments.

use crate::cluster::CLUSTER_TAG;
use anchor_lang::prelude::*;
use anchor_lang::solana_program::hash::hashv;

/// Domain of the configuration commitment that seeds the guardian's address.
pub const DOMAIN_GUARDIAN_CONFIG: &[u8] = b"nihilium-recovery-solana-guardian-config-v1";
/// Domain of the signature that opens a guardian recovery.
pub const DOMAIN_GUARDIAN_INTENT: &[u8] = b"nihilium-recovery-solana-guardian-intent-v1";
/// Domain of a resume-quorum member's endorsement on a guardian.
pub const DOMAIN_GUARDIAN_RESUME: &[u8] = b"nihilium-recovery-solana-guardian-resume-v1";

/// `ResolvedMeta::flags` bit: the account signs the inner instruction.
pub const META_SIGNER: u8 = 1;
/// `ResolvedMeta::flags` bit: the inner instruction may write the account.
pub const META_WRITABLE: u8 = 2;

fn put_length_prefixed(out: &mut Vec<u8>, value: &[u8]) {
    out.extend_from_slice(&(value.len() as u32).to_le_bytes());
    out.extend_from_slice(value);
}

/// The values a guardian's address commits to. One-to-one with `GuardianHashing.GuardianConfig`,
/// in Solana's types.
pub struct ConfigFields<'a> {
    /// The protected wallet. `Pubkey::default()` leaves the guardian unbound: a wallet whose own
    /// address depends on its authorities cannot be named before the guardian is.
    pub account: &'a Pubkey,
    pub recovery_owner: &'a Pubkey,
    pub pause_authority: &'a Pubkey,
    pub abort_authority: &'a Pubkey,
    pub resume_members: &'a [Pubkey],
    pub resume_threshold: u8,
    pub timelock_seconds: u64,
    pub pause_ceiling_seconds: u64,
    pub salt: &'a [u8; 32],
}

/// The commitment the guardian PDA is seeded with: `["guardian", config_hash]`.
///
/// The program id is folded in even though the PDA already depends on it, so the hash alone names
/// one guardian program, as the EVM hash is read together with its factory.
pub fn guardian_config_hash(program_id: &Pubkey, c: &ConfigFields) -> [u8; 32] {
    let mut buf = Vec::with_capacity(512);
    put_length_prefixed(&mut buf, DOMAIN_GUARDIAN_CONFIG);
    buf.extend_from_slice(&CLUSTER_TAG);
    buf.extend_from_slice(program_id.as_ref());
    buf.extend_from_slice(c.account.as_ref());
    buf.extend_from_slice(c.recovery_owner.as_ref());
    buf.extend_from_slice(c.pause_authority.as_ref());
    buf.extend_from_slice(c.abort_authority.as_ref());
    buf.extend_from_slice(&(c.resume_members.len() as u32).to_le_bytes());
    for member in c.resume_members {
        buf.extend_from_slice(member.as_ref());
    }
    buf.push(c.resume_threshold);
    buf.extend_from_slice(&c.timelock_seconds.to_le_bytes());
    buf.extend_from_slice(&c.pause_ceiling_seconds.to_le_bytes());
    buf.extend_from_slice(c.salt);
    hashv(&[&buf]).to_bytes()
}

/// One account of one inner instruction, as the signature binds it: the pubkey, never a position
/// in the transaction. `None` is the transaction's fee payer, which the recovery key cannot know
/// when it signs (a relayer submits), so it is bound as a role, not a key.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct ResolvedMeta {
    pub key: Option<Pubkey>,
    pub flags: u8,
}

/// One inner instruction the guardian will sign, with every account resolved.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ResolvedInstruction {
    pub program_id: Pubkey,
    pub metas: Vec<ResolvedMeta>,
    pub data: Vec<u8>,
}

/// What the recovery key signs to open a guardian recovery.
///
/// `max_payer_lamports` bounds what the inner instructions may take from the fee payer, so a
/// relayer can see in the signed intent how much it is agreeing to pay, and the program enforces
/// it.
pub fn guardian_intent_digest(
    program_id: &Pubkey,
    guardian: &Pubkey,
    nonce: u64,
    expiry: i64,
    max_payer_lamports: u64,
    instructions: &[ResolvedInstruction],
) -> [u8; 32] {
    let mut buf = Vec::with_capacity(1024);
    put_length_prefixed(&mut buf, DOMAIN_GUARDIAN_INTENT);
    buf.extend_from_slice(&CLUSTER_TAG);
    buf.extend_from_slice(program_id.as_ref());
    buf.extend_from_slice(guardian.as_ref());
    buf.extend_from_slice(&nonce.to_le_bytes());
    buf.extend_from_slice(&expiry.to_le_bytes());
    buf.extend_from_slice(&max_payer_lamports.to_le_bytes());
    buf.extend_from_slice(&(instructions.len() as u32).to_le_bytes());
    for ix in instructions {
        buf.extend_from_slice(ix.program_id.as_ref());
        buf.extend_from_slice(&(ix.metas.len() as u32).to_le_bytes());
        for meta in &ix.metas {
            match meta.key {
                Some(key) => {
                    buf.push(0);
                    buf.extend_from_slice(key.as_ref());
                }
                None => buf.push(1),
            }
            buf.push(meta.flags);
        }
        put_length_prefixed(&mut buf, &ix.data);
    }
    hashv(&[&buf]).to_bytes()
}

/// What a resume-quorum member signs to lift one pause of one guardian attempt.
pub fn guardian_resume_digest(
    program_id: &Pubkey,
    guardian: &Pubkey,
    intent_digest: &[u8; 32],
    attempt_seq: u64,
) -> [u8; 32] {
    let mut buf = Vec::with_capacity(160);
    put_length_prefixed(&mut buf, DOMAIN_GUARDIAN_RESUME);
    buf.extend_from_slice(&CLUSTER_TAG);
    buf.extend_from_slice(program_id.as_ref());
    buf.extend_from_slice(guardian.as_ref());
    buf.extend_from_slice(intent_digest);
    buf.extend_from_slice(&attempt_seq.to_le_bytes());
    hashv(&[&buf]).to_bytes()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::digest::{intent_digest, resume_digest};

    fn key(b: u8) -> Pubkey {
        Pubkey::new_from_array([b; 32])
    }

    fn fields<'a>(members: &'a [Pubkey], salt: &'a [u8; 32], keys: &'a [Pubkey; 4]) -> ConfigFields<'a> {
        ConfigFields {
            account: &keys[0],
            recovery_owner: &keys[1],
            pause_authority: &keys[2],
            abort_authority: &keys[3],
            resume_members: members,
            resume_threshold: 2,
            timelock_seconds: 100,
            pause_ceiling_seconds: 50,
            salt,
        }
    }

    #[test]
    fn every_config_field_moves_the_hash() {
        let keys = [key(1), key(2), key(3), key(4)];
        let members = [key(5), key(6), key(7)];
        let salt = [0u8; 32];
        let base = guardian_config_hash(&key(9), &fields(&members, &salt, &keys));

        let other_keys = |i: usize| {
            let mut k = keys;
            k[i] = key(0xEE);
            k
        };
        let other_salt = [1u8; 32];
        let fewer = [key(5), key(6)];
        let variants: Vec<(&str, [u8; 32])> = vec![
            ("program", guardian_config_hash(&key(8), &fields(&members, &salt, &keys))),
            ("account", guardian_config_hash(&key(9), &fields(&members, &salt, &other_keys(0)))),
            ("recovery owner", guardian_config_hash(&key(9), &fields(&members, &salt, &other_keys(1)))),
            ("pause", guardian_config_hash(&key(9), &fields(&members, &salt, &other_keys(2)))),
            ("abort", guardian_config_hash(&key(9), &fields(&members, &salt, &other_keys(3)))),
            ("members", guardian_config_hash(&key(9), &fields(&fewer, &salt, &keys))),
            ("threshold", guardian_config_hash(&key(9), &ConfigFields { resume_threshold: 1, ..fields(&members, &salt, &keys) })),
            ("timelock", guardian_config_hash(&key(9), &ConfigFields { timelock_seconds: 101, ..fields(&members, &salt, &keys) })),
            ("ceiling", guardian_config_hash(&key(9), &ConfigFields { pause_ceiling_seconds: 51, ..fields(&members, &salt, &keys) })),
            ("salt", guardian_config_hash(&key(9), &fields(&members, &other_salt, &keys))),
        ];
        for (field, hash) in variants {
            assert_ne!(base, hash, "{field} does not affect the config hash");
        }
    }

    fn ix(data: &[u8], metas: Vec<ResolvedMeta>) -> ResolvedInstruction {
        ResolvedInstruction { program_id: key(0x50), metas, data: data.to_vec() }
    }

    fn meta(k: Option<u8>, flags: u8) -> ResolvedMeta {
        ResolvedMeta { key: k.map(key), flags }
    }

    #[test]
    fn every_intent_part_moves_the_digest() {
        let ixs = vec![ix(b"abc", vec![meta(Some(1), META_WRITABLE), meta(None, META_SIGNER)])];
        let base = guardian_intent_digest(&key(9), &key(8), 0, 100, 5000, &ixs);
        let variants: Vec<(&str, [u8; 32])> = vec![
            ("program", guardian_intent_digest(&key(7), &key(8), 0, 100, 5000, &ixs)),
            ("guardian", guardian_intent_digest(&key(9), &key(7), 0, 100, 5000, &ixs)),
            ("nonce", guardian_intent_digest(&key(9), &key(8), 1, 100, 5000, &ixs)),
            ("expiry", guardian_intent_digest(&key(9), &key(8), 0, 101, 5000, &ixs)),
            ("payer cap", guardian_intent_digest(&key(9), &key(8), 0, 100, 5001, &ixs)),
            ("data", guardian_intent_digest(&key(9), &key(8), 0, 100, 5000, &[ix(b"abd", ixs[0].metas.clone())])),
            ("meta key", guardian_intent_digest(&key(9), &key(8), 0, 100, 5000, &[ix(b"abc", vec![meta(Some(2), META_WRITABLE), meta(None, META_SIGNER)])])),
            ("meta flags", guardian_intent_digest(&key(9), &key(8), 0, 100, 5000, &[ix(b"abc", vec![meta(Some(1), 0), meta(None, META_SIGNER)])])),
            ("payer as a key", guardian_intent_digest(&key(9), &key(8), 0, 100, 5000, &[ix(b"abc", vec![meta(Some(1), META_WRITABLE), meta(Some(0), META_SIGNER)])])),
            ("extra ix", guardian_intent_digest(&key(9), &key(8), 0, 100, 5000, &[ixs[0].clone(), ixs[0].clone()])),
        ];
        for (part, digest) in variants {
            assert_ne!(base, digest, "{part} does not affect the intent digest");
        }
    }

    /// Data is length-prefixed, so bytes cannot slide from one instruction's data into the next
    /// instruction's program id.
    #[test]
    fn instruction_boundaries_cannot_shift() {
        let a = [ix(b"AB", vec![]), ix(b"", vec![])];
        let b = [ix(b"A", vec![]), ix(b"B", vec![])];
        assert_ne!(
            guardian_intent_digest(&key(9), &key(8), 0, 0, 0, &a),
            guardian_intent_digest(&key(9), &key(8), 0, 0, 0, &b)
        );
    }

    /// Guardian signatures must never verify as vault signatures, nor the reverse.
    #[test]
    fn guardian_domains_are_disjoint_from_the_vault_domains() {
        let intent = guardian_intent_digest(&key(1), &key(2), 0, 0, 0, &[]);
        let resume = guardian_resume_digest(&key(1), &key(2), &intent, 0);
        assert_ne!(intent, resume);
        assert_ne!(intent, intent_digest(&key(1), &key(2), 0, 0, &key(0), b"", 0));
        assert_ne!(resume, resume_digest(&key(1), &key(2), &intent, 0));
    }

    #[test]
    fn a_resume_endorsement_is_bound_to_one_attempt() {
        let intent = [3u8; 32];
        assert_ne!(
            guardian_resume_digest(&key(1), &key(2), &intent, 7),
            guardian_resume_digest(&key(1), &key(2), &intent, 8)
        );
    }
}
