import { expect, it } from "vitest";
import { interpretStructureStatus, resolvePlayerStructure, type StructureClient } from "./acl.ts";

it("reads an access-list grant, a refusal, and a missing login", () => {
  expect(interpretStructureStatus(403, "").access).toBe("not-on-list");
  expect(interpretStructureStatus(401, "").access).toBe("login-required");
  const granted = interpretStructureStatus(200, JSON.stringify({ name: "Fox Den", type_id: 35832, solar_system_id: 30000142 }));
  expect(granted).toMatchObject({ access: "on-list", name: "Fox Den", typeId: 35832, systemId: 30000142 });
});

it("does not treat a hidden structure as permission to dock", async () => {
  const client: StructureClient = {
    loggedIn: true,
    async search() {
      return { status: 200, body: JSON.stringify({ structure: [99] }) };
    },
    async structure() {
      return { status: 403, body: "" };
    },
    typeName() {
      return "Fortizar";
    },
  };
  const answer = await resolvePlayerStructure("Secret Fort", client);
  expect(answer.status).toBe("not-on-list");
});

it("asks for a login before searching", async () => {
  const client: StructureClient = {
    loggedIn: false,
    async search() {
      throw new Error("should not search");
    },
    async structure() {
      throw new Error("should not fetch");
    },
    typeName() {
      return null;
    },
  };
  expect((await resolvePlayerStructure("Fox Den", client)).status).toBe("login-required");
});
