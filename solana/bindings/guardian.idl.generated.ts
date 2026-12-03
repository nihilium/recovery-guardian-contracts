/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/nihilium_recovery_guardian.json`.
 */
export type NihiliumRecoveryGuardian = {
  "address": "6ekzwBXcK2raT935BLLc7HidWFuYdZNDA9Uf8dYAjR43",
  "metadata": {
    "name": "nihiliumRecoveryGuardian",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Counterfactual, graduated-veto recovery guardian for Solana smart wallets (Squads, Swig)."
  },
  "instructions": [
    {
      "name": "abort",
      "docs": [
        "Any non-terminal -> ABORTED, by the abort authority only. Spends the nonce, so the aborted",
        "intent's public signature cannot reopen the attempt."
      ],
      "discriminator": [
        73,
        205,
        102,
        177,
        241,
        200,
        145,
        80
      ],
      "accounts": [
        {
          "name": "guardian",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  103,
                  117,
                  97,
                  114,
                  100,
                  105,
                  97,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "guardian.config_hash",
                "account": "guardian"
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true
        }
      ],
      "args": []
    },
    {
      "name": "deploy",
      "docs": [
        "Create the guardian a config commits to. Permissionless, and idempotent.",
        "",
        "`config_hash` is passed alongside `config` only because the PDA seeds need it before the",
        "handler runs; the handler recomputes it and refuses a mismatch. Whoever deploys gets the",
        "identical guardian, so front-running a deploy achieves nothing. A deploy of a guardian that",
        "already exists returns without changing it."
      ],
      "discriminator": [
        67,
        36,
        143,
        118,
        36,
        164,
        92,
        217
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "guardian",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  103,
                  117,
                  97,
                  114,
                  100,
                  105,
                  97,
                  110
                ]
              },
              {
                "kind": "arg",
                "path": "configHash"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "config",
          "type": {
            "defined": {
              "name": "guardianConfig"
            }
          }
        },
        {
          "name": "configHash",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "execute",
      "docs": [
        "EXECUTABLE -> EXECUTED: run the committed instructions, signed by the guardian. Single use.",
        "",
        "Permissionless to submit. The intent is re-supplied and must re-hash, against these",
        "`remaining_accounts`, to the digest the attempt was opened for. `spent` is written before",
        "the inner instructions run, and any failure among them reverts everything, so a guardian is",
        "never spent without its effect."
      ],
      "discriminator": [
        130,
        221,
        242,
        154,
        13,
        193,
        189,
        29
      ],
      "accounts": [
        {
          "name": "guardian",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  103,
                  117,
                  97,
                  114,
                  100,
                  105,
                  97,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "guardian.config_hash",
                "account": "guardian"
              }
            ]
          }
        },
        {
          "name": "payer",
          "docs": [
            "The transaction's fee payer, which `PAYER_INDEX` names. Whoever submits."
          ],
          "writable": true,
          "signer": true
        }
      ],
      "args": [
        {
          "name": "intent",
          "type": {
            "defined": {
              "name": "guardianIntent"
            }
          }
        }
      ]
    },
    {
      "name": "initiate",
      "docs": [
        "Open an attempt. Permissionless to submit: the authority is the recovery key's detached",
        "ed25519 signature over the intent digest. `remaining_accounts` resolve the intent's account",
        "indices, so the signature binds keys, not positions.",
        "",
        "A matured (EXECUTABLE) attempt may be superseded by a fresh intent with the current nonce.",
        "That hands the recovery key nothing new, and it keeps a broken intent (one that can never",
        "execute) from blocking the guardian forever when the abort authority is unreachable."
      ],
      "discriminator": [
        5,
        63,
        123,
        113,
        153,
        75,
        148,
        14
      ],
      "accounts": [
        {
          "name": "guardian",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  103,
                  117,
                  97,
                  114,
                  100,
                  105,
                  97,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "guardian.config_hash",
                "account": "guardian"
              }
            ]
          }
        },
        {
          "name": "instructions",
          "address": "Sysvar1nstructions1111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "intent",
          "type": {
            "defined": {
              "name": "guardianIntent"
            }
          }
        },
        {
          "name": "ed25519Index",
          "type": "u8"
        }
      ]
    },
    {
      "name": "pause",
      "docs": [
        "INITIATED -> PAUSED, by the pause authority only."
      ],
      "discriminator": [
        211,
        22,
        221,
        251,
        74,
        121,
        193,
        47
      ],
      "accounts": [
        {
          "name": "guardian",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  103,
                  117,
                  97,
                  114,
                  100,
                  105,
                  97,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "guardian.config_hash",
                "account": "guardian"
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true
        }
      ],
      "args": []
    },
    {
      "name": "projectedState",
      "docs": [
        "Read-only: the state right now, with the clock projected forward (auto-resume included).",
        "For `simulateTransaction`; returns the `gradual_veto::State` ordinal."
      ],
      "discriminator": [
        154,
        83,
        215,
        71,
        59,
        78,
        108,
        201
      ],
      "accounts": [
        {
          "name": "guardian"
        }
      ],
      "args": [],
      "returns": "u8"
    },
    {
      "name": "resume",
      "docs": [
        "PAUSED -> INITIATED, by a threshold of distinct resume-quorum members, whose detached",
        "signatures are in the ed25519 instruction at `ed25519_index`, in the order of `signers`."
      ],
      "discriminator": [
        1,
        166,
        51,
        170,
        127,
        32,
        141,
        206
      ],
      "accounts": [
        {
          "name": "guardian",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  103,
                  117,
                  97,
                  114,
                  100,
                  105,
                  97,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "guardian.config_hash",
                "account": "guardian"
              }
            ]
          }
        },
        {
          "name": "instructions",
          "address": "Sysvar1nstructions1111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "signers",
          "type": {
            "vec": "pubkey"
          }
        },
        {
          "name": "ed25519Index",
          "type": "u8"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "guardian",
      "discriminator": [
        57,
        234,
        122,
        214,
        12,
        246,
        9,
        45
      ]
    }
  ],
  "events": [
    {
      "name": "guardianDeployed",
      "discriminator": [
        122,
        107,
        38,
        210,
        85,
        13,
        225,
        202
      ]
    },
    {
      "name": "recoveryAborted",
      "discriminator": [
        6,
        213,
        21,
        181,
        34,
        22,
        147,
        138
      ]
    },
    {
      "name": "recoveryExecuted",
      "discriminator": [
        161,
        218,
        6,
        191,
        85,
        217,
        12,
        144
      ]
    },
    {
      "name": "recoveryInitiated",
      "discriminator": [
        138,
        165,
        92,
        207,
        123,
        93,
        223,
        98
      ]
    },
    {
      "name": "recoveryPaused",
      "discriminator": [
        23,
        171,
        247,
        141,
        196,
        27,
        155,
        81
      ]
    },
    {
      "name": "recoveryResumed",
      "discriminator": [
        91,
        175,
        113,
        41,
        219,
        39,
        178,
        0
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "wrongConfig",
      "msg": "the config does not hash to the guardian's commitment"
    },
    {
      "code": 6001,
      "name": "spent",
      "msg": "this guardian has already executed its one recovery"
    },
    {
      "code": 6002,
      "name": "intentExpired",
      "msg": "this intent has expired"
    },
    {
      "code": 6003,
      "name": "wrongNonce",
      "msg": "this intent is for a different nonce"
    },
    {
      "code": 6004,
      "name": "emptyIntent",
      "msg": "an intent needs at least one instruction"
    },
    {
      "code": 6005,
      "name": "tooManyInstructions",
      "msg": "too many instructions in one intent"
    },
    {
      "code": 6006,
      "name": "accountIndexOutOfRange",
      "msg": "an intent index points past the supplied accounts"
    },
    {
      "code": 6007,
      "name": "selfCall",
      "msg": "a guardian may not call its own program"
    },
    {
      "code": 6008,
      "name": "unknownMetaFlags",
      "msg": "an account meta has flags other than signer and writable"
    },
    {
      "code": 6009,
      "name": "foreignSigner",
      "msg": "only the guardian and the fee payer may sign an inner instruction"
    },
    {
      "code": 6010,
      "name": "payerOverspent",
      "msg": "the inner instructions took more from the fee payer than the intent allows"
    },
    {
      "code": 6011,
      "name": "attemptInFlight",
      "msg": "a recovery attempt is already in flight"
    },
    {
      "code": 6012,
      "name": "noAttempt",
      "msg": "this guardian has no recovery attempt"
    },
    {
      "code": 6013,
      "name": "unknownIntent",
      "msg": "this is not the intent the attempt was opened for"
    },
    {
      "code": 6014,
      "name": "notPauseAuthority",
      "msg": "signer is not the pause authority"
    },
    {
      "code": 6015,
      "name": "notAbortAuthority",
      "msg": "signer is not the abort authority"
    },
    {
      "code": 6016,
      "name": "notResumeQuorum",
      "msg": "a named signer is not a member of the resume quorum"
    },
    {
      "code": 6017,
      "name": "belowResumeThreshold",
      "msg": "fewer distinct endorsements than the resume threshold"
    },
    {
      "code": 6018,
      "name": "duplicateResumeSigner",
      "msg": "a resume signer was named twice; plurality is counted over distinct members"
    },
    {
      "code": 6019,
      "name": "zeroRecoveryOwner",
      "msg": "the recovery owner cannot be the zero address"
    },
    {
      "code": 6020,
      "name": "recoveryOwnerHoldsVetoRole",
      "msg": "the recovery owner cannot also hold a veto role"
    },
    {
      "code": 6021,
      "name": "notInitiated",
      "msg": "pause is only legal from INITIATED"
    },
    {
      "code": 6022,
      "name": "notPaused",
      "msg": "resume is only legal from PAUSED"
    },
    {
      "code": 6023,
      "name": "notExecutable",
      "msg": "execute is only legal once the timelock has matured"
    },
    {
      "code": 6024,
      "name": "alreadyTerminal",
      "msg": "this recovery is already over"
    },
    {
      "code": 6025,
      "name": "pauseBudgetExhausted",
      "msg": "this attempt's pause budget (pauseCeilingSeconds) is spent"
    },
    {
      "code": 6026,
      "name": "pauseAuthorityIsZero",
      "msg": "pauseAuthority is zero"
    },
    {
      "code": 6027,
      "name": "abortAuthorityIsZero",
      "msg": "abortAuthority is zero"
    },
    {
      "code": 6028,
      "name": "resumeQuorumIsEmpty",
      "msg": "resume quorum is empty"
    },
    {
      "code": 6029,
      "name": "resumeThresholdIsZero",
      "msg": "resume threshold is zero"
    },
    {
      "code": 6030,
      "name": "resumeThresholdExceedsMembership",
      "msg": "resume threshold exceeds membership"
    },
    {
      "code": 6031,
      "name": "timelockIsZero",
      "msg": "timelockSeconds is zero"
    },
    {
      "code": 6032,
      "name": "pauseCeilingIsZero",
      "msg": "pauseCeilingSeconds is zero, so no pause would ever be possible"
    },
    {
      "code": 6033,
      "name": "pauseAndAbortHeldByOneParty",
      "msg": "pause and abort held by one party"
    },
    {
      "code": 6034,
      "name": "pauseAndResumeHeldByOneParty",
      "msg": "pause and resume held by one party"
    },
    {
      "code": 6035,
      "name": "resumeAndAbortHeldByOneParty",
      "msg": "resume and abort held by one party"
    },
    {
      "code": 6036,
      "name": "resumeQuorumContainsZeroAddress",
      "msg": "resume quorum contains the zero address"
    },
    {
      "code": 6037,
      "name": "resumeQuorumContainsDuplicate",
      "msg": "resume quorum contains a duplicate"
    },
    {
      "code": 6038,
      "name": "tooManyResumeMembers",
      "msg": "resume quorum is larger than a resume transaction can carry"
    }
  ],
  "types": [
    {
      "name": "attemptState",
      "docs": [
        "One attempt's clock, as stored. `state` is the `gradual_veto::State` ordinal."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "state",
            "type": "u8"
          },
          {
            "name": "accruedSeconds",
            "type": "u64"
          },
          {
            "name": "pausedSeconds",
            "type": "u64"
          },
          {
            "name": "checkpointTime",
            "type": "i64"
          }
        ]
      }
    },
    {
      "name": "compiledInstruction",
      "docs": [
        "One inner instruction, compiled against `remaining_accounts` so each key is carried once."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "programIndex",
            "type": "u8"
          },
          {
            "name": "accounts",
            "type": {
              "vec": {
                "defined": {
                  "name": "compiledMeta"
                }
              }
            }
          },
          {
            "name": "data",
            "type": "bytes"
          }
        ]
      }
    },
    {
      "name": "compiledMeta",
      "docs": [
        "One account of one inner instruction: an index into `remaining_accounts`, or `PAYER_INDEX`,",
        "and `META_SIGNER | META_WRITABLE` flags."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "index",
            "type": "u8"
          },
          {
            "name": "flags",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "guardian",
      "docs": [
        "A guardian's state account, at its own PDA.",
        "",
        "`account` and `config_hash` come first so `getProgramAccounts` can find a wallet's guardians",
        "with a memcmp at a fixed offset (8, after the discriminator). The config is stored, unlike on",
        "EVM, because a transaction (1232 bytes) cannot carry it on every call."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "account",
            "type": "pubkey"
          },
          {
            "name": "configHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "recoveryOwner",
            "type": "pubkey"
          },
          {
            "name": "pauseAuthority",
            "type": "pubkey"
          },
          {
            "name": "abortAuthority",
            "type": "pubkey"
          },
          {
            "name": "resumeMembers",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "resumeThreshold",
            "type": "u8"
          },
          {
            "name": "timelockSeconds",
            "type": "u64"
          },
          {
            "name": "pauseCeilingSeconds",
            "type": "u64"
          },
          {
            "name": "salt",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "attemptSeq",
            "docs": [
              "Bumped on every `initiate` and every `pause`; folded into the resume digest."
            ],
            "type": "u64"
          },
          {
            "name": "attempt",
            "type": {
              "defined": {
                "name": "attemptState"
              }
            }
          },
          {
            "name": "intentDigest",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "spent",
            "type": "bool"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "guardianConfig",
      "docs": [
        "The values a guardian's address commits to. One-to-one with `GuardianHashing.GuardianConfig`."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "account",
            "docs": [
              "The protected wallet, or `Pubkey::default()` for an unbound guardian."
            ],
            "type": "pubkey"
          },
          {
            "name": "recoveryOwner",
            "docs": [
              "The address of the recovery key (ed25519), derived by the identity ceremony."
            ],
            "type": "pubkey"
          },
          {
            "name": "pauseAuthority",
            "type": "pubkey"
          },
          {
            "name": "abortAuthority",
            "type": "pubkey"
          },
          {
            "name": "resumeMembers",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "resumeThreshold",
            "type": "u8"
          },
          {
            "name": "timelockSeconds",
            "type": "u64"
          },
          {
            "name": "pauseCeilingSeconds",
            "type": "u64"
          },
          {
            "name": "salt",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "guardianDeployed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "account",
            "type": "pubkey"
          },
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "configHash",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "config",
            "type": {
              "defined": {
                "name": "guardianConfig"
              }
            }
          }
        ]
      }
    },
    {
      "name": "guardianIntent",
      "docs": [
        "What the recovery key signs, in compiled form. The digest covers the resolved form."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "nonce",
            "type": "u64"
          },
          {
            "name": "expiry",
            "docs": [
              "Unix seconds after which this intent may no longer open an attempt. A matured attempt",
              "does not expire."
            ],
            "type": "i64"
          },
          {
            "name": "maxPayerLamports",
            "docs": [
              "The most lamports the inner instructions may take from the transaction's fee payer."
            ],
            "type": "u64"
          },
          {
            "name": "instructions",
            "type": {
              "vec": {
                "defined": {
                  "name": "compiledInstruction"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "recoveryAborted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "intentDigest",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "recoveryExecuted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "intentDigest",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "recoveryInitiated",
      "docs": [
        "Carries the whole intent and the accounts it resolves against, so a watcher sees exactly what",
        "the guardian will sign."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "intentDigest",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "accounts",
            "type": {
              "vec": "pubkey"
            }
          },
          {
            "name": "intent",
            "type": {
              "defined": {
                "name": "guardianIntent"
              }
            }
          }
        ]
      }
    },
    {
      "name": "recoveryPaused",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "intentDigest",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    },
    {
      "name": "recoveryResumed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "guardian",
            "type": "pubkey"
          },
          {
            "name": "intentDigest",
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          }
        ]
      }
    }
  ]
};
