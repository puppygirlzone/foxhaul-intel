import { shipPhrase, type ShipClass } from "./ships.ts";

/**
 * Docking size for the ships FoxHaul flies.
 * CCP's Upwell table lets a freighter dock at Astrahus, Fortizar, Keepstar,
 * Raitaru, Azbel, Sotiyo, Athanor, and Tatara. Flex structures do not dock anyone.
 * A DST or hauler fits everywhere a freighter fits.
 */
const DOCKABLE = ["Astrahus", "Fortizar", "Keepstar", "Raitaru", "Azbel", "Sotiyo", "Athanor", "Tatara"];
const NO_DOCK = ["Ansiblex", "Pharolux", "Tenebrex", "Metenox"];

export type SizeResult = "yes" | "no" | "unknown";
export type AccessKind = "npc" | "on-list" | "not-on-list" | "login-required" | "not-a-station" | "unknown";

export type DockReport = {
  place: string;
  size: SizeResult;
  sizeReason: string;
  access: AccessKind;
  accessReason: string;
  canDock: boolean;
  headline: string;
};

export function structureSize(typeName: string): { size: SizeResult; reason: string } {
  if (/wreck|blueprint|quantum core|fragment|token|construction|non-?interactable|do not translate/i.test(typeName)) {
    return { size: "no", reason: `${typeName} is not a place a ship docks.` };
  }
  if (NO_DOCK.some((word) => typeName.includes(word))) {
    return { size: "no", reason: `${typeName} has no docking.` };
  }
  const family = DOCKABLE.find((word) => typeName.includes(word));
  if (family) {
    return { size: "yes", reason: `${typeName} can physically dock a freighter, DST, or hauler.` };
  }
  return { size: "unknown", reason: `${typeName} is not a docking type this app knows.` };
}

export function dockReport(input: {
  placeName: string;
  ship: ShipClass;
  kind: "npc-station" | "player-structure" | "solar-system" | "unknown";
  structureTypeName?: string | null;
  access?: AccessKind;
}): DockReport {
  const ship = shipPhrase(input.ship);
  const place = input.placeName;

  if (input.kind === "solar-system") {
    return {
      place,
      size: "unknown",
      sizeReason: "A solar system is not a dock.",
      access: "not-a-station",
      accessReason: "Pick a station or structure if you need a docking check.",
      canDock: false,
      headline: "This is a solar system, not a station.",
    };
  }

  if (input.kind === "npc-station") {
    return {
      place,
      size: "yes",
      sizeReason: `An NPC station can physically dock a ${ship}.`,
      access: "npc",
      accessReason: "NPC station. There is no corporate access list. Faction standings were not checked.",
      canDock: true,
      headline: `Size is fine for a ${ship}. Faction standings were not checked.`,
    };
  }

  if (input.kind === "unknown" || input.access === "login-required") {
    return {
      place,
      size: "unknown",
      sizeReason: "Size was not checked.",
      access: "login-required",
      accessReason: "Log in with the hauler character. EVE only answers an access-list check for the logged-in character.",
      canDock: false,
      headline: "Log in to check the access list.",
    };
  }

  if (input.access === "not-on-list") {
    return {
      place,
      size: "unknown",
      sizeReason: "Size was not checked because EVE hid this structure.",
      access: "not-on-list",
      accessReason: "EVE refused this character. That means they are not on the access list.",
      canDock: false,
      headline: "Not on the access list.",
    };
  }

  const named = input.structureTypeName ?? "";
  const size = named ? structureSize(named) : { size: "unknown" as const, reason: "Structure type was not returned." };
  const onList = input.access === "on-list";
  const canDock = onList && size.size === "yes";
  let headline = "Docking is not confirmed.";
  if (canDock) headline = `On the access list. A ${ship} can dock here.`;
  else if (onList && size.size === "no") headline = "On the access list, but this ship cannot dock here.";
  else if (onList) headline = "On the access list, but the docking size is unknown.";

  return {
    place,
    size: size.size,
    sizeReason: size.reason,
    access: onList ? "on-list" : "unknown",
    accessReason: onList
      ? "This character can see the structure, so they are on the access list."
      : "The access list was not confirmed.",
    canDock,
    headline,
  };
}
