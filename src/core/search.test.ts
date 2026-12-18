import { expect, it } from "vitest";
import { fixtureUniverse } from "../fixture.ts";
import { searchSuggestions } from "./universe.ts";

const universe = fixtureUniverse();

it("suggests a system when the query is not capitalized", () => {
  expect(searchSuggestions(universe, "uedama").map((hit) => hit.name)).toContain("Uedama");
  expect(searchSuggestions(universe, "UEDAMA").map((hit) => hit.name)).toContain("Uedama");
  expect(universe.resolve("uedama").kind).toBe("system");
});

it("hides the list only once the field matches the real spelling", () => {
  expect(searchSuggestions(universe, "Uedama")).toEqual([]);
});
