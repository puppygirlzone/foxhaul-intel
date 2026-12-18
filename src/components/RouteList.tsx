import type { SystemThreat } from "../core/kills.ts";
import type { RouteSystem } from "../core/route.ts";
import { displaySecurity, securityColor } from "../core/security.ts";

function badgeClass(label: string): string {
  if (label === "Gate fight") return "badge caution";
  if (label === "Not checked") return "badge muted";
  return "badge danger";
}

export function RouteList({
  path,
  threats,
  selectedId,
  onSelect,
}: {
  path: RouteSystem[];
  threats: Map<number, SystemThreat>;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  if (path.length === 0) return <p className="muted">The route list will show here.</p>;
  return (
    <ol className="route-list">
      {path.map((system, index) => {
        const threat = threats.get(system.id);
        const labels = threat?.labels ?? [];
        return (
          <li key={`${system.id}-${index}`}>
            <button type="button" className={selectedId === system.id ? "hop on" : "hop"} onClick={() => onSelect(system.id)}>
              <span className="sec" style={{ color: securityColor(system.security) }}>{displaySecurity(system.security)}</span>
              <span className="hop-name">{system.name}</span>
              {labels.length > 0 ? (
                <span className="hop-badges">
                  {labels.map((label) => (
                    <span key={label} className={badgeClass(label)}>{label}</span>
                  ))}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
