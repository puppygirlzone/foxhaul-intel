import type { ReadyRoute } from "./check.ts";
import type { Kill } from "./kills.ts";
import { scoreRoute } from "./kills.ts";
import type { Universe } from "./universe.ts";
import { routeVerdict } from "./verdict.ts";
import { windowLabel } from "./zkill.ts";

/** Rebuild the verdict after a live kill arrives. A failed fetch stays failed. */
export function rescore(route: ReadyRoute, universe: Universe, kills: Map<number, Kill[]>, windowSeconds: number): ReadyRoute {
  const failed = new Set(route.failed);
  const threats = scoreRoute(
    route.path.map((system) => system.id),
    kills,
    universe.gatesBySystem,
    universe.isHaulShip,
    universe.isShip,
    failed,
  );
  const seen = new Set<number>();
  const unique = [];
  for (const system of route.path) {
    if (seen.has(system.id)) continue;
    seen.add(system.id);
    const threat = threats.get(system.id);
    if (threat) unique.push(threat);
  }
  return {
    ...route,
    kills,
    threats,
    verdict: routeVerdict(unique, windowLabel(windowSeconds), failed.size > 0),
  };
}
