import { invoke } from "@tauri-apps/api/core";
import type { StructureClient } from "./core/acl.ts";
import { assertPublicGet } from "./core/allowlist.ts";
import type { Universe, UniverseData } from "./core/universe.ts";
import { parseNames } from "./core/zkill.ts";

export type HttpResult = { status: number; body: string };

export type SessionInfo = {
  loggedIn: boolean;
  name: string | null;
  loginConfigured: boolean;
  reportConfigured: boolean;
};

const emptySession: SessionInfo = {
  loggedIn: false,
  name: null,
  loginConfigured: false,
  reportConfigured: false,
};

export function inTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function messageOf(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "The request failed.";
}

export async function publicGet(url: string): Promise<HttpResult> {
  assertPublicGet(url);
  if (inTauri()) return invoke<HttpResult>("public_get", { url });
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  return { status: response.status, body: await response.text() };
}

export async function resolveNames(ids: number[]): Promise<Map<number, string>> {
  if (ids.length === 0) return new Map();
  const names = new Map<number, string>();
  for (let index = 0; index < ids.length; index += 500) {
    const chunk = ids.slice(index, index + 500);
    try {
      const body = inTauri()
        ? await invoke<string>("resolve_names", { ids: chunk })
        : await browserNames(chunk);
      for (const [id, name] of parseNames(body)) names.set(id, name);
    } catch {
      // Names are a convenience. The verdict does not depend on them.
    }
  }
  return names;
}

async function browserNames(ids: number[]): Promise<string> {
  const response = await fetch("https://esi.evetech.net/latest/universe/names/", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(ids),
  });
  if (!response.ok) return "[]";
  return response.text();
}

export async function loadUniverseData(): Promise<UniverseData> {
  if (inTauri()) {
    const body = await invoke<string>("load_universe");
    return JSON.parse(body) as UniverseData;
  }
  const response = await fetch("/universe.json");
  if (!response.ok) throw new Error("The star map is not in this build.");
  return (await response.json()) as UniverseData;
}

export function structureClient(loggedIn: boolean, universe: Universe): StructureClient {
  return {
    loggedIn,
    typeName: (typeId) => universe.structureName(typeId),
    search: (name) => esi("structure_search", { name }),
    structure: (id) => esi("structure_get", { id }),
  };
}

async function esi(command: string, args: Record<string, unknown>): Promise<HttpResult> {
  if (!inTauri()) return { status: 401, body: "" };
  try {
    return await invoke<HttpResult>(command, args);
  } catch (error) {
    const message = messageOf(error);
    if (message.toLowerCase().includes("log in")) return { status: 401, body: "" };
    return { status: 0, body: message };
  }
}

export async function sessionStatus(): Promise<SessionInfo> {
  if (!inTauri()) return emptySession;
  return invoke<SessionInfo>("session_status");
}

export async function login(): Promise<SessionInfo> {
  return invoke<SessionInfo>("login");
}

export async function logout(): Promise<SessionInfo> {
  return invoke<SessionInfo>("logout");
}

export async function setWaypoint(destinationId: number): Promise<void> {
  await invoke("set_waypoint", { destinationId });
}

export async function sendDiagnostic(text: string): Promise<void> {
  await invoke("send_diagnostic", { text });
}

export async function openPage(url: string): Promise<void> {
  if (inTauri()) {
    await invoke("open_page", { url });
    return;
  }
  window.open(url, "_blank", "noopener");
}

export async function hostInfo(): Promise<{ version: string; os: string }> {
  if (!inTauri()) return { version: "0.1.0", os: navigator.userAgent.includes("Windows") ? "windows" : "linux" };
  return invoke("app_info");
}

export async function pickLogFolder(): Promise<string | null> {
  return invoke<string | null>("pick_log_folder");
}

export async function useLogFolder(path: string): Promise<string> {
  return invoke<string>("use_log_folder", { path });
}

export async function guessLogFolder(): Promise<string | null> {
  return invoke<string | null>("guess_log_folder");
}

export async function listLogFiles(): Promise<string[]> {
  return invoke<string[]>("list_log_files");
}

export async function readLogFile(relative: string): Promise<string> {
  return invoke<string>("read_log_file", { relative });
}
