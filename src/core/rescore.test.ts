import { expect, it } from "vitest";
import { fixtureRoute, fixtureUniverse } from "../fixture.ts";
import { rescore } from "./rescore.ts";

it("does not turn a failed fetch into an all-clear", () => {
  const route = { ...fixtureRoute, failed: [2] };
  const next = rescore(route, fixtureUniverse(), route.kills, 86_400);
  expect(next.verdict.tone).not.toBe("clear");
  expect(next.verdict.sentence).toContain("not an all-clear");
});
