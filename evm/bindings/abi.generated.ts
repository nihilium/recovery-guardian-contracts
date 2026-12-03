/**
 * GENERATED FILE — do not edit.
 *
 * Produced by `bindings/generate-abi.mjs` from the Forge build in `out/`. Regenerate with
 * `npm run build:sol && npm run build:abi` in this package.
 */

/** ABI of `RecoveryModule`, from the Forge build artifact. */
export const recoveryModuleAbi = [
    {
        "type": "function",
        "name": "abort",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "attemptOf",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            },
            {
                "name": "",
                "type": "tuple",
                "internalType": "struct GradualVeto.Attempt",
                "components": [
                    {
                        "name": "state",
                        "type": "uint8",
                        "internalType": "enum GradualVeto.State"
                    },
                    {
                        "name": "accruedSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pausedSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "checkpointTime",
                        "type": "uint64",
                        "internalType": "uint64"
                    }
                ]
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "configOf",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [
            {
                "name": "recoveryOwner",
                "type": "address",
                "internalType": "address"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "nonce",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "veto",
                "type": "tuple",
                "internalType": "struct GradualVeto.Config",
                "components": [
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    }
                ]
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "executeRecovery",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct RecoveryModule.Intent",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "epoch",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "newValidator",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "newValidatorInitData",
                        "type": "bytes",
                        "internalType": "bytes"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "hashIntent",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct RecoveryModule.Intent",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "epoch",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "newValidator",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "newValidatorInitData",
                        "type": "bytes",
                        "internalType": "bytes"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "initiateRecovery",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct RecoveryModule.Intent",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "epoch",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "newValidator",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "newValidatorInitData",
                        "type": "bytes",
                        "internalType": "bytes"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            },
            {
                "name": "signature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "isInitialized",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "isModuleType",
        "inputs": [
            {
                "name": "typeID",
                "type": "uint256",
                "internalType": "uint256"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "name",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "onInstall",
        "inputs": [
            {
                "name": "data",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "onUninstall",
        "inputs": [
            {
                "name": "",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "pause",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "resume",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            },
            {
                "name": "signers",
                "type": "address[]",
                "internalType": "address[]"
            },
            {
                "name": "signatures",
                "type": "bytes[]",
                "internalType": "bytes[]"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "resumeDigest",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            },
            {
                "name": "intentHash",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "stateOf",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "uint8",
                "internalType": "enum GradualVeto.State"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "version",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "event",
        "name": "RecoveryAborted",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryExecuted",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            },
            {
                "name": "newEpoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryInitiated",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryPaused",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryRegistered",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "recoveryOwner",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryResumed",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "error",
        "name": "AlreadyInstalled",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "AlreadyTerminal",
        "inputs": []
    },
    {
        "type": "error",
        "name": "AttemptInFlight",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "BadSignature",
        "inputs": []
    },
    {
        "type": "error",
        "name": "DuplicateResumeSigner",
        "inputs": [
            {
                "name": "signer",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "IntentExpired",
        "inputs": []
    },
    {
        "type": "error",
        "name": "InvalidConfig",
        "inputs": [
            {
                "name": "reason",
                "type": "string",
                "internalType": "string"
            }
        ]
    },
    {
        "type": "error",
        "name": "ModuleAlreadyInitialized",
        "inputs": [
            {
                "name": "smartAccount",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "NoAttempt",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "NotAbortAuthority",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotExecutable",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotInitialized",
        "inputs": [
            {
                "name": "smartAccount",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "NotInitiated",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotInstalled",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "NotPauseAuthority",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotPaused",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotResumeQuorum",
        "inputs": []
    },
    {
        "type": "error",
        "name": "PauseBudgetExhausted",
        "inputs": []
    },
    {
        "type": "error",
        "name": "UnknownIntent",
        "inputs": []
    },
    {
        "type": "error",
        "name": "ValidatorAlreadyInstalled",
        "inputs": [
            {
                "name": "validator",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "WrongAccount",
        "inputs": []
    },
    {
        "type": "error",
        "name": "WrongEpoch",
        "inputs": [
            {
                "name": "expected",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    },
    {
        "type": "error",
        "name": "WrongNonce",
        "inputs": [
            {
                "name": "expected",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    },
    {
        "type": "error",
        "name": "ZeroRecoveryOwner",
        "inputs": []
    },
    {
        "type": "error",
        "name": "ZeroValidator",
        "inputs": []
    }
] as const;

/** ABI of `GradualVeto`, from the Forge build artifact. */
export const gradualVetoAbi = [
    {
        "type": "error",
        "name": "AlreadyTerminal",
        "inputs": []
    },
    {
        "type": "error",
        "name": "InvalidConfig",
        "inputs": [
            {
                "name": "reason",
                "type": "string",
                "internalType": "string"
            }
        ]
    },
    {
        "type": "error",
        "name": "NotExecutable",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotInitiated",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotPaused",
        "inputs": []
    },
    {
        "type": "error",
        "name": "PauseBudgetExhausted",
        "inputs": []
    }
] as const;

/** ABI of `Eip7702RecoveryAccount`, from the Forge build artifact. */
export const eip7702RecoveryAccountAbi = [
    {
        "type": "fallback",
        "stateMutability": "payable"
    },
    {
        "type": "receive",
        "stateMutability": "payable"
    },
    {
        "type": "function",
        "name": "abort",
        "inputs": [],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "attemptOf",
        "inputs": [],
        "outputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "internalType": "bytes32"
            },
            {
                "name": "attemptSeq",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "veto",
                "type": "tuple",
                "internalType": "struct GradualVeto.Attempt",
                "components": [
                    {
                        "name": "state",
                        "type": "uint8",
                        "internalType": "enum GradualVeto.State"
                    },
                    {
                        "name": "accruedSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pausedSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "checkpointTime",
                        "type": "uint64",
                        "internalType": "uint64"
                    }
                ]
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "configOf",
        "inputs": [],
        "outputs": [
            {
                "name": "currentOwner",
                "type": "address",
                "internalType": "address"
            },
            {
                "name": "recoveryOwner",
                "type": "address",
                "internalType": "address"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "nonce",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "configNonce",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "execNonce",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "veto",
                "type": "tuple",
                "internalType": "struct GradualVeto.Config",
                "components": [
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    }
                ]
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "eip712Domain",
        "inputs": [],
        "outputs": [
            {
                "name": "fields",
                "type": "bytes1",
                "internalType": "bytes1"
            },
            {
                "name": "name",
                "type": "string",
                "internalType": "string"
            },
            {
                "name": "version",
                "type": "string",
                "internalType": "string"
            },
            {
                "name": "chainId",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "verifyingContract",
                "type": "address",
                "internalType": "address"
            },
            {
                "name": "salt",
                "type": "bytes32",
                "internalType": "bytes32"
            },
            {
                "name": "extensions",
                "type": "uint256[]",
                "internalType": "uint256[]"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "execute",
        "inputs": [
            {
                "name": "calls",
                "type": "tuple[]",
                "internalType": "struct Eip7702RecoveryAccount.Call[]",
                "components": [
                    {
                        "name": "target",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "value",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "data",
                        "type": "bytes",
                        "internalType": "bytes"
                    }
                ]
            },
            {
                "name": "expiry",
                "type": "uint48",
                "internalType": "uint48"
            },
            {
                "name": "signature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [
            {
                "name": "results",
                "type": "bytes[]",
                "internalType": "bytes[]"
            }
        ],
        "stateMutability": "payable"
    },
    {
        "type": "function",
        "name": "executeRecovery",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct Eip7702RecoveryAccount.Intent",
                "components": [
                    {
                        "name": "epoch",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "newOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "hashExecute",
        "inputs": [
            {
                "name": "calls",
                "type": "tuple[]",
                "internalType": "struct Eip7702RecoveryAccount.Call[]",
                "components": [
                    {
                        "name": "target",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "value",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "data",
                        "type": "bytes",
                        "internalType": "bytes"
                    }
                ]
            },
            {
                "name": "expiry",
                "type": "uint48",
                "internalType": "uint48"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "hashIntent",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct Eip7702RecoveryAccount.Intent",
                "components": [
                    {
                        "name": "epoch",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "newOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "hashRegister",
        "inputs": [
            {
                "name": "reg",
                "type": "tuple",
                "internalType": "struct Eip7702RecoveryAccount.RegisterMessage",
                "components": [
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "veto",
                        "type": "tuple",
                        "internalType": "struct GradualVeto.Config",
                        "components": [
                            {
                                "name": "pauseAuthority",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "abortAuthority",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "resumeMembers",
                                "type": "address[]",
                                "internalType": "address[]"
                            },
                            {
                                "name": "resumeThreshold",
                                "type": "uint8",
                                "internalType": "uint8"
                            },
                            {
                                "name": "timelockSeconds",
                                "type": "uint64",
                                "internalType": "uint64"
                            },
                            {
                                "name": "pauseCeilingSeconds",
                                "type": "uint64",
                                "internalType": "uint64"
                            }
                        ]
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "initiateRecovery",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct Eip7702RecoveryAccount.Intent",
                "components": [
                    {
                        "name": "epoch",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "newOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            },
            {
                "name": "signature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "isRegistered",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "isValidSignature",
        "inputs": [
            {
                "name": "hash",
                "type": "bytes32",
                "internalType": "bytes32"
            },
            {
                "name": "signature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [
            {
                "name": "result",
                "type": "bytes4",
                "internalType": "bytes4"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "name",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "owner",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "address",
                "internalType": "address"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "pause",
        "inputs": [],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "register",
        "inputs": [
            {
                "name": "reg",
                "type": "tuple",
                "internalType": "struct Eip7702RecoveryAccount.RegisterMessage",
                "components": [
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "veto",
                        "type": "tuple",
                        "internalType": "struct GradualVeto.Config",
                        "components": [
                            {
                                "name": "pauseAuthority",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "abortAuthority",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "resumeMembers",
                                "type": "address[]",
                                "internalType": "address[]"
                            },
                            {
                                "name": "resumeThreshold",
                                "type": "uint8",
                                "internalType": "uint8"
                            },
                            {
                                "name": "timelockSeconds",
                                "type": "uint64",
                                "internalType": "uint64"
                            },
                            {
                                "name": "pauseCeilingSeconds",
                                "type": "uint64",
                                "internalType": "uint64"
                            }
                        ]
                    },
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    }
                ]
            },
            {
                "name": "recoveryOwnerSignature",
                "type": "bytes",
                "internalType": "bytes"
            },
            {
                "name": "ownerSignature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "resume",
        "inputs": [
            {
                "name": "signers",
                "type": "address[]",
                "internalType": "address[]"
            },
            {
                "name": "signatures",
                "type": "bytes[]",
                "internalType": "bytes[]"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "resumeDigest",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "stateOf",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "uint8",
                "internalType": "enum GradualVeto.State"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "version",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "event",
        "name": "Executed",
        "inputs": [
            {
                "name": "execNonce",
                "type": "uint256",
                "indexed": true,
                "internalType": "uint256"
            },
            {
                "name": "callCount",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryAborted",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryConfigUpdated",
        "inputs": [
            {
                "name": "recoveryOwner",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryExecuted",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            },
            {
                "name": "newEpoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            },
            {
                "name": "newOwner",
                "type": "address",
                "indexed": false,
                "internalType": "address"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryInitiated",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryPaused",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryResumed",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "Registered",
        "inputs": [
            {
                "name": "recoveryOwner",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "epoch",
                "type": "uint256",
                "indexed": false,
                "internalType": "uint256"
            }
        ],
        "anonymous": false
    },
    {
        "type": "error",
        "name": "AlreadyTerminal",
        "inputs": []
    },
    {
        "type": "error",
        "name": "AttemptInFlight",
        "inputs": []
    },
    {
        "type": "error",
        "name": "BadSignature",
        "inputs": []
    },
    {
        "type": "error",
        "name": "CallReverted",
        "inputs": [
            {
                "name": "index",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "returndata",
                "type": "bytes",
                "internalType": "bytes"
            }
        ]
    },
    {
        "type": "error",
        "name": "DuplicateResumeSigner",
        "inputs": [
            {
                "name": "signer",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "ExecutionExpired",
        "inputs": []
    },
    {
        "type": "error",
        "name": "FnSelectorNotRecognized",
        "inputs": []
    },
    {
        "type": "error",
        "name": "IntentExpired",
        "inputs": []
    },
    {
        "type": "error",
        "name": "InvalidConfig",
        "inputs": [
            {
                "name": "reason",
                "type": "string",
                "internalType": "string"
            }
        ]
    },
    {
        "type": "error",
        "name": "NoAttempt",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotAbortAuthority",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotExecutable",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotInitiated",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotPauseAuthority",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotPaused",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotRegistered",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotResumeQuorum",
        "inputs": []
    },
    {
        "type": "error",
        "name": "PauseBudgetExhausted",
        "inputs": []
    },
    {
        "type": "error",
        "name": "UnknownIntent",
        "inputs": []
    },
    {
        "type": "error",
        "name": "WrongConfigNonce",
        "inputs": [
            {
                "name": "expected",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    },
    {
        "type": "error",
        "name": "WrongEpoch",
        "inputs": [
            {
                "name": "expected",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    },
    {
        "type": "error",
        "name": "WrongNonce",
        "inputs": [
            {
                "name": "expected",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    },
    {
        "type": "error",
        "name": "ZeroOwner",
        "inputs": []
    },
    {
        "type": "error",
        "name": "ZeroRecoveryOwner",
        "inputs": []
    }
] as const;

/** ABI of `GuardianFactory`, from the Forge build artifact. */
export const guardianFactoryAbi = [
    {
        "type": "constructor",
        "inputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "cloneArgs",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "deploy",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "guardian",
                "type": "address",
                "internalType": "address"
            }
        ],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "deployAndInitiate",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            },
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct GuardianHashing.Intent",
                "components": [
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "calls",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Call[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            }
                        ]
                    },
                    {
                        "name": "checks",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Check[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            },
                            {
                                "name": "resultHash",
                                "type": "bytes32",
                                "internalType": "bytes32"
                            }
                        ]
                    },
                    {
                        "name": "approvals",
                        "type": "bytes32[]",
                        "internalType": "bytes32[]"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            },
            {
                "name": "signature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [
            {
                "name": "guardian",
                "type": "address",
                "internalType": "address"
            }
        ],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "hashConfig",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "implementation",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "address",
                "internalType": "contract RecoveryGuardian"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "initCodeHash",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "intentDigest",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            },
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct GuardianHashing.Intent",
                "components": [
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "calls",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Call[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            }
                        ]
                    },
                    {
                        "name": "checks",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Check[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            },
                            {
                                "name": "resultHash",
                                "type": "bytes32",
                                "internalType": "bytes32"
                            }
                        ]
                    },
                    {
                        "name": "approvals",
                        "type": "bytes32[]",
                        "internalType": "bytes32[]"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "name",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "predict",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "address",
                "internalType": "address"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "version",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "event",
        "name": "GuardianDeployed",
        "inputs": [
            {
                "name": "account",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "guardian",
                "type": "address",
                "indexed": true,
                "internalType": "address"
            },
            {
                "name": "configHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            },
            {
                "name": "config",
                "type": "tuple",
                "indexed": false,
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "anonymous": false
    },
    {
        "type": "error",
        "name": "InvalidConfig",
        "inputs": [
            {
                "name": "reason",
                "type": "string",
                "internalType": "string"
            }
        ]
    },
    {
        "type": "error",
        "name": "TooManyResumeMembers",
        "inputs": [
            {
                "name": "max",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    },
    {
        "type": "error",
        "name": "ZeroRecoveryOwner",
        "inputs": []
    }
] as const;

/** ABI of `RecoveryGuardian`, from the Forge build artifact. */
export const recoveryGuardianAbi = [
    {
        "type": "constructor",
        "inputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "MAX_RESUME_MEMBERS",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "uint256",
                "internalType": "uint256"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "abort",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "attemptOf",
        "inputs": [],
        "outputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "internalType": "bytes32"
            },
            {
                "name": "projected",
                "type": "uint8",
                "internalType": "enum GradualVeto.State"
            },
            {
                "name": "stored",
                "type": "uint8",
                "internalType": "enum GradualVeto.State"
            },
            {
                "name": "accruedSeconds",
                "type": "uint64",
                "internalType": "uint64"
            },
            {
                "name": "pausedSeconds",
                "type": "uint64",
                "internalType": "uint64"
            },
            {
                "name": "checkpointTime",
                "type": "uint64",
                "internalType": "uint64"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "attemptSeq",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "uint256",
                "internalType": "uint256"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "clock",
        "inputs": [],
        "outputs": [
            {
                "name": "timelockSeconds",
                "type": "uint64",
                "internalType": "uint64"
            },
            {
                "name": "pauseCeilingSeconds",
                "type": "uint64",
                "internalType": "uint64"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "configHash",
        "inputs": [],
        "outputs": [
            {
                "name": "hash",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "execute",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            },
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct GuardianHashing.Intent",
                "components": [
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "calls",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Call[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            }
                        ]
                    },
                    {
                        "name": "checks",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Check[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            },
                            {
                                "name": "resultHash",
                                "type": "bytes32",
                                "internalType": "bytes32"
                            }
                        ]
                    },
                    {
                        "name": "approvals",
                        "type": "bytes32[]",
                        "internalType": "bytes32[]"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "factory",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "address",
                "internalType": "address"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "hashIntent",
        "inputs": [
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct GuardianHashing.Intent",
                "components": [
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "calls",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Call[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            }
                        ]
                    },
                    {
                        "name": "checks",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Check[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            },
                            {
                                "name": "resultHash",
                                "type": "bytes32",
                                "internalType": "bytes32"
                            }
                        ]
                    },
                    {
                        "name": "approvals",
                        "type": "bytes32[]",
                        "internalType": "bytes32[]"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "initiate",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            },
            {
                "name": "intent",
                "type": "tuple",
                "internalType": "struct GuardianHashing.Intent",
                "components": [
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "calls",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Call[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            }
                        ]
                    },
                    {
                        "name": "checks",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Check[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            },
                            {
                                "name": "resultHash",
                                "type": "bytes32",
                                "internalType": "bytes32"
                            }
                        ]
                    },
                    {
                        "name": "approvals",
                        "type": "bytes32[]",
                        "internalType": "bytes32[]"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            },
            {
                "name": "signature",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "isApproved",
        "inputs": [
            {
                "name": "hash",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "isInitialized",
        "inputs": [
            {
                "name": "",
                "type": "address",
                "internalType": "address"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "isModuleType",
        "inputs": [
            {
                "name": "moduleTypeId",
                "type": "uint256",
                "internalType": "uint256"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "isValidSignature",
        "inputs": [
            {
                "name": "hash",
                "type": "bytes32",
                "internalType": "bytes32"
            },
            {
                "name": "",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [
            {
                "name": "",
                "type": "bytes4",
                "internalType": "bytes4"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "name",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "function",
        "name": "nonce",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "uint256",
                "internalType": "uint256"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "onInstall",
        "inputs": [
            {
                "name": "",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "onUninstall",
        "inputs": [
            {
                "name": "",
                "type": "bytes",
                "internalType": "bytes"
            }
        ],
        "outputs": [],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "pause",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "resume",
        "inputs": [
            {
                "name": "config",
                "type": "tuple",
                "internalType": "struct GuardianHashing.GuardianConfig",
                "components": [
                    {
                        "name": "account",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "recoveryOwner",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "pauseAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "abortAuthority",
                        "type": "address",
                        "internalType": "address"
                    },
                    {
                        "name": "resumeMembers",
                        "type": "address[]",
                        "internalType": "address[]"
                    },
                    {
                        "name": "resumeThreshold",
                        "type": "uint8",
                        "internalType": "uint8"
                    },
                    {
                        "name": "timelockSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "pauseCeilingSeconds",
                        "type": "uint64",
                        "internalType": "uint64"
                    },
                    {
                        "name": "salt",
                        "type": "bytes32",
                        "internalType": "bytes32"
                    }
                ]
            },
            {
                "name": "signers",
                "type": "address[]",
                "internalType": "address[]"
            },
            {
                "name": "signatures",
                "type": "bytes[]",
                "internalType": "bytes[]"
            }
        ],
        "outputs": [],
        "stateMutability": "nonpayable"
    },
    {
        "type": "function",
        "name": "resumeDigest",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "bytes32",
                "internalType": "bytes32"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "spent",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "bool",
                "internalType": "bool"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "stateOf",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "uint8",
                "internalType": "enum GradualVeto.State"
            }
        ],
        "stateMutability": "view"
    },
    {
        "type": "function",
        "name": "version",
        "inputs": [],
        "outputs": [
            {
                "name": "",
                "type": "string",
                "internalType": "string"
            }
        ],
        "stateMutability": "pure"
    },
    {
        "type": "event",
        "name": "RecoveryAborted",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryExecuted",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryInitiated",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            },
            {
                "name": "nonce",
                "type": "uint256",
                "indexed": true,
                "internalType": "uint256"
            },
            {
                "name": "intent",
                "type": "tuple",
                "indexed": false,
                "internalType": "struct GuardianHashing.Intent",
                "components": [
                    {
                        "name": "nonce",
                        "type": "uint256",
                        "internalType": "uint256"
                    },
                    {
                        "name": "calls",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Call[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            }
                        ]
                    },
                    {
                        "name": "checks",
                        "type": "tuple[]",
                        "internalType": "struct GuardianHashing.Check[]",
                        "components": [
                            {
                                "name": "target",
                                "type": "address",
                                "internalType": "address"
                            },
                            {
                                "name": "data",
                                "type": "bytes",
                                "internalType": "bytes"
                            },
                            {
                                "name": "resultHash",
                                "type": "bytes32",
                                "internalType": "bytes32"
                            }
                        ]
                    },
                    {
                        "name": "approvals",
                        "type": "bytes32[]",
                        "internalType": "bytes32[]"
                    },
                    {
                        "name": "expiry",
                        "type": "uint48",
                        "internalType": "uint48"
                    }
                ]
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryPaused",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "event",
        "name": "RecoveryResumed",
        "inputs": [
            {
                "name": "intentHash",
                "type": "bytes32",
                "indexed": true,
                "internalType": "bytes32"
            }
        ],
        "anonymous": false
    },
    {
        "type": "error",
        "name": "AlreadyTerminal",
        "inputs": []
    },
    {
        "type": "error",
        "name": "AttemptInFlight",
        "inputs": []
    },
    {
        "type": "error",
        "name": "BadSignature",
        "inputs": []
    },
    {
        "type": "error",
        "name": "CallReverted",
        "inputs": [
            {
                "name": "index",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "returnData",
                "type": "bytes",
                "internalType": "bytes"
            }
        ]
    },
    {
        "type": "error",
        "name": "CheckFailed",
        "inputs": [
            {
                "name": "index",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "returnData",
                "type": "bytes",
                "internalType": "bytes"
            }
        ]
    },
    {
        "type": "error",
        "name": "DuplicateResumeSigner",
        "inputs": [
            {
                "name": "signer",
                "type": "address",
                "internalType": "address"
            }
        ]
    },
    {
        "type": "error",
        "name": "EmptyIntent",
        "inputs": []
    },
    {
        "type": "error",
        "name": "IntentExpired",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NoAttempt",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotAClone",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotAbortAuthority",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotExecutable",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotInitiated",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotPauseAuthority",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotPaused",
        "inputs": []
    },
    {
        "type": "error",
        "name": "NotResumeQuorum",
        "inputs": []
    },
    {
        "type": "error",
        "name": "PauseBudgetExhausted",
        "inputs": []
    },
    {
        "type": "error",
        "name": "Spent",
        "inputs": []
    },
    {
        "type": "error",
        "name": "UnknownIntent",
        "inputs": []
    },
    {
        "type": "error",
        "name": "WrongConfig",
        "inputs": []
    },
    {
        "type": "error",
        "name": "WrongNonce",
        "inputs": [
            {
                "name": "expected",
                "type": "uint256",
                "internalType": "uint256"
            },
            {
                "name": "supplied",
                "type": "uint256",
                "internalType": "uint256"
            }
        ]
    }
] as const;
