import { buildGraph, findRoute, type FoundRoute, type Graph, type RouteMode, type RouteSystem } from "./route.ts";
import { isHaulGroup, isShipGroup } from "./ships.ts";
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
  isShip: (typeId: number) => boolean;
  structureName: (typeId: number) => string | null;
  resolve: (query: string) => ResolvedQuery;
  suggest: (query: string) => Suggestion[];
  route: (origin: number, dest: number, mode: RouteMode, avoid: ReadonlySet<number>) => FoundRoute;
  connected: (from: number, to: number) => boolean;
};

function fold(value: string): string {
  return value.trim().toLocaleLowerCase("en");
}

export function searchSuggestions(universe: Universe, query: string): Suggestion[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const resolved = universe.resolve(trimmed);
  if (resolved.kind === "station" && resolved.station.name === trimmed) return [];
  if (resolved.kind === "system" && resolved.system.name === trimmed) return [];
  return universe.suggest(trimmed);
}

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
  const systemsByName = new Map(systems.map((system) => [fold(system.name), system]));
  const stations: StationRec[] = data.stations.map(([id, name, systemId]) => ({ id, name, systemId }));
  const stationsByName = new Map<string, StationRec>();
  const stationsById = new Map<number, StationRec>();
  for (const station of stations) {
    stationsById.set(station.id, station);
    if (!stationsByName.has(fold(station.name))) stationsByName.set(fold(station.name), station);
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
    const station = stationsByName.get(fold(trimmed));
    if (station) {
      const system = systemForStation(station);
      if (system) return { kind: "station", station, system };
    }
    const system = systemsByName.get(fold(trimmed));
    if (system) return { kind: "system", system };
    return { kind: "missing" };
  }

  function suggest(query: string): Suggestion[] {
    const needle = fold(query);
    if (needle.length < 2) return [];
    const prefix = names.filter((entry) => fold(entry.name).startsWith(needle)).slice(0, 8);
    if (prefix.length >= 5) return prefix;
    const seen = new Set(prefix.map((entry) => `${entry.kind}:${entry.name}`));
    const contains = names.filter((entry) => {
      const key = `${entry.kind}:${entry.name}`;
      return !seen.has(key) && fold(entry.name).includes(needle);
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
    isShip(typeId) {
      const ship = ships.get(typeId);
      if (!ship) return false;
      return isShipGroup(ship.groupName);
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
