/**
 * EVE in this application: the same eve agent Multiplayer runs, operating here only through this application's
 * capabilities, under the work grant of the person who asks. This panel starts a session as that person and shows
 * what eve recorded: each capability it called, with this application's answer, and its report.
 */
import { useEffect, useState } from "react";
import type { EveAgentStatus, EveFact } from "@feltdb/feltkit/client";
import { useFeltKit } from "@feltdb/feltkit/react";

type Call = { id: string; tool: string; input: unknown; outcome?: string; detail?: string };

function read(facts: EveFact[]) {
  const calls = new Map<string, Call>();
  let reply = "";
  let working = false;
  for (const f of facts) {
    const d: any = f.data ?? {};
    if (f.type === "turn.started") working = true;
    if (f.type === "turn.settled") working = false;
    if (f.type === "call.requested") calls.set(d.callId, { id: d.callId, tool: d.capability?.name ?? "tool", input: d.input });
    if (f.type === "call.settled" && calls.get(d.callId)) {
      const c = calls.get(d.callId)!;
      c.outcome = d.outcome;
      const raw = d.outcome === "completed" ? d.output : d.error ?? d.output;
      c.detail = (typeof raw === "string" ? raw : JSON.stringify(raw ?? "")).slice(0, 140);
    }
    if (f.type === "content.completed" && d.kind === "text" && d.phase === "reply" && d.value) reply = String(d.value);
  }
  return { calls: [...calls.values()], reply, working };
}

export function EvePanel({ onError }: { onError: (e: unknown) => void }) {
  const client = useFeltKit();
  const [status, setStatus] = useState<EveAgentStatus | null>(null);
  const [text, setText] = useState("");
  const [session, setSession] = useState<string | null>(null);
  const [facts, setFacts] = useState<EveFact[]>([]);
  useEffect(() => { void client.eve("eve").status().then(setStatus, () => undefined); }, [client]);
  useEffect(() => session ? client.eve("eve").follow(session, setFacts, () => undefined) : undefined, [client, session]);
  const ask = async () => {
    try {
      const { sessionId } = await client.eve("eve").start(text.trim());
      setFacts([]);
      setSession(sessionId);
    } catch (e) { onError(e); }
  };
  const { calls, reply, working } = read(facts);
  return (
    <aside className="eve" aria-label="EVE">
      <div className="eve-head">
        <span className="eve-mark" aria-hidden>◆</span>
        <strong>EVE</strong>
        <span className="muted eve-sub">{status ? (status.activated ? "works here through this app's capabilities" : "not activated here") : "…"}</span>
      </div>
      {status ? (
        <div className="eve-caps">
          {status.capabilities.map((c) => <span key={c.capability} className={`eve-cap ${c.allowed ? "" : "no"}`} title={c.allowed ? "You may call it, so EVE may for you" : "You may not call it, so EVE cannot for you"}>{c.capability}</span>)}
        </div>
      ) : null}
      <textarea className="eve-input" rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask EVE to do something in this app…" />
      <button className="primary" disabled={!text.trim() || working || !status?.activated} onClick={() => void ask()}>{working ? "EVE is working…" : "Ask EVE"}</button>
      {calls.length ? (
        <ol className="eve-calls">
          {calls.map((c) => (
            <li key={c.id} className={c.outcome === "completed" ? "ok" : c.outcome ? "bad" : "run"}>
              <code>{c.tool.replace("_", ".")}</code> <span className="muted">{JSON.stringify(c.input).slice(0, 80)}</span>
              <div className="eve-out">{c.outcome ? `${c.outcome === "completed" ? "✓" : "✗"} ${c.detail}` : "…"}</div>
            </li>
          ))}
        </ol>
      ) : null}
      {reply ? <div className="eve-reply">{reply}</div> : null}
    </aside>
  );
}
