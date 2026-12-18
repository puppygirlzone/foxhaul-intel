import type { SystemThreat } from "./kills.ts";

export type Verdict = {
  tone: "danger" | "caution" | "clear" | "unavailable";
  sentence: string;
};

export function routeVerdict(threats: SystemThreat[], windowLabel: string, incompleteFetch = false): Verdict {
  const list = [...threats];
  const danger = list.filter((threat) => threat.level === "danger");
  const caution = list.filter((threat) => threat.level === "caution");
  const unchecked = list.filter((threat) => threat.level === "unchecked");
  const incomplete = incompleteFetch || unchecked.length > 0 ? " Kill data is incomplete." : "";

  if (danger.length > 0) {
    const camps = danger.filter((threat) => threat.labels.includes("Camp")).length;
    const hauls = danger.filter((threat) => threat.labels.includes("Haul loss")).length;
    const parts: string[] = [];
    if (hauls > 0) parts.push(`${hauls} system${hauls === 1 ? "" : "s"} with a haul loss`);
    if (camps > 0) parts.push(`${camps} gate camp${camps === 1 ? "" : "s"}`);
    return {
      tone: "danger",
      sentence: `Danger in the last ${windowLabel}: ${parts.join(", ")}.${incomplete}`,
    };
  }
  if (caution.length > 0) {
    return {
      tone: "caution",
      sentence: `Caution in the last ${windowLabel}: ${caution.length} system${caution.length === 1 ? "" : "s"} with a fight on a gate.${incomplete}`,
    };
  }
  if (unchecked.length > 0) {
    return {
      tone: "unavailable",
      sentence: "Kill data unavailable. This is not an all-clear.",
    };
  }
  return {
    tone: "clear",
    sentence: `No haul losses or gate camps in the last ${windowLabel}.`,
  };
}
