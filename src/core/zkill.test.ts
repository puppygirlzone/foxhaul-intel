import { expect, it } from "vitest";
import { isKillWindow, parseKillList, parseNames, zkillSystemUrl } from "./zkill.ts";

it("builds only allowed zKill windows", () => {
  expect(zkillSystemUrl(30000142, 86400)).toBe("https://zkillboard.com/api/kills/solarSystemID/30000142/pastSeconds/86400/");
  expect(isKillWindow(3600)).toBe(true);
  expect(isKillWindow(1000)).toBe(false);
  expect(() => zkillSystemUrl(30000142, 1000)).toThrow();
  expect(() => zkillSystemUrl(-1, 3600)).toThrow();
});

it("parses a killmail and rejects an error payload", () => {
  const body = JSON.stringify([
    {
      killmail_id: 5,
      killmail_time: "2026-12-18T00:00:00Z",
      solar_system_id: 30000142,
      victim: { character_id: 7, ship_type_id: 20185, position: { x: 1, y: 2, z: 3 } },
      attackers: [
        { character_id: 8, final_blow: true, ship_type_id: 587 },
        { ship_type_id: 670 },
      ],
      zkb: { npc: false },
    },
  ]);
  const parsed = parseKillList(body, () => "Charon");
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) return;
  expect(parsed.kills[0].shipName).toBe("Charon");
  expect(parsed.kills[0].attackers).toHaveLength(1);
  expect(parsed.kills[0].attackers[0].id).toBe(8);
  expect(parsed.kills[0].ships).toBe(3);
  expect(parseKillList(JSON.stringify({ error: "no" })).ok).toBe(false);
});

it("reads public pilot names", () => {
  const names = parseNames(JSON.stringify([{ id: 8, name: "A Pilot", category: "character" }]));
  expect(names.get(8)).toBe("A Pilot");
});
