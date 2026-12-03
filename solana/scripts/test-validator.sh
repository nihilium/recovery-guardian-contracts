#!/usr/bin/env bash
# A local validator with the guardian suite's third-party programs, on a free gossip port
# (see README: anchor's own validator dies misleadingly when 8000 is taken). Then:
#   anchor test --skip-build --skip-local-validator
set -euo pipefail
cd "$(dirname "$0")/.."
P=tests/fixtures/programs
[ -f "$P/squads_v4.so" ] || scripts/fetch-test-programs.sh
exec solana-test-validator --ledger "${LEDGER:-/tmp/nihilium-test-ledger}" --gossip-port "${GOSSIP_PORT:-8010}" --reset --quiet \
  --bpf-program G6fjmpEyDTDSQNW3zmVdgV51yuEEh2Gdf2AUBoZBJh4K target/deploy/nihilium_recovery_vault.so \
  --bpf-program 6ekzwBXcK2raT935BLLc7HidWFuYdZNDA9Uf8dYAjR43 target/deploy/nihilium_recovery_guardian.so \
  --bpf-program SQDS4ep65T869zMMBKyuUq6aD6EgTu8psMjkvj52pCf "$P/squads_v4.so" \
  --bpf-program swigypWHEksbC64pWKwah1WTeh9JXwx8H1rJHLdbQMB "$P/swig.so" \
  --account BSTq9w3kZwNwpBXJEvTZz2G9ZTNyKBvoSeXMvwb4cNZr "$P/squads_program_config.json"
