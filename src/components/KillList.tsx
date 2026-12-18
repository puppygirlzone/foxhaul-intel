import type { Kill } from "../core/kills.ts";
import { characterUrl, killUrl, systemUrl } from "../core/links.ts";

export function KillList({
  systemName,
  systemId,
  kills,
  note,
  onOpen,
}: {
  systemName: string | null;
  systemId: number | null;
  kills: Kill[];
  note: string | null;
  onOpen: (url: string) => void;
}) {
  if (!systemName) return <p className="muted">Click a system to see the kills used for the check.</p>;
  return (
    <div className="kills">
      <div className="side-head">
        <h2>{systemName}</h2>
        {systemId ? (
          <button type="button" className="secondary" onClick={() => onOpen(systemUrl(systemId))}>
            Open on zKill
          </button>
        ) : null}
      </div>
      {note ? <p className="muted">{note}</p> : null}
      {kills.length === 0 ? <p className="muted">No kills in this window.</p> : null}
      {kills.slice(0, 40).map((kill) => (
        <article key={kill.id} className="kill">
          <button type="button" className="link" onClick={() => onOpen(killUrl(kill.id))}>
            {kill.shipName} · {kill.time.replace("T", " ").replace("Z", " UTC")}
          </button>
          <div className="pilot-row">
            {kill.victim?.id ? (
              <button type="button" className="link" onClick={() => onOpen(characterUrl(kill.victim!.id!))}>
                {kill.victim.name ?? `Pilot ${kill.victim.id}`}
              </button>
            ) : (
              <span className="muted">No victim pilot</span>
            )}
            {kill.attackers.map((attacker) =>
              attacker.id ? (
                <button key={attacker.id} type="button" className="link" onClick={() => onOpen(characterUrl(attacker.id!))}>
                  {attacker.name ?? `Pilot ${attacker.id}`}
                </button>
              ) : null,
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
