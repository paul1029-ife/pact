/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/pact.json`.
 */
export type Pact = {
  "address": "Bt6vjX3KNPqeAdraBtPvwKUuSRNvTUYD1PUMHBGiTzrF",
  "metadata": {
    "name": "pact",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Bilateral milestone escrow for classic SPL tokens"
  },
  "instructions": [
    {
      "name": "approveRefund",
      "docs": [
        "The other party consents; unreleased funds return to the client."
      ],
      "discriminator": [
        133,
        74,
        53,
        175,
        88,
        246,
        218,
        27
      ],
      "accounts": [
        {
          "name": "party",
          "signer": true
        },
        {
          "name": "agreement",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "agreement"
              }
            ]
          }
        },
        {
          "name": "destination",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "close",
      "docs": [
        "Client closes a settled (Completed/Refunded) or never-funded agreement.",
        "Any tokens left in the vault (e.g. unsolicited deposits) are swept to",
        "the client, the vault is closed, and both accounts' rent returns to the",
        "client."
      ],
      "discriminator": [
        98,
        165,
        201,
        177,
        108,
        65,
        206,
        96
      ],
      "accounts": [
        {
          "name": "client",
          "writable": true,
          "signer": true,
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "agreement",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "agreement"
              }
            ]
          }
        },
        {
          "name": "clientToken",
          "docs": [
            "Receives any tokens left in the vault."
          ],
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "fund",
      "docs": [
        "Deposit the full agreement total from the client into the vault."
      ],
      "discriminator": [
        218,
        188,
        111,
        221,
        152,
        113,
        174,
        7
      ],
      "accounts": [
        {
          "name": "client",
          "signer": true,
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "agreement",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "source",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "agreement"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": []
    },
    {
      "name": "initialize",
      "docs": [
        "Create an agreement and its empty vault. The client pays rent."
      ],
      "discriminator": [
        175,
        175,
        109,
        31,
        13,
        152,
        155,
        237
      ],
      "accounts": [
        {
          "name": "client",
          "writable": true,
          "signer": true
        },
        {
          "name": "freelancer",
          "docs": [
            "written, or used as a signer; payouts are constrained to token",
            "accounts whose `owner` equals this key."
          ]
        },
        {
          "name": "mint"
        },
        {
          "name": "agreement",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  97,
                  103,
                  114,
                  101,
                  101,
                  109,
                  101,
                  110,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "client"
              },
              {
                "kind": "arg",
                "path": "id"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "agreement"
              }
            ]
          }
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "id",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "commitment",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        },
        {
          "name": "amounts",
          "type": {
            "vec": "u64"
          }
        }
      ]
    },
    {
      "name": "release",
      "docs": [
        "Client approves a submitted milestone; its amount goes to the freelancer."
      ],
      "discriminator": [
        253,
        249,
        15,
        206,
        28,
        127,
        193,
        241
      ],
      "accounts": [
        {
          "name": "client",
          "signer": true,
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "agreement",
          "writable": true
        },
        {
          "name": "mint",
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "agreement"
              }
            ]
          }
        },
        {
          "name": "destination",
          "writable": true
        },
        {
          "name": "tokenProgram",
          "address": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
        }
      ],
      "args": [
        {
          "name": "index",
          "type": "u8"
        }
      ]
    },
    {
      "name": "requestRefund",
      "docs": [
        "Either party proposes refunding the remaining escrow to the client.",
        "Pauses submissions and releases until approved or withdrawn."
      ],
      "discriminator": [
        155,
        77,
        126,
        53,
        47,
        81,
        144,
        82
      ],
      "accounts": [
        {
          "name": "party",
          "signer": true
        },
        {
          "name": "agreement",
          "writable": true
        }
      ],
      "args": []
    },
    {
      "name": "submit",
      "docs": [
        "Freelancer records an immutable deliverable commitment for a milestone."
      ],
      "discriminator": [
        88,
        166,
        102,
        181,
        162,
        127,
        170,
        48
      ],
      "accounts": [
        {
          "name": "freelancer",
          "signer": true,
          "relations": [
            "agreement"
          ]
        },
        {
          "name": "agreement",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "index",
          "type": "u8"
        },
        {
          "name": "submissionHash",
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
      "name": "withdrawRefundRequest",
      "docs": [
        "The requester cancels their own pending refund request."
      ],
      "discriminator": [
        67,
        168,
        87,
        134,
        243,
        54,
        3,
        45
      ],
      "accounts": [
        {
          "name": "party",
          "signer": true
        },
        {
          "name": "agreement",
          "writable": true
        }
      ],
      "args": []
    }
  ],
  "accounts": [
    {
      "name": "agreement",
      "discriminator": [
        83,
        212,
        5,
        110,
        225,
        249,
        197,
        84
      ]
    }
  ],
  "events": [
    {
      "name": "agreementClosed",
      "discriminator": [
        98,
        116,
        128,
        9,
        99,
        60,
        131,
        78
      ]
    },
    {
      "name": "agreementCreated",
      "discriminator": [
        131,
        148,
        204,
        18,
        83,
        92,
        57,
        18
      ]
    },
    {
      "name": "agreementFunded",
      "discriminator": [
        3,
        226,
        171,
        220,
        62,
        93,
        176,
        91
      ]
    },
    {
      "name": "milestoneReleased",
      "discriminator": [
        49,
        225,
        91,
        223,
        34,
        165,
        109,
        181
      ]
    },
    {
      "name": "milestoneSubmitted",
      "discriminator": [
        242,
        19,
        75,
        99,
        12,
        28,
        19,
        33
      ]
    },
    {
      "name": "refundApproved",
      "discriminator": [
        76,
        250,
        79,
        131,
        17,
        218,
        143,
        0
      ]
    },
    {
      "name": "refundRequestWithdrawn",
      "discriminator": [
        151,
        175,
        162,
        67,
        242,
        184,
        97,
        118
      ]
    },
    {
      "name": "refundRequested",
      "discriminator": [
        216,
        146,
        84,
        109,
        155,
        235,
        169,
        179
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "sameParty",
      "msg": "Client and freelancer must be different wallets"
    },
    {
      "code": 6001,
      "name": "invalidFreelancer",
      "msg": "Freelancer must be a real wallet address"
    },
    {
      "code": 6002,
      "name": "invalidMilestoneCount",
      "msg": "An agreement needs between 1 and 8 milestones"
    },
    {
      "code": 6003,
      "name": "zeroAmount",
      "msg": "Every milestone amount must be greater than zero"
    },
    {
      "code": 6004,
      "name": "invalidCommitment",
      "msg": "Commitment hash cannot be all zeros"
    },
    {
      "code": 6005,
      "name": "freezeAuthority",
      "msg": "The token mint must not have a freeze authority"
    },
    {
      "code": 6006,
      "name": "overflow",
      "msg": "Arithmetic overflow"
    },
    {
      "code": 6007,
      "name": "alreadyFunded",
      "msg": "This agreement has already been funded"
    },
    {
      "code": 6008,
      "name": "notFunded",
      "msg": "This action needs a funded, unsettled agreement"
    },
    {
      "code": 6009,
      "name": "notClient",
      "msg": "Only the client can do this"
    },
    {
      "code": 6010,
      "name": "notFreelancer",
      "msg": "Only the freelancer can do this"
    },
    {
      "code": 6011,
      "name": "notParty",
      "msg": "Only the client or the freelancer can do this"
    },
    {
      "code": 6012,
      "name": "milestoneOutOfRange",
      "msg": "Milestone index is out of range"
    },
    {
      "code": 6013,
      "name": "alreadyReleased",
      "msg": "This milestone has already been paid"
    },
    {
      "code": 6014,
      "name": "notSubmitted",
      "msg": "The freelancer hasn't submitted this milestone yet"
    },
    {
      "code": 6015,
      "name": "alreadySubmitted",
      "msg": "This milestone has already been submitted"
    },
    {
      "code": 6016,
      "name": "wrongDestination",
      "msg": "The destination token account belongs to the wrong wallet"
    },
    {
      "code": 6017,
      "name": "insufficientEscrow",
      "msg": "The vault holds less than the amount due"
    },
    {
      "code": 6018,
      "name": "refundPending",
      "msg": "A refund request is pending; approve or withdraw it first"
    },
    {
      "code": 6019,
      "name": "noRefundRequest",
      "msg": "There is no pending refund request"
    },
    {
      "code": 6020,
      "name": "notRefundRequester",
      "msg": "Only the party who requested the refund can withdraw it"
    },
    {
      "code": 6021,
      "name": "cannotApproveOwnRequest",
      "msg": "The other party must approve your refund request"
    },
    {
      "code": 6022,
      "name": "nothingToRefund",
      "msg": "Nothing is left in escrow to refund"
    },
    {
      "code": 6023,
      "name": "notClosable",
      "msg": "Only settled or never-funded agreements can be closed"
    }
  ],
  "types": [
    {
      "name": "agreement",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "client",
            "type": "pubkey"
          },
          {
            "name": "freelancer",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "id",
            "docs": [
              "Random 32-byte id; part of the PDA seeds."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "commitment",
            "docs": [
              "SHA-256 of the canonical off-chain agreement metadata."
            ],
            "type": {
              "array": [
                "u8",
                32
              ]
            }
          },
          {
            "name": "totalAmount",
            "type": "u64"
          },
          {
            "name": "releasedAmount",
            "type": "u64"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "agreementStatus"
              }
            }
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "refundRequester",
            "type": {
              "option": "pubkey"
            }
          },
          {
            "name": "milestones",
            "type": {
              "vec": {
                "defined": {
                  "name": "milestone"
                }
              }
            }
          }
        ]
      }
    },
    {
      "name": "agreementClosed",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "client",
            "type": "pubkey"
          },
          {
            "name": "status",
            "type": {
              "defined": {
                "name": "agreementStatus"
              }
            }
          },
          {
            "name": "sweptAmount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "agreementCreated",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "client",
            "type": "pubkey"
          },
          {
            "name": "freelancer",
            "type": "pubkey"
          },
          {
            "name": "mint",
            "type": "pubkey"
          },
          {
            "name": "totalAmount",
            "type": "u64"
          },
          {
            "name": "milestoneCount",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "agreementFunded",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "agreementStatus",
      "type": {
        "kind": "enum",
        "variants": [
          {
            "name": "initialized"
          },
          {
            "name": "funded"
          },
          {
            "name": "completed"
          },
          {
            "name": "refunded"
          }
        ]
      }
    },
    {
      "name": "milestone",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "submitted",
            "type": "bool"
          },
          {
            "name": "released",
            "type": "bool"
          },
          {
            "name": "submissionHash",
            "docs": [
              "SHA-256 of the canonical deliverable (url + note); zero until submitted."
            ],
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
      "name": "milestoneReleased",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u8"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "releasedTotal",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "milestoneSubmitted",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "index",
            "type": "u8"
          },
          {
            "name": "submissionHash",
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
      "name": "refundApproved",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "approver",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          }
        ]
      }
    },
    {
      "name": "refundRequestWithdrawn",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "requester",
            "type": "pubkey"
          }
        ]
      }
    },
    {
      "name": "refundRequested",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "agreement",
            "type": "pubkey"
          },
          {
            "name": "requester",
            "type": "pubkey"
          }
        ]
      }
    }
  ]
};
