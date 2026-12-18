import { expect, it } from "vitest";
import { CAMP_RADIUS_METERS, scoreSystem, type Kill } from "./kills.ts";

const gate = { systemId: 1, x: 0, y: 0, z: 0 };

function kill(id: number, shipTypeId: number, x: number, npc = false): Kill {
  return {
    id,
    time: "2026-12-18T00:00:00Z",
    systemId: 1,
    shipTypeId,
    shipName: "Ship",
    victim: { id: 10, name: null },
    position: { x, y: 0, z: 0 },
    attackers: npc ? [] : [{ id: 20, name: null }],
    ships: npc ? 1 : 2,
    npc,
  };
}

const haul = (shipTypeId: number) => shipTypeId === 100;
const ship = (shipTypeId: number) => shipTypeId !== 670 && shipTypeId !== 33328;

it("marks a freighter loss as danger", () => {
  const threat = scoreSystem(1, [kill(1, 100, 9_000_000)], [gate], haul, ship, true);
  expect(threat.level).toBe("danger");
  expect(threat.labels).toContain("Haul loss");
});

it("marks three on-gate kills as a camp and one as caution", () => {
  const camp = scoreSystem(1, [kill(1, 1, 1_000), kill(2, 1, 1_000), kill(3, 1, 1_000)], [gate], haul, ship, true);
  expect(camp.labels).toContain("Camp");
  expect(camp.level).toBe("danger");
  const fight = scoreSystem(1, [kill(1, 1, 1_000)], [gate], haul, ship, true);
  expect(fight.labels).toContain("Gate fight");
  expect(fight.level).toBe("caution");
});

it("ignores npc kills and kills farther than 150km from a gate", () => {
  const far = CAMP_RADIUS_METERS + 1;
  const threat = scoreSystem(1, [kill(1, 100, far, true), kill(2, 1, far)], [gate], haul, ship, true);
  expect(threat.level).toBe("clear");
  expect(threat.labels).toEqual([]);
});

it("counts a kill exactly 150km from a gate", () => {
  const threat = scoreSystem(1, [kill(1, 1, CAMP_RADIUS_METERS)], [gate], haul, ship, true);
  expect(threat.labels).toContain("Gate fight");
});

it("does not call a failed check clear", () => {
  const threat = scoreSystem(1, [], [gate], haul, ship, false);
  expect(threat.level).toBe("unchecked");
  expect(threat.labels).toContain("Not checked");
});

it("does not count pod kills toward a gate camp", () => {
  const pods = [kill(1, 670, 1_000), kill(2, 33328, 1_000), kill(3, 670, 1_000)];
  const podsOnly = scoreSystem(1, pods, [gate], haul, ship, true);
  expect(podsOnly.labels).not.toContain("Camp");
  expect(podsOnly.labels).not.toContain("Gate fight");
  expect(podsOnly.level).toBe("clear");

  const mixed = scoreSystem(1, [kill(4, 1, 1_000), kill(5, 1, 1_000), kill(6, 670, 1_000)], [gate], haul, ship, true);
  expect(mixed.labels).toContain("Gate fight");
  expect(mixed.labels).not.toContain("Camp");
});
