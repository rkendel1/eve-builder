#!/bin/bash
# Application B: FeltKit's tasks starter, with the same EVE agent definition, on port 3100.
cd /home/user/eve-builder/examples/tasks-app
export PATH=/opt/node26/bin:$PATH
exec env ANTHROPIC_API_KEY="$BENCH_API_KEY" EVE_MODEL="${EVE_MODEL_LIVE:-claude-sonnet-5-5}" npx feltkit dev --port 3100
