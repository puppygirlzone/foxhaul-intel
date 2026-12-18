import { expect, it } from "vitest";
import { parseAvoidList, parseHopList } from "./parse-route.ts";

it("parses arrows, commas, and lines without splitting system names", () => {
  expect(parseHopList("Jita > Perimeter > Urlen")).toEqual(["Jita", "Perimeter", "Urlen"]);
  expect(parseHopList("Old Man Star -> Villore")).toEqual(["Old Man Star", "Villore"]);
  expect(parseHopList("Jita\nPerimeter")).toEqual(["Jita", "Perimeter"]);
  expect(parseHopList("")).toEqual([]);
});

it("parses an avoid list", () => {
  expect(parseAvoidList("Uedama, Sivala\nAhbazon")).toEqual(["Uedama", "Sivala", "Ahbazon"]);
});
