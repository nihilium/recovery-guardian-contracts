//! Golden vectors for the client half: the config hash, the guardian PDA and both digests.
//!
//! A wrong commitment fails silently (it derives a different, perfectly valid address that nothing
//! will ever act for), so the TypeScript bindings are pinned to these values rather than trusted.
//! `WRITE_GUARDIAN_VECTORS=true cargo test -p nihilium-recovery-guardian --test vectors` rewrites
//! `tests/fixtures/guardian-vectors.json`; otherwise this test fails when it has drifted.
//!
//! Built with the default `localnet` feature, so every value carries the localnet cluster tag.

use anchor_lang::prelude::Pubkey;
use nihilium_recovery_common::guardian::{
    guardian_intent_digest, guardian_resume_digest, ResolvedInstruction, ResolvedMeta, META_SIGNER,
    META_WRITABLE,
};
use nihilium_recovery_guardian::{GuardianConfig, GUARDIAN_SEED, ID};
use serde_json::{json, Value};

fn key(b: u8) -> Pubkey {
    Pubkey::new_from_array([b; 32])
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn configs() -> Vec<GuardianConfig> {
    vec![
        GuardianConfig {
            account: key(0x11),
            recovery_owner: key(0x22),
            pause_authority: key(0x33),
            abort_authority: key(0x44),
            resume_members: vec![key(0x55), key(0x66), key(0x77)],
            resume_threshold: 2,
            timelock_seconds: 100,
            pause_ceiling_seconds: 50,
            salt: [0u8; 32],
        },
        // Unbound, a salt, and the full eight members.
        GuardianConfig {
            account: Pubkey::default(),
            recovery_owner: key(0x23),
            pause_authority: key(0x34),
            abort_authority: key(0x45),
            resume_members: (0x80..0x88).map(key).collect(),
            resume_threshold: 5,
            timelock_seconds: 7 * 24 * 3600,
            pause_ceiling_seconds: 3 * 24 * 3600,
            salt: [0xAB; 32],
        },
    ]
}

fn intents(guardian: &Pubkey) -> Vec<(u64, i64, u64, Vec<ResolvedInstruction>)> {
    vec![
        (
            0,
            1_700_003_600,
            0,
            vec![ResolvedInstruction {
                program_id: key(0x90),
                metas: vec![
                    ResolvedMeta { key: Some(key(0x91)), flags: META_WRITABLE },
                    ResolvedMeta { key: Some(*guardian), flags: META_SIGNER },
                ],
                data: vec![1, 2, 3, 4],
            }],
        ),
        (
            3,
            1_800_000_000,
            10_000_000,
            vec![
                ResolvedInstruction {
                    program_id: key(0x90),
                    metas: vec![
                        ResolvedMeta { key: Some(key(0x91)), flags: META_WRITABLE },
                        ResolvedMeta { key: Some(*guardian), flags: META_SIGNER },
                        ResolvedMeta { key: None, flags: META_SIGNER | META_WRITABLE },
                        ResolvedMeta { key: Some(key(0x92)), flags: 0 },
                    ],
                    data: (0u8..40).collect(),
                },
                ResolvedInstruction { program_id: key(0x93), metas: vec![], data: vec![] },
            ],
        ),
    ]
}

const RESUME_SEQS: [u64; 3] = [0, 1, 7];

fn vectors() -> Value {
    let mut out = Vec::new();
    for config in configs() {
        let hash = config.hash();
        let (guardian, bump) = Pubkey::find_program_address(&[GUARDIAN_SEED, &hash], &ID);
        let mut intent_rows = Vec::new();
        for (nonce, expiry, max_payer, ixs) in intents(&guardian) {
            let digest = guardian_intent_digest(&ID, &guardian, nonce, expiry, max_payer, &ixs);
            intent_rows.push(json!({
                "nonce": nonce,
                "expiry": expiry,
                "maxPayerLamports": max_payer,
                "instructions": ixs.iter().map(|ix| json!({
                    "programId": ix.program_id.to_string(),
                    "metas": ix.metas.iter().map(|m| json!({
                        "key": m.key.map(|k| k.to_string()),
                        "flags": m.flags,
                    })).collect::<Vec<_>>(),
                    "data": hex(&ix.data),
                })).collect::<Vec<_>>(),
                "digest": hex(&digest),
                "resume": (RESUME_SEQS.iter().map(|seq| json!({
                    "attemptSeq": seq,
                    "digest": hex(&guardian_resume_digest(&ID, &guardian, &digest, *seq)),
                })).collect::<Vec<_>>()),
            }));
        }
        out.push(json!({
            "config": {
                "account": config.account.to_string(),
                "recoveryOwner": config.recovery_owner.to_string(),
                "pauseAuthority": config.pause_authority.to_string(),
                "abortAuthority": config.abort_authority.to_string(),
                "resumeMembers": config.resume_members.iter().map(|m| m.to_string()).collect::<Vec<_>>(),
                "resumeThreshold": config.resume_threshold,
                "timelockSeconds": config.timelock_seconds,
                "pauseCeilingSeconds": config.pause_ceiling_seconds,
                "salt": hex(&config.salt),
            },
            "configHash": hex(&hash),
            "guardian": guardian.to_string(),
            "bump": bump,
            "intents": intent_rows,
        }));
    }
    json!({ "cluster": "localnet", "programId": ID.to_string(), "guardians": out })
}

#[test]
fn guardian_vectors_match_the_fixture() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../tests/fixtures/guardian-vectors.json");
    let rendered = serde_json::to_string_pretty(&vectors()).unwrap() + "\n";
    if std::env::var("WRITE_GUARDIAN_VECTORS").as_deref() == Ok("true") {
        std::fs::write(path, &rendered).unwrap();
        return;
    }
    let on_disk = std::fs::read_to_string(path)
        .expect("guardian-vectors.json missing: run with WRITE_GUARDIAN_VECTORS=true");
    assert_eq!(on_disk, rendered, "guardian-vectors.json has drifted: regenerate it and re-run the TS pin");
}
