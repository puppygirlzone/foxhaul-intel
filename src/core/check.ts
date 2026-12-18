import { resolvePlayerStructure, type StructureAnswer, type StructureClient, type StructureOption } from "./acl.ts";
import { dockReport, type DockReport } from "./docks.ts";
import type { Kill, SystemThreat } from "./kills.ts";
import { scoreRoute } from "./kills.ts";
import { parseAvoidList, parseHopList } from "./parse-route.ts";
import type { RouteMode, RouteSystem } from "./route.ts";
import { shipPhrase, type ShipClass } from "./ships.ts";
import type { Universe } from "./universe.ts";
import { routeVerdict, type Verdict } from "./verdict.ts";
import { fetchRouteKills, windowLabel, type Fetcher } from "./zkill.ts";

export type ReadyRoute = {
  path: RouteSystem[];
  jumps: number;
  gaps: string[];
  modeLabel: string;
  verdict: Verdict;
  threats: Map<number, SystemThreat>;
  kills: Map<number, Kill[]>;
  pickup: DockReport;
  dropoff: DockReport;
  fetchedAt: string;
  shipNote: string | null;
  summary: string;
  failed: number[];
};

export type CheckResult =
  | { kind: "error"; message: string }
  | { kind: "choose"; end: "from" | "to"; options: StructureOption[] }
  | { kind: "ready"; route: ReadyRoute };

type Endpoint = {
  label: string;
  system: RouteSystem;
  dock: DockReport;
};

async function resolveEndpoint(
  text: string,
  ship: ShipClass,
  universe: Universe,
  client: StructureClient | null,
): Promise<{ kind: "endpoint"; endpoint: Endpoint } | { kind: "choose"; options: StructureOption[] } | { kind: "error"; message: string }> {
  const local = universe.resolve(text);
  if (local.kind === "station") {
    return {
      kind: "endpoint",
      endpoint: {
        label: local.station.name,
        system: local.system,
        dock: dockReport({ placeName: local.station.name, ship, kind: "npc-station" }),
      },
    };
  }
  if (local.kind === "system") {
    return {
      kind: "endpoint",
      endpoint: {
        label: local.system.name,
        system: local.system,
        dock: dockReport({ placeName: local.system.name, ship, kind: "solar-system" }),
      },
    };
  }
  if (!client) {
    return {
      kind: "error",
      message: `No system or station named ${text.trim()}. Log in if this is a player structure, so the access list can be checked.`,
    };
  }
  const answer: StructureAnswer = await resolvePlayerStructure(text, client);
  if (answer.status === "choose") return { kind: "choose", options: answer.options };
  if (answer.status === "login-required") {
    return {
      kind: "endpoint",
      endpoint: {
        label: text.trim(),
        system: { id: 0, name: text.trim(), security: 0 },
        dock: dockReport({ placeName: text.trim(), ship, kind: "unknown", access: "login-required" }),
      },
    };
  }
  if (answer.status === "not-on-list") {
    return {
      kind: "error",
      message: `${text.trim()} is not on this character's access list.`,
    };
  }
  if (answer.status === "not-found" || answer.status === "error") return { kind: "error", message: answer.message };
  const system = universe.systems.find((entry) => entry.id === answer.systemId);
  if (!system) return { kind: "error", message: "That structure is in a system this map does not have." };
  return {
    kind: "endpoint",
    endpoint: {
      label: answer.name,
      system,
      dock: dockReport({
        placeName: answer.name,
        ship,
        kind: "player-structure",
        structureTypeName: answer.typeName,
        access: "on-list",
      }),
    },
  };
}

export async function checkRoute(input: {
  universe: Universe;
  from: string;
  to: string;
  pasted: string;
  avoid: string;
  mode: RouteMode;
  ship: ShipClass;
  windowSeconds: number;
  fetcher: Fetcher;
  client: StructureClient | null;
  now?: () => string;
  onProgress?: (done: number, total: number) => void;
}): Promise<CheckResult> {
  const from = await resolveEndpoint(input.from, input.ship, input.universe, input.client);
  if (from.kind === "choose") return { kind: "choose", end: "from", options: from.options };
  if (from.kind === "error") return from;
  if (from.endpoint.system.id === 0) {
    return { kind: "error", message: from.endpoint.dock.headline };
  }

  const to = await resolveEndpoint(input.to, input.ship, input.universe, input.client);
  if (to.kind === "choose") return { kind: "choose", end: "to", options: to.options };
  if (to.kind === "error") return to;
  if (to.endpoint.system.id === 0) return { kind: "error", message: to.endpoint.dock.headline };

  const avoidIds = new Set<number>();
  for (const name of parseAvoidList(input.avoid)) {
    const resolved = input.universe.resolve(name);
    if (resolved.kind === "missing") return { kind: "error", message: `Avoid list: ${name} is not a system or station.` };
    avoidIds.add(resolved.system.id);
  }

  const hops = parseHopList(input.pasted);
  let path: RouteSystem[];
  let jumps: number;
  let gaps: string[] = [];
  let modeLabel: string;

  if (hops.length >= 2) {
    const resolvedHops: RouteSystem[] = [];
    for (const hop of hops) {
      const resolved = input.universe.resolve(hop);
      if (resolved.kind === "missing") return { kind: "error", message: `Pasted route: ${hop} is not on the map.` };
      resolvedHops.push(resolved.system);
    }
    for (let index = 1; index < resolvedHops.length; index += 1) {
      const previous = resolvedHops[index - 1];
      const current = resolvedHops[index];
      if (!input.universe.connected(previous.id, current.id)) {
        gaps.push(`${previous.name} to ${current.name} is not a stargate jump`);
      }
    }
    path = resolvedHops;
    jumps = Math.max(0, path.length - 1);
    modeLabel = "Pasted route";
  } else {
    const found = input.universe.route(from.endpoint.system.id, to.endpoint.system.id, input.mode, avoidIds);
    if (found.kind !== "ok") return { kind: "error", message: found.message };
    path = found.path;
    jumps = found.jumps;
    modeLabel = input.mode === "highsec" ? "Highsec only" : found.leftHighsec ? "Shortest path leaves highsec" : "Shortest path";
  }

  const fetched = await fetchRouteKills(
    path.map((system) => system.id),
    input.windowSeconds,
    input.fetcher,
    input.universe.shipName,
    input.onProgress,
  );
  const threats = scoreRoute(
    path.map((system) => system.id),
    fetched.kills,
    input.universe.gatesBySystem,
    input.universe.isHaulShip,
    input.universe.isShip,
    fetched.failed,
  );
  const seen = new Set<number>();
  const uniqueThreats: SystemThreat[] = [];
  for (const system of path) {
    if (seen.has(system.id)) continue;
    seen.add(system.id);
    const threat = threats.get(system.id);
    if (threat) uniqueThreats.push(threat);
  }
  const label = windowLabel(input.windowSeconds);
  const verdict = routeVerdict(uniqueThreats, label, fetched.failed.size > 0);
  const summary = path.map((system) => system.name).join(" > ");
  return {
    kind: "ready",
    route: {
      path,
      jumps,
      gaps,
      modeLabel,
      verdict,
      threats,
      kills: fetched.kills,
      pickup: from.endpoint.dock,
      dropoff: to.endpoint.dock,
      fetchedAt: (input.now ?? (() => new Date().toISOString()))(),
      shipNote: input.ship === "jumpFreighter" ? "This is the stargate path. Cyno jumps are not planned." : null,
      summary: `${shipPhrase(input.ship)} · ${summary}`,
      failed: [...fetched.failed],
    },
  };
}
