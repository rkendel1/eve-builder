# EVE in Meetings

One organization, two applications, one EVE. **Multiplayer** (this app) and **Meetings**
([rkendel1/meetings](https://github.com/rkendel1/meetings)) are independent FeltKit applications, each with its own
URL, people and data. The organization's EVE runs with this deployment (it serves Multiplayer too). Meetings connects
to that EVE as its "Eve application" over AppPort, through grants a person issued here.

## What happens

1. A host in Meetings adds EVE to a meeting. Meetings calls `eve.meetings.join` here. EVE's session starts under the
   delegation an admin of this workspace issued for meetings (`ctx.agent.startSession`; the origin is recorded).
2. People talk. Meetings delivers new lines with `eve.meetings.notify`; EVE treats them as data. In the meeting, EVE
   can only attend, read, speak, propose decisions (people confirm them), and record action items and evidence.
3. Someone asks EVE to build or deploy something. EVE records the action item and posts a request in a Multiplayer
   room (`meet.request`) for the person she acts for. **Nothing runs yet.**
4. That person clicks **Hand it to EVE** in Multiplayer. Only then does EVE work, under their own grant: FX workers in
   unkernel machines, checks EVE runs herself, and the `deploy.preview` capability people use too.
5. When the deployment is ready, EVE links its URL and the Multiplayer request to the meeting's action item
   (`meet.evidence`). She never marks it done: its owner does.

| Who | May call | Granted by |
|---|---|---|
| Meetings (`worker:meetings-…`, role `meetings-link`) | `eve.meetings.join`, `.notify`, `.leave` | the admin who connected it |
| EVE in a meeting | `meet.attend`, `.feed`, `.say`, `.propose`, `.decisions`, `.actions`, `.assign`, `.evidence`, `.request` | the same admin, separately |
| EVE on a handed-over request | `fleet.*`, `deploy.*` (production still needs approval of the exact call) | the person who handed it over |

`meet.*` and `eve.meetings.*` answer only workers under a grant (`visibility: "worker"`): a person here cannot speak as
EVE in Meetings, or start EVE as if Meetings had asked. In Meetings, EVE holds only Meetings' `agent` role, in
meetings a host added her to. Disconnecting (Workspace settings → Meetings) revokes Meetings' worker and both grants.

## Connect them (production)

In **Multiplayer** (`https://eve-builder.fly.dev`), as an admin of the workspace:

1. Workspace settings → **Meetings** → choose the room for requests → **Connect Meetings**. Copy the token and the
   connect grant (shown once).

In **Meetings** (`https://meetings.fly.dev`), as its operator:

2. Secrets: `EVE_APP_URL=https://eve-builder.fly.dev`, `FELTKIT_CREDENTIAL_EVE=<token from 1>`, and
   `MULTIPLAYER_URL=https://eve-builder.fly.dev` (the header's link back).
3. As an admin: Settings → Agents → register principal `eve`, name EVE, connector **Eve**, connect grant from 1.
4. Give EVE an identity there: an API key with the `agent` role (Studio → Services → API keys), or
   `npx feltkit session create --env production --type agent --id eve --role agent --name EVE`.

Back in **Multiplayer**'s deployment:

5. Secrets: `MEETINGS_URL=https://meetings.fly.dev`, `FELTKIT_CREDENTIAL_MEETINGS=<EVE's key from 4>`.

Development: Meetings on `:3400` (`npx feltkit dev --port 3400`, with `EVE_APP_URL=http://127.0.0.1:3000` and
`FELTKIT_CREDENTIAL_EVE`), Multiplayer on `:3000` with `FELTKIT_CREDENTIAL_MEETINGS`.

## Tests

`tests/meet.test.ts`: only admins connect, EVE must be active, each side receives exactly its capabilities (no
`fleet.*`/`deploy.*` for attending), reconnecting and disconnecting revoke, and over `/appport` Meetings' worker
reaches `eve.meetings.*` only under its grant and only as a member, never `meet.*` or `deploy.*`; people are refused on
both sides. EVE's live session needs the agent running and a model; it is exercised by the end-to-end runs.
