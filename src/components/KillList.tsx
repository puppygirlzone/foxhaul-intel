import type { Kill, Pilot } from "../core/kills.ts";
import { characterUrl, killUrl, systemUrl } from "../core/links.ts";

function shipTag(count: number): string {
  return count === 1 ? "1 ship" : `${count} ships`;
}

function isPod(kill: Kill): boolean {
  return kill.shipTypeId === 670 || kill.shipTypeId === 33328 || kill.shipName.startsWith("Capsule");
}

function when(time: string): string {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return time;
  const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
  const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(date);
  return `${day} ${clock} UTC`;
}

function PilotLink({ pilot, onOpen }: { pilot: Pilot; onOpen: (url: string) => void }) {
  if (!pilot.id) return null;
  return (
    <button type="button" className="link" onClick={() => onOpen(characterUrl(pilot.id!))}>
      {pilot.name ?? `Pilot ${pilot.id}`}
    </button>
  );
}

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
      {kills.length === 0 ? <p className="muted">No kills in this window.</p> : (
        <div className="kill-scroll">
          {kills.slice(0, 40).map((kill) => {
            const finalBlow = kill.attackers[0] ?? null;
            return (
              <article key={kill.id} className="kill">
                <div className="kill-top">
                  <button type="button" className="link kill-ship" onClick={() => onOpen(killUrl(kill.id))}>
                    {kill.shipName}
                  </button>
                  <time className="kill-time" dateTime={kill.time}>{when(kill.time)}</time>
                </div>
                <div className="hop-badges">
                  <span className="badge count">{shipTag(kill.ships)}</span>
                  {isPod(kill) ? <span className="badge muted">Pod</span> : null}
                  {kill.npc ? <span className="badge muted">NPC</span> : null}
                </div>
                <div className="pilot-row">
                  {kill.victim?.id ? <PilotLink pilot={kill.victim} onOpen={onOpen} /> : <span className="muted">No pilot</span>}
                  {finalBlow?.id ? (
                    <>
                      <span className="muted">by</span>
                      <PilotLink pilot={finalBlow} onOpen={onOpen} />
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
