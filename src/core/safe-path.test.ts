import { expect, it } from "vitest";
import { defaultLogRoots, relativeLogPath } from "./safe-path.ts";

it("keeps log reads inside the chosen folder", () => {
  expect(relativeLogPath("Gamelogs/20261218_000000.txt")).toBe("Gamelogs/20261218_000000.txt");
  expect(relativeLogPath("..\\..\\secret.txt")).toBeNull();
  expect(relativeLogPath("/etc/passwd")).toBeNull();
  expect(relativeLogPath("C:/Users/me/secret.txt")).toBeNull();
  expect(relativeLogPath("Gamelogs/notes.md")).toBeNull();
});

it("knows the default EVE log folders", () => {
  expect(defaultLogRoots("/home/hauler", "linux").some((path) => path.includes("compatdata/8500"))).toBe(true);
  expect(defaultLogRoots("C:\\Users\\hauler", "win32")[0]).toContain("Documents\\EVE\\logs");
});
