import { expect, it } from "vitest";
import { checkRoute } from "./check.ts";
import { buildUniverse, type UniverseData } from "./universe.ts";
import { zkillSystemUrl } from "./zkill.ts";

const data: UniverseData = {
  version: "test",
  source: "test",
  systems: [
    [1, "Alpha", 1, 0, 0, 0, 1],
    [2, "Beta", 1, 1, 0, 0, 1],
    [5, "Epsilon", 1, 2, 0, 0, 1],
    [6, "Zeta", 1, 3, 0, 0, 1],
    [4, "Delta", 1, 4, 0, 0, 1],
    [3, "Gamma", 0.2, 0, 0, 1, 1],
  ],
  jumps: [
    [1, 2],
    [2, 5],
    [5, 6],
    [6, 4],
    [1, 3],
    [3, 4],
  ],
  stations: [
    [10, "Alpha Dock", 1],
    [11, "Delta Dock", 4],
  ],
  gates: [[3, 0, 0, 0]],
  ships: [
    [100, "Charon", 513, "Freighter"],
    [101, "Rifter", 25, "Frigate"],
  ],
  structures: [
    [35832, "Astrahus"],
    [35841, "Ansiblex Jump Gate"],
  ],
};

const universe = buildUniverse(data);

it("plans a highsec route and does not call a failed kill fetch clear", async () => {
  const result = await checkRoute({
    universe,
    from: "Alpha Dock",
    to: "Delta Dock",
    pasted: "",
    avoid: "",
    mode: "highsec",
    ship: "freighter",
    windowSeconds: 86400,
    fetcher: async () => ({ status: 500, body: "" }),
    client: null,
    now: () => "2026-12-18T00:00:00Z",
  });
  expect(result.kind).toBe("ready");
  if (result.kind !== "ready") return;
  expect(result.route.path.map((system) => system.name)).toEqual(["Alpha", "Beta", "Epsilon", "Zeta", "Delta"]);
  expect(result.route.verdict.tone).toBe("unavailable");
  expect(result.route.pickup.canDock).toBe(true);
  expect(result.route.dropoff.canDock).toBe(true);
});

it("reports a haul loss on the pasted route", async () => {
  const result = await checkRoute({
    universe,
    from: "Alpha",
    to: "Gamma",
    pasted: "Alpha > Gamma",
    avoid: "",
    mode: "highsec",
    ship: "dst",
    windowSeconds: 3600,
    fetcher: async (url) => {
      expect(url).toBe(zkillSystemUrl(url.includes("solarSystemID/3/") ? 3 : 1, 3600));
      if (!url.includes("/3/")) return { status: 200, body: "[]" };
      return {
        status: 200,
        body: JSON.stringify([
          {
            killmail_id: 9,
            killmail_time: "2026-12-18T00:00:00Z",
            solar_system_id: 3,
            victim: { character_id: 4, ship_type_id: 100, position: { x: 10, y: 0, z: 0 } },
            attackers: [{ character_id: 5, final_blow: true }],
            zkb: { npc: false },
          },
        ]),
      };
    },
    client: null,
  });
  expect(result.kind).toBe("ready");
  if (result.kind !== "ready") return;
  expect(result.route.verdict.tone).toBe("danger");
  expect(result.route.threats.get(3)?.labels).toContain("Haul loss");
  expect(result.route.gaps).toEqual([]);
});

it("flags a pasted hop that is not a stargate", async () => {
  const result = await checkRoute({
    universe,
    from: "Alpha",
    to: "Delta",
    pasted: "Alpha > Delta",
    avoid: "",
    mode: "shortest",
    ship: "hauler",
    windowSeconds: 3600,
    fetcher: async () => ({ status: 200, body: "[]" }),
    client: null,
  });
  expect(result.kind).toBe("ready");
  if (result.kind !== "ready") return;
  expect(result.route.gaps[0]).toContain("not a stargate");
  expect(result.route.verdict.tone).toBe("clear");
});
