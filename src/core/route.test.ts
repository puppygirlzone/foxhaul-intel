import { describe, expect, it } from "vitest";
import { buildGraph, findRoute, type RouteSystem } from "./route.ts";

const systems: RouteSystem[] = [
  { id: 1, name: "Alpha", security: 1 },
  { id: 2, name: "Beta", security: 1 },
  { id: 5, name: "Epsilon", security: 1 },
  { id: 6, name: "Zeta", security: 1 },
  { id: 4, name: "Delta", security: 1 },
  { id: 3, name: "Gamma", security: 0.2 },
];

const graph = buildGraph(systems, [
  { from: 1, to: 2 },
  { from: 2, to: 5 },
  { from: 5, to: 6 },
  { from: 6, to: 4 },
  { from: 1, to: 3 },
  { from: 3, to: 4 },
]);

describe("findRoute", () => {
  it("stays in highsec when asked", () => {
    const route = findRoute(graph, 1, 4, "highsec", new Set());
    expect(route.kind).toBe("ok");
    if (route.kind !== "ok") return;
    expect(route.path.map((system) => system.name)).toEqual(["Alpha", "Beta", "Epsilon", "Zeta", "Delta"]);
    expect(route.leftHighsec).toBe(false);
  });

  it("takes the shorter path that leaves highsec", () => {
    const route = findRoute(graph, 1, 4, "shortest", new Set());
    expect(route.kind).toBe("ok");
    if (route.kind !== "ok") return;
    expect(route.path.map((system) => system.name)).toEqual(["Alpha", "Gamma", "Delta"]);
    expect(route.leftHighsec).toBe(true);
    expect(route.jumps).toBe(2);
  });

  it("honours the avoid list", () => {
    const route = findRoute(graph, 1, 4, "highsec", new Set([6]));
    expect(route.kind).toBe("unreachable");
  });

  it("refuses a destination on the avoid list", () => {
    const route = findRoute(graph, 1, 4, "shortest", new Set([4]));
    expect(route.kind).toBe("blocked");
  });

  it("reports an unknown system and an unreachable pair", () => {
    expect(findRoute(graph, 1, 99, "shortest", new Set()).kind).toBe("unknown");
    const lonely = buildGraph([...systems, { id: 9, name: "Lonely", security: 1 }], []);
    expect(findRoute(lonely, 1, 9, "shortest", new Set()).kind).toBe("unreachable");
  });

  it("treats 0.45 as highsec and 0.44 as lowsec", () => {
    const border = buildGraph(
      [
        { id: 1, name: "A", security: 0.45 },
        { id: 2, name: "B", security: 0.44 },
      ],
      [{ from: 1, to: 2 }],
    );
    expect(findRoute(border, 1, 2, "highsec", new Set()).kind).toBe("unreachable");
    expect(findRoute(border, 1, 1, "highsec", new Set()).kind).toBe("ok");
  });
});
