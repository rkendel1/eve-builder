#!/usr/bin/env bash
# Deploy the public demo (Multiplayer + the organization's EVE) to Fly as https://eve-builder.fly.dev.
# Needs FLY_API_TOKEN (or FLY_TOKEN). Model keys come from the environment and are staged as Fly secrets through
# stdin (never argv, never printed): ANTHROPIC_API_KEY (or BENCH_API_KEY) for EVE, AI_GATEWAY_API_KEY for FX.
# Optional: VERCEL_TOKEN, FELTDB_ACCOUNT (FELTDB_MANAGED_EMAIL=… FELTDB_MANAGED_PASSWORD=…: a Managed FeltDB application per
# deployment), DEPLOY_FELTDB (one application's KEY=value line), MEETINGS_EVE_KEY (EVE's agent key in Meetings).
set -euo pipefail
cd "$(dirname "$0")/.."
export FLY_API_TOKEN="${FLY_API_TOKEN:-${FLY_TOKEN:-}}"
[ -n "$FLY_API_TOKEN" ] || { echo "No FLY_API_TOKEN/FLY_TOKEN"; exit 1; }
APP=eve-builder
if ! command -v fly >/dev/null; then
  curl -fsSL https://fly.io/install.sh | sh >/dev/null
  export PATH="$HOME/.fly/bin:$PATH"
fi
fly version
fly auth whoami
[ -d node_modules ] || npm ci --no-audit --no-fund
npm run deploy:demo
fly status --app "$APP" >/dev/null 2>&1 || fly apps create "$APP" ${FLY_ORG:+--org "$FLY_ORG"}
PASS="${DEMO_ADMIN_PASSPHRASE:-$(head -c 18 /dev/urandom | base64 | tr -d '/+=')}"
{
  echo "ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY:-${BENCH_API_KEY:-}}"
  echo "EVE_MODEL=${EVE_MODEL:-claude-sonnet-5-5}"
  echo "FELTKIT_CREDENTIAL_AI_GATEWAY=${AI_GATEWAY_API_KEY:-}"
  echo "FX_MODEL=${FX_MODEL:-anthropic/claude-sonnet-5.5}"
  echo "MEETINGS_URL=https://meetings.fly.dev"
  echo "MEETINGS_PUBLIC_URL=https://meetings.fly.dev"
  echo "DEMO_ADMIN_PASSPHRASE=$PASS"
  [ -n "${VERCEL_TOKEN:-}" ] && echo "FELTKIT_CREDENTIAL_VERCEL=$VERCEL_TOKEN"
  [ -n "${DEPLOY_FELTDB:-}" ] && echo "FELTKIT_CREDENTIAL_DEPLOY_FELTDB=$DEPLOY_FELTDB"
  [ -n "${FELTDB_ACCOUNT:-}" ] && echo "FELTKIT_CREDENTIAL_FELTDB_ACCOUNT=$FELTDB_ACCOUNT"
  [ -n "${MEETINGS_EVE_KEY:-}" ] && echo "FELTKIT_CREDENTIAL_MEETINGS=$MEETINGS_EVE_KEY"
  true
} | fly secrets import --stage --app "$APP" >/dev/null
echo "secrets staged: $(fly secrets list --app "$APP" --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).map(x=>x.name||x.Name).join(", ")))')"
npx feltkit fly deploy
for i in $(seq 1 30); do curl -fsS "https://$APP.fly.dev/_feltkit/health" >/dev/null 2>&1 && break; sleep 10; done
curl -fsS "https://$APP.fly.dev/_fleet/" && echo && curl -fsS "https://$APP.fly.dev/_deployer/" && echo
