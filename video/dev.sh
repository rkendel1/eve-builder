#!/bin/bash
# The recording's server: live EVE (Anthropic, Bench key), live FX (AI Gateway), stand-in Vercel CLI with placeholder credentials.
cd /home/user/eve-builder
export PATH=/opt/node26/bin:$PATH
exec env ANTHROPIC_API_KEY="$BENCH_API_KEY" EVE_MODEL="${EVE_MODEL_LIVE:-claude-sonnet-5-5}" \
  FELTKIT_CREDENTIAL_AI_GATEWAY="$AI_GATEWAY_API_KEY" FX_MODEL="${FX_MODEL:-anthropic/claude-sonnet-5.5}" \
  FELTKIT_VERCEL_CLI=/home/user/eve-builder/scripts/fake-vercel/vercel \
  FELTKIT_CREDENTIAL_VERCEL=placeholder-vercel-token-1234 \
  FELTKIT_CREDENTIAL_DEPLOY_FELTDB="FELTDB_URL=https://feltdb.example.test FELTDB_APPLICATION_ID=app_demo FELTDB_TOKEN=placeholder-feltdb-token-5678" \
  FELTKIT_CREDENTIAL_MEETINGS="$(cat /tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video/meetings-eve.token)" MEETINGS_URL=http://127.0.0.1:3400 \
  npx feltkit dev --port 3000
