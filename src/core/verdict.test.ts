import { expect, it } from "vitest";
import type { SystemThreat } from "./kills.ts";
import { routeVerdict } from "./verdict.ts";

const threat = (level: SystemThreat["level"], labels: SystemThreat["labels"]): SystemThreat => ({
  systemId: 1,
  level,
  labels,
});

it("never calls a failed fetch an all-clear", () => {
  const verdict = routeVerdict([threat("unchecked", ["Not checked"])], "24 hours", true);
  expect(verdict.tone).toBe("unavailable");
  expect(verdict.sentence.toLowerCase()).not.toContain("no haul losses");
});

it("still reports a haul loss when another system failed", () => {
  const verdict = routeVerdict(
    [threat("danger", ["Haul loss"]), threat("unchecked", ["Not checked"])],
    "24 hours",
    true,
  );
  expect(verdict.tone).toBe("danger");
  expect(verdict.sentence).toContain("Kill data is incomplete");
});

it("says clear only when every system was checked", () => {
  const verdict = routeVerdict([threat("clear", [])], "24 hours", false);
  expect(verdict.tone).toBe("clear");
  expect(verdict.sentence).toContain("No haul losses or gate camps");
});
