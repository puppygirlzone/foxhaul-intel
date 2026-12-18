export type ShipClass = "freighter" | "jumpFreighter" | "dst" | "blockadeRunner" | "hauler";

export const SHIP_CHOICES: Array<{ id: ShipClass; label: string }> = [
  { id: "freighter", label: "Freighter" },
  { id: "jumpFreighter", label: "Jump freighter" },
  { id: "dst", label: "DST" },
  { id: "blockadeRunner", label: "Blockade runner" },
  { id: "hauler", label: "Hauler" },
];

const HAUL_GROUPS = new Set([
  "Industrial",
  "Deep Space Transport",
  "Freighter",
  "Jump Freighter",
  "Blockade Runner",
]);

export function shipPhrase(ship: ShipClass): string {
  const found = SHIP_CHOICES.find((choice) => choice.id === ship);
  return found ? found.label.toLowerCase() : "hauler";
}

export function isHaulGroup(groupName: string, shipName: string): boolean {
  if (shipName === "Bowhead" || shipName === "Avalanche") return true;
  return HAUL_GROUPS.has(groupName);
}

export function isShipGroup(groupName: string): boolean {
  return groupName !== "Capsule";
}
