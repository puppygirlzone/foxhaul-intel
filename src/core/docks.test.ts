import { expect, it } from "vitest";
import { dockReport } from "./docks.ts";

it("lets a freighter dock at an NPC station and says standings were not checked", () => {
  const report = dockReport({ placeName: "Jita 4-4", ship: "freighter", kind: "npc-station" });
  expect(report.canDock).toBe(true);
  expect(report.headline).toContain("Faction standings were not checked");
});

it("lets a DST dock at an Astrahus that is on the access list", () => {
  const report = dockReport({
    placeName: "Fox Den",
    ship: "dst",
    kind: "player-structure",
    structureTypeName: "Astrahus",
    access: "on-list",
  });
  expect(report.canDock).toBe(true);
  expect(report.headline).toContain("can dock");
});

it("does not treat a wreck or a blueprint as a dock, even on the access list", () => {
  for (const structureTypeName of ["Fortizar Wreck", "Keepstar Blueprint", "Astrahus Upwell Quantum Core"]) {
    const report = dockReport({
      placeName: structureTypeName,
      ship: "freighter",
      kind: "player-structure",
      structureTypeName,
      access: "on-list",
    });
    expect(report.canDock).toBe(false);
    expect(report.size).toBe("no");
    expect(report.headline).toBe("On the access list, but this ship cannot dock here.");
  }
});

it("still docks a Palatine Keepstar when the character is on the list", () => {
  const report = dockReport({
    placeName: "Palace",
    ship: "freighter",
    kind: "player-structure",
    structureTypeName: "Upwell Palatine Keepstar",
    access: "on-list",
  });
  expect(report.canDock).toBe(true);
  expect(report.headline).toContain("can dock here");
});

it("refuses a freighter at a flex structure even when the character is on the list", () => {
  const report = dockReport({
    placeName: "Bridge",
    ship: "freighter",
    kind: "player-structure",
    structureTypeName: "Ansiblex Jump Gate",
    access: "on-list",
  });
  expect(report.canDock).toBe(false);
  expect(report.headline.toLowerCase()).not.toContain("can dock here");
});

it("does not say you can dock when the access list refuses", () => {
  const report = dockReport({
    placeName: "Secret Fort",
    ship: "hauler",
    kind: "player-structure",
    structureTypeName: "Fortizar",
    access: "not-on-list",
  });
  expect(report.canDock).toBe(false);
  expect(report.headline).toBe("Not on the access list.");
});

it("asks for a login instead of guessing", () => {
  const report = dockReport({ placeName: "Somewhere", ship: "blockadeRunner", kind: "unknown" });
  expect(report.canDock).toBe(false);
  expect(report.headline).toBe("Log in to check the access list.");
});
