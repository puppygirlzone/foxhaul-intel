export type AclReading =
  | { access: "on-list"; typeId: number; name: string; systemId: number }
  | { access: "not-on-list" }
  | { access: "login-required" }
  | { access: "missing" }
  | { access: "error"; message: string };

export type StructureOption = {
  id: number;
  name: string;
  typeName: string;
  typeId: number;
  systemId: number;
};

export type StructureAnswer =
  | { status: "login-required" }
  | { status: "not-found"; message: string }
  | { status: "not-on-list" }
  | ({ status: "on-list" } & StructureOption)
  | { status: "choose"; options: StructureOption[] }
  | { status: "error"; message: string };

export type StructureClient = {
  loggedIn: boolean;
  search(name: string): Promise<{ status: number; body: string }>;
  structure(id: number): Promise<{ status: number; body: string }>;
  typeName(typeId: number): string | null;
};

export function interpretStructureStatus(status: number, body: string): AclReading {
  if (status === 401) return { access: "login-required" };
  if (status === 403) return { access: "not-on-list" };
  if (status === 404) return { access: "missing" };
  if (status !== 200) return { access: "error", message: "EVE did not answer the structure check." };
  try {
    const data = JSON.parse(body) as { name?: unknown; type_id?: unknown; solar_system_id?: unknown };
    if (typeof data.name !== "string" || typeof data.type_id !== "number" || typeof data.solar_system_id !== "number") {
      return { access: "error", message: "EVE returned a structure record this app could not read." };
    }
    return { access: "on-list", name: data.name, typeId: data.type_id, systemId: data.solar_system_id };
  } catch {
    return { access: "error", message: "EVE returned a structure record this app could not read." };
  }
}

export function parseStructureSearch(body: string): number[] {
  try {
    const data = JSON.parse(body) as { structure?: unknown };
    if (!Array.isArray(data.structure)) return [];
    return data.structure.filter((id): id is number => typeof id === "number" && Number.isInteger(id) && id > 0);
  } catch {
    return [];
  }
}

function fromReading(reading: AclReading, id: number, client: StructureClient): StructureAnswer | StructureOption | null {
  if (reading.access === "login-required") return { status: "login-required" };
  if (reading.access === "error") return { status: "error", message: reading.message };
  if (reading.access !== "on-list") return null;
  return {
    id,
    name: reading.name,
    typeId: reading.typeId,
    typeName: client.typeName(reading.typeId) ?? `Structure ${reading.typeId}`,
    systemId: reading.systemId,
  };
}

export async function resolvePlayerStructure(query: string, client: StructureClient): Promise<StructureAnswer> {
  if (!client.loggedIn) return { status: "login-required" };
  const trimmed = query.trim();
  if (/^\d{6,}$/.test(trimmed)) {
    const response = await client.structure(Number(trimmed));
    const reading = interpretStructureStatus(response.status, response.body);
    if (reading.access === "not-on-list") return { status: "not-on-list" };
    if (reading.access === "missing") {
      return { status: "not-found", message: "EVE has no structure with that id." };
    }
    const option = fromReading(reading, Number(trimmed), client);
    if (option && "status" in option) return option;
    if (option) return { status: "on-list", ...option };
    return { status: "error", message: "EVE did not answer the structure check." };
  }

  const search = await client.search(trimmed);
  if (search.status === 401) return { status: "login-required" };
  if (search.status !== 200) return { status: "error", message: "Structure search failed." };
  const ids = parseStructureSearch(search.body).slice(0, 8);
  if (ids.length === 0) {
    return {
      status: "not-found",
      message: "No structure by that name is visible to this character. They are probably not on the access list, or the name is wrong.",
    };
  }

  const options: StructureOption[] = [];
  let denied = 0;
  for (const id of ids) {
    const response = await client.structure(id);
    const reading = interpretStructureStatus(response.status, response.body);
    if (reading.access === "not-on-list") {
      denied += 1;
      continue;
    }
    const option = fromReading(reading, id, client);
    if (option && "status" in option) return option;
    if (option) options.push(option);
  }

  const exact = options.filter((option) => option.name.toLowerCase() === trimmed.toLowerCase());
  const chosen = exact.length === 1 ? exact : options;
  if (chosen.length === 1) return { status: "on-list", ...chosen[0] };
  if (chosen.length > 1) return { status: "choose", options: chosen };
  if (denied > 0) return { status: "not-on-list" };
  return { status: "not-found", message: "EVE did not return a structure this character can see." };
}
