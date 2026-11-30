/**
 * EVE in the organization's Meetings (feltkit/meet.ts): the connection an admin makes, the exact authority each side
 * receives, and the refusals around it, against real FeltDB, real authorization and FeltKit's HTTP server (/appport,
 * the way Meetings calls). EVE's session itself (ctx.agent.startSession) needs the eve agent running: the deployed and
 * local end-to-end runs cover it (scripts/meetings-e2e.mjs).
 */
import assert from "node:assert/strict";
import { api } from "../feltkit/_generated/api.js";
import { ADA, actor, rejects, serve, setup, wtest as test } from "./helpers.js";

const MEETINGS_CAPS = ["eve.meetings.join", "eve.meetings.notify", "eve.meetings.leave"];
const EVE_CAPS = ["meet.attend", "meet.feed", "meet.say", "meet.propose", "meet.decisions", "meet.actions", "meet.assign", "meet.evidence", "meet.request"];

/** Acme with EVE's worker registered (as FeltKit's activation does) and a member. */
async function world() {
  const s = await setup();
  const eveWorker = `worker:eve-eve-${s.ws}`.replace(/[^A-Za-z0-9_.:-]/g, "-");
  await s.t.runtime.workers.register({ name: eveWorker.slice("worker:".length), roles: ["eve"], ttlMs: 60_000, by: { ...ADA, tenant: { id: s.ws } } as any });
  return { ...s, eveWorker };
}

const appport = async (url: string, token: string | null, capability: string, input: unknown, grantRef?: string) => {
  const r = await fetch(`${url}/appport`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ protocol: "appport/1", type: "request", requestId: `t_${Math.random().toString(36).slice(2)}`, capability: { name: capability, version: 1 }, ...(grantRef ? { invocation: { grantRef } } : {}), input }),
  });
  return r.json() as Promise<any>;
};

test("connect: admins only, EVE must be active, and each side gets exactly its capabilities", async () => {
  const s = await setup();
  const general = s.general;
  try {
    await rejects(s.grace.mutation(api.meet.connect, { channelId: general }), "FORBIDDEN");
    await rejects(s.ada.mutation(api.meet.connect, { channelId: general }), "FAILED_PRECONDITION");
  } finally { await s.t.close(); }
  const w = await world();
  try {
    const r: any = await w.ada.mutation(api.meet.connect, { channelId: w.general });
    assert.ok(r.token && r.connectorGrant && r.eveDelegation && r.worker.startsWith("worker:meetings-"));
    const toMeetings = await w.t.runtime.workers.grantsOf(r.worker);
    assert.deepEqual(toMeetings.map((g: any) => [g.ref, g.state, [...g.capabilities].sort()]), [[r.connectorGrant, "active", [...MEETINGS_CAPS].sort()]]);
    assert.equal(toMeetings[0].actor.id, "ada");
    const toEve = (await w.t.runtime.workers.grantsOf(w.eveWorker)).filter((g: any) => g.ref === r.eveDelegation);
    assert.deepEqual([...toEve[0].capabilities].sort(), [...EVE_CAPS].sort());
    assert.ok(!toEve[0].capabilities.some((c: string) => c.startsWith("fleet.") || c.startsWith("deploy.")), "attending a meeting grants no execution or deployment");
    // The status a member reads carries references, never the token.
    const st: any = await w.grace.query(api.meet.status, {});
    assert.equal(st.link.connectorGrant, r.connectorGrant);
    assert.ok(!JSON.stringify(st).includes(r.token));
    // Reconnecting replaces the connection: the old worker and EVE's old delegation stop.
    const again: any = await w.ada.mutation(api.meet.connect, { channelId: w.general });
    assert.notEqual(again.worker, r.worker);
    assert.equal(await w.t.runtime.workers.activeWorker(r.worker), null);
    assert.equal((await w.t.runtime.workers.grantsOf(w.eveWorker)).find((g: any) => g.ref === r.eveDelegation)!.state, "revoked");
    // Disconnecting revokes everything.
    assert.equal(await w.ada.mutation(api.meet.disconnect, {}), true);
    assert.equal(await w.t.runtime.workers.activeWorker(again.worker), null);
    assert.equal((await w.grace.query(api.meet.status, {})).link, null);
  } finally { await w.t.close(); }
});

test("Meetings' worker over /appport: only eve.meetings.*, only under its grant; people cannot call either side", async () => {
  const w = await world();
  const server = await serve(w.t);
  try {
    const r: any = await w.ada.mutation(api.meet.connect, { channelId: w.general });
    // Not yet a member of the workspace: FeltKit gives the worker no tenant, so nothing here exists for it.
    let out = await appport(server.url, r.token, "eve.meetings.notify", { code: "abc-defg-hij", entries: [] }, r.connectorGrant);
    assert.equal(out.ok, false);
    await w.t.tenancy!.addPrincipal(await actor(w.t, w.ws, ADA), { id: r.worker, type: "agent", displayName: "Meetings", roles: ["meetings-link"] } as any, "meetings-link");
    // Under its grant it reaches the capability (and is told EVE attends no such meeting).
    out = await appport(server.url, r.token, "eve.meetings.notify", { code: "abc-defg-hij", entries: [] }, r.connectorGrant);
    assert.equal(out.ok, false);
    assert.equal(out.error.code, "NOT_FOUND", JSON.stringify(out.error));
    assert.match(out.error.message, /not attending/);
    // Without its grant: refused before the function runs.
    out = await appport(server.url, r.token, "eve.meetings.notify", { code: "abc-defg-hij", entries: [] });
    assert.equal(out.ok, false);
    assert.equal(out.error.code, "FORBIDDEN");
    // EVE's meeting capabilities are not Meetings': refused even under its grant.
    out = await appport(server.url, r.token, "meet.say", { code: "abc-defg-hij", text: "hello" }, r.connectorGrant);
    assert.equal(out.ok, false);
    assert.equal(out.error.code, "FORBIDDEN");
    // Nor execution or deployment.
    out = await appport(server.url, r.token, "deploy.preview", { taskId: "x", targetId: "y" }, r.connectorGrant);
    assert.equal(out.ok, false);
    // After disconnect, its token is dead.
    await w.ada.mutation(api.meet.disconnect, {});
    out = await appport(server.url, r.token, "eve.meetings.notify", { code: "abc-defg-hij", entries: [] }, r.connectorGrant);
    assert.equal(out.ok, false);
    assert.ok(["UNAUTHORIZED", "FORBIDDEN"].includes(out.error.code), out.error.code);
    // A person who holds the permissions still cannot speak as EVE in Meetings, or start EVE as if Meetings asked.
    await rejects(w.ada.action(api.meet.say, { code: "abc-defg-hij", text: "I am EVE" }), "FORBIDDEN");
    await rejects(w.ada.action(api.meet.join, { code: "abc-defg-hij", title: "x", requestedBy: { id: "ada", name: "Ada" } }), "FORBIDDEN");
    await rejects(w.grace.action(api.meet.request, { code: "abc-defg-hij", title: "x", text: "Build something big for me" }), "FORBIDDEN");
  } finally { await server.close(); await w.t.close(); }
});
