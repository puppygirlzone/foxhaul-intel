/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { buildUniverse, type UniverseData } from "./universe.ts";

const file = new URL("../../public/universe.json", import.meta.url);
const present = existsSync(file);

it.skipIf(!present)("pins a highsec route on the imported star map", () => {
  const data = JSON.parse(readFileSync(file, "utf8")) as UniverseData;
  const universe = buildUniverse(data);
  expect(universe.systems.length).toBeGreaterThan(5000);
  expect(universe.systems.every((system) => system.regionId < 11_000_000)).toBe(true);
  const xs = universe.systems.map((system) => system.x);
  const zs = universe.systems.map((system) => system.z);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  expect(span).toBeLessThan(2e18);
  const jita = universe.resolve("Jita");
  const amarr = universe.resolve("Amarr");
  expect(jita.kind).toBe("system");
  expect(amarr.kind).toBe("system");
  if (jita.kind !== "system" || amarr.kind !== "system") return;
  expect(jita.system.id).toBe(30000142);
  expect(amarr.system.id).toBe(30002187);
  expect(universe.isShip(587)).toBe(true);
  expect(universe.isShip(672)).toBe(true);
  expect(universe.isShip(670)).toBe(false);
  expect(universe.isShip(33328)).toBe(false);
  const route = universe.route(jita.system.id, amarr.system.id, "highsec", new Set());
  expect(route.kind).toBe("ok");
  if (route.kind !== "ok") return;
  expect(route.path.every((system) => system.security >= 0.45)).toBe(true);
  const station = universe.resolve("Jita 4 - Moon 4 - Caldari Navy Assembly Plant");
  expect(station.kind).toBe("station");
});
