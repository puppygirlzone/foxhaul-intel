import { expect, it } from "vitest";
import { assertPublicGet } from "./allowlist.ts";
import { redisqUrl, zkillSystemUrl } from "./zkill.ts";

it("allows zKill system kills and redisq only", () => {
  expect(() => assertPublicGet(zkillSystemUrl(30000142, 3600))).not.toThrow();
  expect(() => assertPublicGet(redisqUrl("foxhaul-local-queue"))).not.toThrow();
  expect(() => assertPublicGet("https://zkillboard.com/api/kills/characterID/1/")).toThrow();
  expect(() => assertPublicGet("http://zkillboard.com/api/kills/solarSystemID/1/pastSeconds/3600/")).toThrow();
  expect(() => assertPublicGet("https://evil.test/api/kills/solarSystemID/1/pastSeconds/3600/")).toThrow();
  expect(() => assertPublicGet("https://user:pass@zkillboard.com/api/kills/solarSystemID/1/pastSeconds/3600/")).toThrow();
  expect(() => assertPublicGet("file:///etc/passwd")).toThrow();
});
