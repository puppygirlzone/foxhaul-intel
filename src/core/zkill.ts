import type { Kill, Pilot } from "./kills.ts";

export const KILL_WINDOWS = [
  { seconds: 3600, label: "1 hour" },
  { seconds: 6 * 3600, label: "6 hours" },
  { seconds: 24 * 3600, label: "24 hours" },
  { seconds: 72 * 3600, label: "72 hours" },
  { seconds: 7 * 24 * 3600, label: "7 days" },
] as const;

export type KillWindow = (typeof KILL_WINDOWS)[number]["seconds"];

export function windowLabel(seconds: number): string {
  const found = KILL_WINDOWS.find((entry) => entry.seconds === seconds);
  return found ? found.label : "chosen window";
}

export function isKillWindow(seconds: number): seconds is KillWindow {
  return KILL_WINDOWS.some((entry) => entry.seconds === seconds);
}

export function zkillSystemUrl(systemId: number, pastSeconds: number): string {
  if (!Number.isInteger(systemId) || systemId <= 0 || systemId > 2_147_483_647) {
    throw new Error("bad system id");
  }
  if (!isKillWindow(pastSeconds)) throw new Error("bad kill window");
  return `https://zkillboard.com/api/kills/solarSystemID/${systemId}/pastSeconds/${pastSeconds}/`;
}

export function redisqUrl(queueId: string): string {
  if (!/^[A-Za-z0-9-]{8,64}$/.test(queueId)) throw new Error("bad queue id");
  return `https://zkillredisq.zkillboard.com/listen.php?queueID=${queueId}&ttw=10`;
}

function pilot(id: unknown, name: string | null = null): Pilot | null {
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0) return null;
  return { id, name };
}

function position(value: unknown): Kill["position"] {
  if (!value || typeof value !== "object") return null;
  const row = value as { x?: unknown; y?: unknown; z?: unknown };
  if (typeof row.x !== "number" || typeof row.y !== "number" || typeof row.z !== "number") return null;
  return { x: row.x, y: row.y, z: row.z };
}

export function parseKillmail(raw: unknown, shipName: (typeId: number) => string = (id) => `Ship ${id}`): Kill | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as {
    killmail_id?: unknown;
    killID?: unknown;
    killmail_time?: unknown;
    solar_system_id?: unknown;
    victim?: {
      character_id?: unknown;
      ship_type_id?: unknown;
      position?: unknown;
    };
    attackers?: Array<{ character_id?: unknown; final_blow?: unknown }>;
    zkb?: { npc?: unknown };
  };
  const id = typeof row.killmail_id === "number" ? row.killmail_id : row.killID;
  if (typeof id !== "number" || typeof row.killmail_time !== "string" || typeof row.solar_system_id !== "number") {
    return null;
  }
  const shipTypeId = row.victim && typeof row.victim.ship_type_id === "number" ? row.victim.ship_type_id : 0;
  const attackers: Pilot[] = [];
  const rawAttackers = Array.isArray(row.attackers) ? row.attackers : [];
  const ordered = [...rawAttackers].sort((a, b) => Number(b.final_blow === true) - Number(a.final_blow === true));
  for (const attacker of ordered) {
    const parsed = pilot(attacker.character_id);
    if (parsed) attackers.push(parsed);
  }
  const ships = (shipTypeId > 0 ? 1 : 0) + rawAttackers.length;
  return {
    id,
    time: row.killmail_time,
    systemId: row.solar_system_id,
    shipTypeId,
    shipName: shipName(shipTypeId),
    victim: row.victim ? pilot(row.victim.character_id) : null,
    position: row.victim ? position(row.victim.position) : null,
    attackers,
    ships,
    npc: row.zkb?.npc === true,
  };
}

export function parseKillList(body: string, shipName?: (typeId: number) => string): { ok: true; kills: Kill[] } | { ok: false; message: string } {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return { ok: false, message: "zKillboard returned something that was not JSON." };
  }
  if (data && typeof data === "object" && !Array.isArray(data) && "error" in data) {
    return { ok: false, message: "zKillboard rejected the request." };
  }
  if (!Array.isArray(data)) return { ok: false, message: "zKillboard returned an unexpected payload." };
  const kills: Kill[] = [];
  for (const row of data) {
    const kill = parseKillmail(row, shipName);
    if (kill) kills.push(kill);
  }
  return { ok: true, kills };
}

export function parseRedisq(body: string, shipName?: (typeId: number) => string): Kill | null {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || !("package" in data)) return null;
  const pack = (data as { package: unknown }).package;
  if (!pack || typeof pack !== "object") return null;
  const row = pack as { killID?: unknown; killmail?: unknown; zkb?: unknown };
  if (!row.killmail || typeof row.killmail !== "object") return null;
  return parseKillmail({ ...(row.killmail as object), killID: row.killID, zkb: row.zkb }, shipName);
}

export function characterIds(kills: Kill[]): number[] {
  const ids = new Set<number>();
  for (const kill of kills) {
    if (kill.victim?.id) ids.add(kill.victim.id);
    for (const attacker of kill.attackers) {
      if (attacker.id) ids.add(attacker.id);
    }
  }
  return [...ids];
}

export function parseNames(body: string): Map<number, string> {
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return new Map();
  }
  if (!Array.isArray(data)) return new Map();
  const names = new Map<number, string>();
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const record = row as { id?: unknown; name?: unknown };
    if (typeof record.id === "number" && typeof record.name === "string" && record.name.trim()) {
      names.set(record.id, record.name);
    }
  }
  return names;
}

export function attachNames(kills: Kill[], names: Map<number, string>): Kill[] {
  const apply = (pilot: Pilot | null): Pilot | null => {
    if (!pilot?.id) return pilot;
    return { id: pilot.id, name: names.get(pilot.id) ?? pilot.name };
  };
  return kills.map((kill) => ({
    ...kill,
    victim: apply(kill.victim),
    attackers: kill.attackers.map((attacker) => apply(attacker) ?? attacker),
  }));
}

export type Fetcher = (url: string, init?: { method?: "GET" | "POST"; body?: string }) => Promise<{ status: number; body: string }>;

export async function mapPool<T, R>(items: T[], limit: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Math.min(Math.max(limit, 1), items.length);
  async function run(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  if (items.length === 0) return results;
  await Promise.all(Array.from({ length: runners }, () => run()));
  return results;
}

export async function fetchRouteKills(
  systemIds: number[],
  pastSeconds: number,
  fetcher: Fetcher,
  shipName: (typeId: number) => string,
  onProgress?: (done: number, total: number) => void,
): Promise<{ kills: Map<number, Kill[]>; failed: Set<number> }> {
  const unique = [...new Set(systemIds)];
  const kills = new Map<number, Kill[]>();
  const failed = new Set<number>();
  let done = 0;
  await mapPool(unique, 4, async (systemId) => {
    try {
      const response = await fetcher(zkillSystemUrl(systemId, pastSeconds));
      const parsed = response.status === 200 ? parseKillList(response.body, shipName) : { ok: false as const, message: "status" };
      if (parsed.ok) kills.set(systemId, parsed.kills);
      else failed.add(systemId);
    } catch {
      failed.add(systemId);
    }
    done += 1;
    onProgress?.(done, unique.length);
  });
  return { kills, failed };
}
