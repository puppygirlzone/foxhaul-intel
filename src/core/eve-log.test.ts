import { expect, it } from "vitest";
import { currentSystemFromLog } from "./eve-log.ts";

it("uses the latest jump or undock as the current system", () => {
  const text = [
    "[ 2026.12.18 00:00:00 ] (notify) Jumping from Jita to Perimeter",
    "[ 2026.12.18 00:10:00 ] (None) Undocking from Perimeter Trade to Perimeter solar system.",
  ].join("\n");
  expect(currentSystemFromLog(text)).toBe("Perimeter");
});
