import { buildGraph, findRoute, type FoundRoute, type Graph, type RouteMode, type RouteSystem } from "./route.ts";
import { isHaulGroup } from "./ships.ts";
import type { GatePoint } from "./kills.ts";

export type UniverseData = {
  version: string;
  source: string;
  systems: Array<[number, string, number, number, number, number, number]>;
  jumps: Array<[number, number]>;
  stations: Array<[number, string, number]>;
  gates: Array<[number, number, number, number]>;
  ships: Array<[number, string, number, string]>;
  structures: Array<[number, string]>;
};

export type SystemRec = RouteSystem & {
  x: number;
  y: number;
  z: number;
  regionId: number;
};

export type StationRec = {
  id: number;
  name: string;
  systemId: number;
};

export type Suggestion = {
  kind: "system" | "station";
  name: string;
  detail: string;
};

export type ResolvedQuery =
  | { kind: "station"; station: StationRec; system: SystemRec }
  | { kind: "system"; system: SystemRec }
  | { kind: "missing" };

export type Universe = {
  version: string;
  source: string;
  systems: SystemRec[];
  graph: Graph;
  gatesBySystem: Map<number, GatePoint[]>;
  shipName: (typeId: number) => string;
  isHaulShip: (typeId: number) => boolean;
  structureName: (typeId: number) => string | null;
  resolve: (query: string) => ResolvedQuery;
  suggest: (query: string) => Suggestion[];
  route: (origin: number, dest: number, mode: RouteMode, avoid: ReadonlySet<number>) => FoundRoute;
  connected: (from: number, to: number) => boolean;
};

export function buildUniverse(data: UniverseData): Universe {
  const systems: SystemRec[] = data.systems.map(([id, name, security, x, y, z, regionId]) => ({
    id,
    name,
    security,
    x,
    y,
    z,
    regionId,
  }));
  const systemsById = new Map(systems.map((system) => [system.id, system]));
  const systemsByName = new Map(systems.map((system) => [system.name.toLowerCase(), system]));
  const stations: StationRec[] = data.stations.map(([id, name, systemId]) => ({ id, name, systemId }));
  const stationsByName = new Map<string, StationRec>();
  const stationsById = new Map<number, StationRec>();
  for (const station of stations) {
    stationsById.set(station.id, station);
    if (!stationsByName.has(station.name.toLowerCase())) stationsByName.set(station.name.toLowerCase(), station);
  }

  const gatesBySystem = new Map<number, GatePoint[]>();
  for (const [systemId, x, y, z] of data.gates) {
    const list = gatesBySystem.get(systemId) ?? [];
    list.push({ systemId, x, y, z });
    gatesBySystem.set(systemId, list);
  }

  const ships = new Map(data.ships.map(([id, name, groupId, groupName]) => [id, { name, groupId, groupName }]));
  const structures = new Map(data.structures.map(([id, name]) => [id, name]));
  const graph = buildGraph(systems, data.jumps.map(([from, to]) => ({ from, to })));

  const names = [
    ...systems.map((system) => ({ kind: "system" as const, name: system.name, detail: "System" })),
    ...stations.map((station) => ({ kind: "station" as const, name: station.name, detail: "Station" })),
  ].sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));

  function systemForStation(station: StationRec): SystemRec | null {
    return systemsById.get(station.systemId) ?? null;
  }

  function resolve(query: string): ResolvedQuery {
    const trimmed = query.trim();
    if (!trimmed) return { kind: "missing" };
    if (/^\d+$/.test(trimmed)) {
      const id = Number(trimmed);
      const station = stationsById.get(id);
      if (station) {
        const system = systemForStation(station);
        if (system) return { kind: "station", station, system };
      }
      const system = systemsById.get(id);
      if (system) return { kind: "system", system };
      return { kind: "missing" };
    }
    const station = stationsByName.get(trimmed.toLowerCase());
    if (station) {
      const system = systemForStation(station);
      if (system) return { kind: "station", station, system };
    }
    const system = systemsByName.get(trimmed.toLowerCase());
    if (system) return { kind: "system", system };
    return { kind: "missing" };
  }

  function suggest(query: string): Suggestion[] {
    const needle = query.trim().toLowerCase();
    if (needle.length < 2) return [];
    const prefix = names.filter((entry) => entry.name.toLowerCase().startsWith(needle)).slice(0, 8);
    if (prefix.length >= 5) return prefix;
    const seen = new Set(prefix.map((entry) => `${entry.kind}:${entry.name}`));
    const contains = names.filter((entry) => {
      const key = `${entry.kind}:${entry.name}`;
      return !seen.has(key) && entry.name.toLowerCase().includes(needle);
    });
    return [...prefix, ...contains].slice(0, 8);
  }

  return {
    version: data.version,
    source: data.source,
    systems,
    graph,
    gatesBySystem,
    shipName(typeId) {
      return ships.get(typeId)?.name ?? `Ship ${typeId}`;
    },
    isHaulShip(typeId) {
      const ship = ships.get(typeId);
      if (!ship) return false;
      return isHaulGroup(ship.groupName, ship.name);
    },
    structureName(typeId) {
      return structures.get(typeId) ?? null;
    },
    resolve,
    suggest,
    route(origin, dest, mode, avoid) {
      return findRoute(graph, origin, dest, mode, avoid);
    },
    connected(from, to) {
      return graph.get(from)?.neighbors.includes(to) ?? false;
    },
  };
}
