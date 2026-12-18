import { SHIP_CHOICES, type ShipClass } from "../core/ships.ts";
import type { Suggestion } from "../core/universe.ts";
import { KILL_WINDOWS } from "../core/zkill.ts";
import type { RouteMode } from "../core/route.ts";

export type FormState = {
  from: string;
  to: string;
  ship: ShipClass;
  mode: RouteMode;
  windowSeconds: number;
  avoid: string;
  pasted: string;
};

function Field({
  label,
  value,
  suggestions,
  onChange,
  onPick,
}: {
  label: string;
  value: string;
  suggestions: Suggestion[];
  onChange: (value: string) => void;
  onPick: (value: string) => void;
}) {
  const id = label.toLowerCase();
  return (
    <div className="suggest">
      <label htmlFor={id}>
        {label}
        <input id={id} value={value} autoComplete="off" placeholder="System or station" onChange={(event) => onChange(event.target.value)} />
      </label>
      {suggestions.length > 0 ? (
        <ul className="suggest-list">
          {suggestions.map((suggestion) => (
            <li key={`${suggestion.kind}:${suggestion.name}`}>
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onPick(suggestion.name)}>
                <span>{suggestion.name}</span>
                <span className="hint">{suggestion.detail}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function RouteForm({
  form,
  fromSuggestions,
  toSuggestions,
  busy,
  progress,
  onChange,
  onSubmit,
}: {
  form: FormState;
  fromSuggestions: Suggestion[];
  toSuggestions: Suggestion[];
  busy: boolean;
  progress: string;
  onChange: (patch: Partial<FormState>) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="waybill"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <p className="kicker">Route</p>
      <h1>Check a haul before you accept</h1>
      <p className="lede">
        Plan a stargate route, then look for recent freighter, DST, and hauler losses and fights sitting on a gate. Stations are size-checked. Player structures also need an access-list check for the logged-in character.
      </p>
      <div className="fields" style={{ marginTop: "1rem" }}>
        <Field label="From" value={form.from} suggestions={fromSuggestions} onChange={(from) => onChange({ from })} onPick={(from) => onChange({ from })} />
        <Field label="To" value={form.to} suggestions={toSuggestions} onChange={(to) => onChange({ to })} onPick={(to) => onChange({ to })} />
        <label>
          Ship
          <select value={form.ship} onChange={(event) => onChange({ ship: event.target.value as ShipClass })}>
            {SHIP_CHOICES.map((choice) => (
              <option key={choice.id} value={choice.id}>{choice.label}</option>
            ))}
          </select>
        </label>
        <label>
          Path
          <select value={form.mode} onChange={(event) => onChange({ mode: event.target.value as RouteMode })}>
            <option value="highsec">Highsec only</option>
            <option value="shortest">Shortest</option>
          </select>
        </label>
        <label>
          Kills from
          <select value={form.windowSeconds} onChange={(event) => onChange({ windowSeconds: Number(event.target.value) })}>
            {KILL_WINDOWS.map((entry) => (
              <option key={entry.seconds} value={entry.seconds}>Last {entry.label}</option>
            ))}
          </select>
        </label>
        <label>
          Avoid
          <input value={form.avoid} placeholder="Uedama, Sivala" onChange={(event) => onChange({ avoid: event.target.value })} />
        </label>
        <label className="span-2">
          Or paste a route
          <textarea value={form.pasted} placeholder={"Jita > Perimeter > Urlen"} onChange={(event) => onChange({ pasted: event.target.value })} />
        </label>
      </div>
      <div className="actions" style={{ marginTop: "0.9rem" }}>
        <button type="submit" disabled={busy}>{busy ? "Checking" : "Check route"}</button>
        {progress ? <span className="muted">{progress}</span> : null}
      </div>
      {form.ship === "jumpFreighter" ? (
        <p className="hint">A jump freighter still gets the stargate path. Cyno jumps are not planned.</p>
      ) : (
        <p className="hint">Losses of every hauling class are shown. The ship you pick is named in the docking check.</p>
      )}
    </form>
  );
}
