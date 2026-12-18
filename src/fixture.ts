import { dockReport } from "./core/docks.ts";
import type { ReadyRoute } from "./core/check.ts";
import type { SystemThreat } from "./core/kills.ts";
import { buildUniverse, type UniverseData } from "./core/universe.ts";
import { routeVerdict } from "./core/verdict.ts";

export function isFixture(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("fixture") === "1";
}

export const fixtureData: UniverseData = {
  version: "fixture",
  source: "fixture",
  systems: [
    [1, "Alpha", 0.9, 0, 0, 0, 1],
    [2, "Uedama", 0.5, 1e15, 0, 0, 1],
    [3, "Gamma", 0.9, 2e15, 0, 1e15, 1],
  ],
  jumps: [
    [1, 2],
    [2, 3],
  ],
  stations: [
    [10, "Alpha Dock", 1],
    [11, "Gamma Dock", 3],
  ],
  gates: [[2, 0, 0, 0]],
  ships: [[100, "Charon", 1, "Freighter"]],
  structures: [[35832, "Astrahus"]],
};

const threats = new Map<number, SystemThreat>([
  [1, { systemId: 1, level: "clear", labels: [] }],
  [2, { systemId: 2, level: "danger", labels: ["Haul loss"] }],
  [3, { systemId: 3, level: "danger", labels: ["Camp"] }],
]);

export const fixtureRoute: ReadyRoute = {
  path: [
    { id: 1, name: "Alpha", security: 0.9 },
    { id: 2, name: "Uedama", security: 0.5 },
    { id: 3, name: "Gamma", security: 0.9 },
  ],
  jumps: 2,
  gaps: [],
  modeLabel: "Fixture route",
  verdict: routeVerdict([...threats.values()], "24 hours", false),
  threats,
  kills: new Map(),
  pickup: dockReport({ placeName: "Alpha Dock", ship: "freighter", kind: "npc-station" }),
  dropoff: dockReport({ placeName: "Gamma Dock", ship: "freighter", kind: "npc-station" }),
  fetchedAt: "2026-12-18T00:00:00.000Z",
  shipNote: null,
  summary: "freighter · Alpha > Uedama > Gamma",
  failed: [],
};

export function fixtureUniverse() {
  return buildUniverse(fixtureData);
}
