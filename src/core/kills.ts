export type Pilot = {
  id: number | null;
  name: string | null;
};

export type Kill = {
  id: number;
  time: string;
  systemId: number;
  shipTypeId: number;
  shipName: string;
  victim: Pilot | null;
  position: { x: number; y: number; z: number } | null;
  attackers: Pilot[];
  /** Victim plus every attacker entry. Each entry is one ship. */
  ships: number;
  npc: boolean;
};

export type GatePoint = {
  systemId: number;
  x: number;
  y: number;
  z: number;
};

export type ThreatLabel = "Haul loss" | "Camp" | "Gate fight" | "Not checked";

export type SystemThreat = {
  systemId: number;
  level: "clear" | "caution" | "danger" | "unchecked";
  labels: ThreatLabel[];
};

/** Kills within this distance of a stargate count as on-gate. EVE coordinates are meters. */
export const CAMP_RADIUS_METERS = 150_000;

const LABELS: ThreatLabel[] = ["Haul loss", "Camp", "Gate fight", "Not checked"];

export function isPlayerKill(kill: Kill): boolean {
  if (kill.npc) return false;
  return kill.attackers.some((pilot) => pilot.id !== null);
}

function distance(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function scoreSystem(
  systemId: number,
  kills: Kill[],
  gates: GatePoint[],
  isHaulShip: (shipTypeId: number) => boolean,
  isShip: (shipTypeId: number) => boolean,
  checked: boolean,
): SystemThreat {
  const labels: ThreatLabel[] = [];
  const playerKills = checked || kills.length > 0 ? kills.filter(isPlayerKill) : [];
  if (playerKills.some((kill) => isHaulShip(kill.shipTypeId))) labels.push("Haul loss");

  const nearGate = new Map<number, number>();
  for (const kill of playerKills) {
    if (!kill.position || !isShip(kill.shipTypeId)) continue;
    gates.forEach((gate, index) => {
      if (gate.systemId !== systemId) return;
      if (distance(kill.position!, gate) <= CAMP_RADIUS_METERS) {
        nearGate.set(index, (nearGate.get(index) ?? 0) + 1);
      }
    });
  }
  let busiest = 0;
  for (const count of nearGate.values()) busiest = Math.max(busiest, count);
  if (busiest >= 3) labels.push("Camp");
  else if (busiest >= 1) labels.push("Gate fight");

  if (!checked) labels.push("Not checked");
  let level: SystemThreat["level"] = "clear";
  if (labels.includes("Haul loss") || labels.includes("Camp")) level = "danger";
  else if (labels.includes("Gate fight")) level = "caution";
  else if (!checked) level = "unchecked";
  return { systemId, level, labels };
}

export function scoreRoute(
  systemIds: number[],
  killsBySystem: Map<number, Kill[]>,
  gatesBySystem: Map<number, GatePoint[]>,
  isHaulShip: (shipTypeId: number) => boolean,
  isShip: (shipTypeId: number) => boolean,
  failed: ReadonlySet<number>,
): Map<number, SystemThreat> {
  const threats = new Map<number, SystemThreat>();
  for (const systemId of systemIds) {
    threats.set(
      systemId,
      scoreSystem(
        systemId,
        killsBySystem.get(systemId) ?? [],
        gatesBySystem.get(systemId) ?? [],
        isHaulShip,
        isShip,
        !failed.has(systemId),
      ),
    );
  }
  return threats;
}

export function threatWord(threat: SystemThreat | undefined): ThreatLabel | null {
  if (!threat) return null;
  for (const label of LABELS) {
    if (label !== "Not checked" && threat.labels.includes(label)) return label;
  }
  if (threat.labels.includes("Not checked")) return "Not checked";
  return null;
}
