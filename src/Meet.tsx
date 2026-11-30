import { useState } from "react";
import { useFeltKit, useMutation, useQueryState } from "@feltdb/feltkit/react";
import { api } from "../feltkit/_generated/api";
import type { useToasts } from "./ui";
type Toasts = ReturnType<typeof useToasts>;

/**
 * Connect this workspace to the organization's Meetings (a separate application). The admin gets Meetings' token here
 * once (it goes into Meetings' credential custody as credential-ref:eve) and the connect grant (recorded when EVE is
 * registered as one of the organization's agents there). Revoking here ends Meetings' access at its next call.
 */
export function MeetingsConnection({ canManage, toasts }: { canManage: boolean; toasts: Toasts }) {
  const client = useFeltKit();
  const status = useQueryState(api.meet.status, {});
  const apps = useQueryState(api.meet.apps, {});
  const chans = useQueryState(api.channels.list, {});
  const connect = useMutation(api.meet.connect);
  const disconnect = useMutation(api.meet.disconnect);
  const [channelId, setChannelId] = useState("");
  const [secret, setSecret] = useState<{ token: string; connectorGrant: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const link = status.data?.link;
  const rooms = ((chans.data ?? []) as any[]).filter((c) => c.kind === "public" || c.kind === "private");
  const go = async () => {
    setBusy(true);
    try {
      const r: any = await connect({ channelId: channelId || rooms[0]?.id });
      // FeltKit resolves a worker into this workspace only through its membership.
      await client.addMember(r.worker, "meetings-link");
      setSecret({ token: r.token, connectorGrant: r.connectorGrant });
    } catch (e) { toasts.error(e); } finally { setBusy(false); }
  };
  return (
    <section className="fk-section agent-box">
      <h3>Meetings</h3>
      <p className="muted small">The organization's Meetings is its own application ({apps.data?.meetings.url ?? "…"}), with its own people and records. Connected, a host there can add EVE to a meeting: EVE attends with meeting-scoped access only, proposes decisions for people to confirm, records action items, and posts work people ask for into a room here, where its person hands it over. Nothing in a meeting starts work here on its own.</p>
      {link ? (
        <div className="small">
          <p>Connected by {link.connectedBy.name ?? link.connectedBy.id} · requests go to <strong>#{link.channelName}</strong> · Meetings may call <code>{link.capabilities.meetings.join(", ")}</code> · EVE in meetings may call <code>{link.capabilities.eve.join(", ")}</code>.</p>
          {(status.data?.sessions ?? []).length ? <ul className="ef-targets">{status.data!.sessions.map((x: any) => <li key={x.sessionId}><strong>{x.title}</strong> <span className="muted">{x.code} · added by {x.requestedBy.name} · {x.endedAt ? "ended" : "attending"}</span></li>)}</ul> : null}
          {canManage ? <button className="ghost small" onClick={() => void disconnect({}).then(() => setSecret(null), toasts.error)}>Disconnect Meetings</button> : null}
        </div>
      ) : canManage ? (
        <div className="ef-target-form">
          <select value={channelId} onChange={(e) => setChannelId(e.target.value)} aria-label="Room for requests from meetings">
            {rooms.map((c) => <option key={c.id} value={c.id}>#{c.name}</option>)}
          </select>
          <button className="small" disabled={busy || !rooms.length} onClick={() => void go()}>{busy ? "Connecting…" : "Connect Meetings"}</button>
        </div>
      ) : <p className="muted small">Not connected. An admin connects it.</p>}
      {secret ? (
        <div className="ef-secret small">
          <p><strong>Shown once.</strong> In Meetings: store the token as its <code>eve</code> credential (<code>FELTKIT_CREDENTIAL_EVE</code>, with <code>EVE_APP_URL</code> set to this app's URL), and register EVE (principal <code>eve</code>, connector Eve) with this connect grant.</p>
          <label>Token <input readOnly value={secret.token} onFocus={(e) => e.currentTarget.select()} /></label>
          <label>Connect grant <input readOnly value={secret.connectorGrant} onFocus={(e) => e.currentTarget.select()} /></label>
          <button className="ghost small" onClick={() => setSecret(null)}>Done</button>
        </div>
      ) : null}
    </section>
  );
}
