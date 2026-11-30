#!/bin/bash
# Meetings on :3400; its "Eve application" is Multiplayer (:3000), reached with the worker token Multiplayer issued.
cd /home/user/meetings
export PATH=/opt/node26/bin:$PATH
exec env EVE_APP_URL=http://127.0.0.1:3000 FELTKIT_CREDENTIAL_EVE="$(node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync("/tmp/claude-0/-home-user/cafa3b79-c825-54e4-bb56-dbc8298dd03c/scratchpad/video/meet-link.json","utf8")).token)')" npx feltkit dev --port 3400
