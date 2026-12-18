import { isHighsec } from "./security.ts";

export type RouteSystem = {
  id: number;
  name: string;
  security: number;
};

export type Graph = Map<number, RouteSystem & { neighbors: number[] }>;

export type RouteMode = "highsec" | "shortest";

export type FoundRoute =
  | { kind: "ok"; jumps: number; path: RouteSystem[]; leftHighsec: boolean }
  | { kind: "unreachable"; message: string }
  | { kind: "unknown"; message: string }
  | { kind: "blocked"; message: string };

export function buildGraph(systems: RouteSystem[], jumps: Array<{ from: number; to: number }>): Graph {
  const graph: Graph = new Map();
  for (const system of systems) {
    graph.set(system.id, { ...system, neighbors: [] });
  }
  for (const jump of jumps) {
    const from = graph.get(jump.from);
    const to = graph.get(jump.to);
    if (!from || !to || from.id === to.id) continue;
    if (!from.neighbors.includes(to.id)) from.neighbors.push(to.id);
    if (!to.neighbors.includes(from.id)) to.neighbors.push(from.id);
  }
  return graph;
}

function walk(previous: Map<number, number | null>, dest: number): number[] {
  const path: number[] = [];
  let cursor: number | null = dest;
  while (cursor !== null) {
    path.push(cursor);
    cursor = previous.get(cursor) ?? null;
  }
  path.reverse();
  return path;
}

function bfs(
  graph: Graph,
  origin: number,
  dest: number,
  allow: (system: RouteSystem) => boolean,
): number[] | null {
  const queue: number[] = [origin];
  const previous = new Map<number, number | null>([[origin, null]]);
  while (queue.length > 0) {
    const current = queue.shift();
    if (current === undefined) break;
    if (current === dest) break;
    const node = graph.get(current);
    if (!node) continue;
    for (const next of node.neighbors) {
      if (previous.has(next)) continue;
      const candidate = graph.get(next);
      if (!candidate || !allow(candidate)) continue;
      previous.set(next, current);
      queue.push(next);
    }
  }
  if (!previous.has(dest)) return null;
  return walk(previous, dest);
}

export function findRoute(
  graph: Graph,
  origin: number,
  dest: number,
  mode: RouteMode,
  avoid: ReadonlySet<number>,
): FoundRoute {
  const start = graph.get(origin);
  const end = graph.get(dest);
  if (!start || !end) {
    return { kind: "unknown", message: "One of those systems is not on the map." };
  }
  if (avoid.has(dest) && dest !== origin) {
    return { kind: "blocked", message: `${end.name} is on the avoid list.` };
  }

  const allowed = (system: RouteSystem) => {
    if (system.id !== origin && system.id !== dest && avoid.has(system.id)) return false;
    if (mode === "highsec" && system.id !== origin && !isHighsec(system.security)) return false;
    return true;
  };

  if (origin === dest) {
    return {
      kind: "ok",
      jumps: 0,
      path: [{ id: start.id, name: start.name, security: start.security }],
      leftHighsec: !isHighsec(start.security),
    };
  }

  const ids = bfs(graph, origin, dest, allowed);
  if (!ids) {
    if (mode === "highsec") {
      return {
        kind: "unreachable",
        message: "No highsec stargate path. Switch to shortest to see a route that leaves highsec.",
      };
    }
    return { kind: "unreachable", message: "No stargate path between those systems." };
  }

  const path = ids.map((id) => {
    const node = graph.get(id)!;
    return { id: node.id, name: node.name, security: node.security };
  });
  return {
    kind: "ok",
    jumps: path.length - 1,
    path,
    leftHighsec: path.some((system) => !isHighsec(system.security)),
  };
}
