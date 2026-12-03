#!/usr/bin/env bash
# The third-party programs the guardian suite runs against, dumped from mainnet so the tests
# exercise the binaries real wallets use, not a re-build of their source:
#   - Squads v4 (immutable on mainnet) and its global ProgramConfig account, which
#     `multisig_create_v2` reads for the creation fee and treasury
#   - Swig (upgradeable on mainnet: re-run this to test against what is deployed today)
# Output is gitignored. scripts/test-validator.sh loads it.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=tests/fixtures/programs
CLUSTER=${CLUSTER:-m}
mkdir -p "$OUT"
solana program dump -u "$CLUSTER" SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf "$OUT/squads_v4.so"
solana account -u "$CLUSTER" BSTq9w3kZwNwpBXJEvTZz2G9ZTNyKBvoSeXMvwb4cNZr --output json -o "$OUT/squads_program_config.json"
solana program dump -u "$CLUSTER" swigypWHEksbC64pWKwah1WTeh9JXwx8H1rJHLdbQMB "$OUT/swig.so"
sha256sum "$OUT"/*.so
