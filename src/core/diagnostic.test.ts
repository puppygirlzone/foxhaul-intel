import { expect, it } from "vitest";
import { buildDiagnostic, redact } from "./diagnostic.ts";

it("leaves the route and the game log out unless asked", () => {
  const hidden = buildDiagnostic({
    version: "0.1.0",
    os: "linux",
    lastError: "fetch failed",
    includeRoute: false,
    routeText: "Jita > Amarr",
    includeChat: false,
    chatExcerpt: "local chat",
  });
  expect(hidden).not.toContain("Jita");
  expect(hidden).not.toContain("local chat");
  expect(hidden).toContain("fetch failed");

  const shown = buildDiagnostic({
    version: "0.1.0",
    os: "linux",
    lastError: null,
    includeRoute: true,
    routeText: "Jita > Amarr",
    includeChat: true,
    chatExcerpt: "local chat",
  });
  expect(shown).toContain("Jita > Amarr");
  expect(shown).toContain("local chat");
});

it("strips tokens and webhook urls from a report", () => {
  const text = redact("Bearer abc.def-ghi access_token=secret refresh_token=longer-secret https://discord.com/api/webhooks/1/token");
  expect(text).not.toContain("abc.def");
  expect(text).not.toContain("secret");
  expect(text).not.toContain("longer-secret");
  expect(text).not.toContain("discord.com/api/webhooks");
});
