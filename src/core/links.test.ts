import { expect, it } from "vitest";
import { assertZkillPage, characterUrl, eveSystemLink, killUrl } from "./links.ts";

it("opens kill and character pages and refuses anything else", () => {
  expect(assertZkillPage(killUrl(15))).toBe("https://zkillboard.com/kill/15/");
  expect(assertZkillPage(characterUrl(99))).toBe("https://zkillboard.com/character/99/");
  expect(() => assertZkillPage("https://zkillboard.com/kill/15/?next=https://evil.test")).toThrow();
  expect(() => assertZkillPage("https://evil.test/kill/15/")).toThrow();
  expect(() => assertZkillPage("file:///tmp/kill")).toThrow();
});

it("builds an in-game solar system link", () => {
  expect(eveSystemLink(30000142, "Jita")).toBe("<url=showinfo:5//30000142>Jita</url>");
  expect(eveSystemLink(1, "A<B>")).toBe("<url=showinfo:5//1>AB</url>");
});
