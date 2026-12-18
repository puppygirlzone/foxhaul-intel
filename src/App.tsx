import { useCallback, useEffect, useRef, useState } from "react";
import {
  guessLogFolder,
  hostInfo,
  inTauri,
  listLogFiles,
  loadUniverseData,
  login,
  logout,
  messageOf,
  openPage,
  pickLogFolder,
  publicGet,
  readLogFile,
  resolveNames,
  sendDiagnostic,
  sessionStatus,
  setWaypoint,
  structureClient,
  useLogFolder,
  type SessionInfo,
} from "./bridge.ts";
import { DockCard } from "./components/DockCard.tsx";
import { Header } from "./components/Header.tsx";
import { KillList } from "./components/KillList.tsx";
import { LogsDialog } from "./components/LogsDialog.tsx";
import { RouteForm, type FormState } from "./components/RouteForm.tsx";
import { RouteList } from "./components/RouteList.tsx";
import { RouteMap } from "./components/RouteMap.tsx";
import type { StructureOption } from "./core/acl.ts";
import { checkRoute, type ReadyRoute } from "./core/check.ts";
import { buildDiagnostic, redact } from "./core/diagnostic.ts";
import { currentSystemFromLog } from "./core/eve-log.ts";
import type { Kill } from "./core/kills.ts";
import { assertZkillPage, eveSystemLink } from "./core/links.ts";
import { rescore } from "./core/rescore.ts";
import type { Suggestion, Universe } from "./core/universe.ts";
import { buildUniverse } from "./core/universe.ts";
import { attachNames, characterIds, parseKillList, parseRedisq, redisqUrl, zkillSystemUrl } from "./core/zkill.ts";
import { fixtureRoute, fixtureUniverse, isFixture } from "./fixture.ts";

const LOG_KEY = "foxhaul-intel-log";
const LOG_DIR = "foxhaul-intel-logs-dir";
const QUEUE_KEY = "foxhaul-intel-queue";

const startingForm: FormState = {
  from: "",
  to: "",
  ship: "freighter",
  mode: "highsec",
  windowSeconds: 24 * 3600,
  avoid: "",
  pasted: "",
};

type Choice = { end: "from" | "to"; options: StructureOption[] };
type Lookup = { id: number; name: string; kills: Kill[]; note: string };

function storedLog(): string[] {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line): line is string => typeof line === "string").slice(-200);
  } catch {
    return [];
  }
}

function queueId(): string {
  const existing = localStorage.getItem(QUEUE_KEY);
  if (existing && /^[A-Za-z0-9-]{8,64}$/.test(existing)) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(QUEUE_KEY, created);
  return created;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function suggestionsFor(universe: Universe | null, query: string): Suggestion[] {
  if (!universe || query.trim().length < 2) return [];
  const resolved = universe.resolve(query);
  const typed = query.trim().toLowerCase();
  if (resolved.kind === "station" && resolved.station.name.toLowerCase() === typed) return [];
  if (resolved.kind === "system" && resolved.system.name.toLowerCase() === typed) return [];
  return universe.suggest(query);
}

async function withNames(kills: Map<number, Kill[]>): Promise<Map<number, Kill[]>> {
  const names = await resolveNames(characterIds([...kills.values()].flat()));
  if (names.size === 0) return kills;
  const next = new Map<number, Kill[]>();
  for (const [id, list] of kills) next.set(id, attachNames(list, names));
  return next;
}

export default function App() {
  const fixture = isFixture();
  const [universe, setUniverse] = useState<Universe | null>(fixture ? fixtureUniverse() : null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(startingForm);
  const [route, setRoute] = useState<ReadyRoute | null>(fixture ? fixtureRoute : null);
  const [checkedWindow, setCheckedWindow] = useState(24 * 3600);
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(fixture ? 2 : null);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [notice, setNotice] = useState("");
  const [session, setSession] = useState<SessionInfo>({ loggedIn: false, name: null, loginConfigured: false, reportConfigured: false });
  const [logsOpen, setLogsOpen] = useState(false);
  const [appLog, setAppLog] = useState<string[]>(storedLog);
  const [logFolder, setLogFolder] = useState("");
  const [gameSystem, setGameSystem] = useState<string | null>(null);
  const [includeRoute, setIncludeRoute] = useState(false);
  const [includeChat, setIncludeChat] = useState(false);
  const [chatExcerpt, setChatExcerpt] = useState<string | null>(null);
  const [sendNote, setSendNote] = useState("");
  const [version, setVersion] = useState("0.1.0");
  const [os, setOs] = useState("linux");
  const windowRef = useRef(checkedWindow);
  windowRef.current = checkedWindow;
  const live = useRef<(kill: Kill) => void>(() => {});

  const remember = useCallback((line: string) => {
    const entry = `${new Date().toISOString()} ${redact(line)}`;
    setAppLog((prev) => {
      const next = [...prev, entry].slice(-200);
      localStorage.setItem(LOG_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    hostInfo().then((info) => {
      setVersion(info.version);
      setOs(info.os);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (fixture) return;
    let cancel = false;
    loadUniverseData()
      .then((data) => {
        if (!cancel) setUniverse(buildUniverse(data));
      })
      .catch((loadError) => {
        if (!cancel) setMapError(messageOf(loadError));
      });
    sessionStatus().then((info) => {
      if (!cancel) setSession(info);
    }).catch(() => {});
    return () => {
      cancel = true;
    };
  }, [fixture]);

  useEffect(() => {
    if (fixture || !inTauri()) return;
    const saved = localStorage.getItem(LOG_DIR);
    const apply = saved ? useLogFolder(saved) : guessLogFolder().then((path) => path);
    apply
      .then((path) => {
        if (!path) return;
        localStorage.setItem(LOG_DIR, path);
        setLogFolder(path);
      })
      .catch(() => {});
  }, [fixture]);

  useEffect(() => {
    if (!logFolder || !inTauri()) return;
    listLogFiles()
      .then(async (files) => {
        const game = files.find((file) => file.toLowerCase().includes("gamelog"));
        if (!game) return;
        const text = await readLogFile(game);
        setGameSystem(currentSystemFromLog(text));
      })
      .catch((readError) => remember(messageOf(readError)));
  }, [logFolder, remember]);

  useEffect(() => {
    live.current = (kill) => {
      if (!universe) return;
      setRoute((current) => {
        if (!current || !current.path.some((system) => system.id === kill.systemId)) return current;
        const existing = current.kills.get(kill.systemId) ?? [];
        if (existing.some((item) => item.id === kill.id)) return current;
        const kills = new Map(current.kills);
        kills.set(kill.systemId, [kill, ...existing]);
        return rescore(current, universe, kills, windowRef.current);
      });
      const ids = characterIds([kill]);
      void resolveNames(ids).then((names) => {
        if (names.size === 0) return;
        setRoute((current) => {
          if (!current) return current;
          const kills = new Map<number, Kill[]>();
          for (const [systemId, list] of current.kills) kills.set(systemId, attachNames(list, names));
          return { ...current, kills };
        });
      });
    };
  }, [universe]);

  useEffect(() => {
    if (fixture || !universe) return;
    let stop = false;
    const queue = queueId();
    const run = async () => {
      while (!stop) {
        try {
          const response = await publicGet(redisqUrl(queue));
          if (stop) return;
          if (response.status !== 200) {
            await wait(4000);
            continue;
          }
          const kill = parseRedisq(response.body, universe.shipName);
          if (kill) live.current(kill);
        } catch {
          await wait(4000);
        }
      }
    };
    void run();
    return () => {
      stop = true;
    };
  }, [fixture, universe]);

  async function submit(nextForm: FormState = form) {
    if (!universe) {
      setError(mapError ?? "The star map is still loading.");
      return;
    }
    setBusy(true);
    setError(null);
    setChoice(null);
    setNotice("");
    setProgress("Checking the route");
    try {
      const client = session.loggedIn
        ? structureClient(true, universe)
        : session.loginConfigured
          ? structureClient(false, universe)
          : null;
      const result = await checkRoute({
        universe,
        from: nextForm.from,
        to: nextForm.to,
        pasted: nextForm.pasted,
        avoid: nextForm.avoid,
        mode: nextForm.mode,
        ship: nextForm.ship,
        windowSeconds: nextForm.windowSeconds,
        fetcher: fixture ? async () => ({ status: 200, body: "[]" }) : (url) => publicGet(url),
        client,
        onProgress: (done, total) => setProgress(`Checking kills ${done} of ${total}`),
      });
      if (result.kind === "error") {
        setRoute(null);
        setError(result.message);
        setLastError(result.message);
        remember(result.message);
        return;
      }
      if (result.kind === "choose") {
        setChoice({ end: result.end, options: result.options });
        return;
      }
      const ready = { ...result.route, kills: await withNames(result.route.kills) };
      setRoute(ready);
      setCheckedWindow(nextForm.windowSeconds);
      setSelectedId(ready.path[0]?.id ?? null);
      setLookup(null);
      remember(ready.verdict.sentence);
    } catch (checkError) {
      const message = messageOf(checkError);
      setError(message);
      setLastError(message);
      remember(message);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  async function selectSystem(id: number) {
    setSelectedId(id);
    if (!universe) return;
    if (route?.path.some((system) => system.id === id) && route.kills.has(id)) {
      setLookup(null);
      return;
    }
    if (route?.path.some((system) => system.id === id)) {
      setLookup(null);
      return;
    }
    const name = universe.systems.find((system) => system.id === id)?.name ?? `System ${id}`;
    setLookup({ id, name, kills: [], note: "Loading kills…" });
    try {
      const response = await publicGet(zkillSystemUrl(id, form.windowSeconds));
      const parsed = response.status === 200 ? parseKillList(response.body, universe.shipName) : { ok: false as const, message: "status" };
      if (!parsed.ok) {
        setLookup({ id, name, kills: [], note: "Kill data unavailable. This is not an all-clear." });
        return;
      }
      setLookup({
        id,
        name,
        kills: await withNames(new Map([[id, parsed.kills]])).then((named) => named.get(id) ?? []),
        note: "These kills are a lookup. They are not part of the route verdict.",
      });
    } catch {
      setLookup({ id, name, kills: [], note: "Kill data unavailable. This is not an all-clear." });
    }
  }

  function pickStructure(option: StructureOption) {
    if (!choice) return;
    const twins = choice.options.filter((item) => item.name.toLowerCase() === option.name.toLowerCase());
    const value = twins.length === 1 ? option.name : String(option.id);
    const next = { ...form, [choice.end]: value };
    setForm(next);
    setChoice(null);
    void submit(next);
  }

  async function copyDestination() {
    if (!route) return;
    const last = route.path[route.path.length - 1];
    if (!last) return;
    try {
      await navigator.clipboard.writeText(eveSystemLink(last.id, last.name));
      setNotice("Copied the destination link.");
    } catch {
      setNotice("Could not copy the link.");
    }
  }

  async function sendDestination() {
    if (!route) return;
    const last = route.path[route.path.length - 1];
    if (!last) return;
    try {
      await setWaypoint(last.id);
      setNotice(`Set in EVE sends the destination system to EVE as ${session.name ?? "the logged-in character"}. Destination set.`);
    } catch (waypointError) {
      setNotice(messageOf(waypointError));
    }
  }

  async function onSession() {
    try {
      setSigningIn(true);
      setSession(session.loggedIn ? await logout() : await login());
    } catch (loginError) {
      const message = messageOf(loginError);
      setError(message);
      remember(message);
    } finally {
      setSigningIn(false);
    }
  }

  async function commitFolder(path: string) {
    if (!inTauri() || !path.trim()) return;
    try {
      const stored = await useLogFolder(path.trim());
      localStorage.setItem(LOG_DIR, stored);
      setLogFolder(stored);
    } catch (folderError) {
      remember(messageOf(folderError));
    }
  }

  async function chooseFolder() {
    try {
      const path = await pickLogFolder();
      if (!path) return;
      localStorage.setItem(LOG_DIR, path);
      setLogFolder(path);
    } catch (folderError) {
      remember(messageOf(folderError));
    }
  }

  async function findLogs() {
    try {
      const path = await guessLogFolder();
      if (!path) {
        remember("No EVE logs folder was found in the usual places.");
        return;
      }
      localStorage.setItem(LOG_DIR, path);
      setLogFolder(path);
    } catch (folderError) {
      remember(messageOf(folderError));
    }
  }

  async function toggleChat(include: boolean) {
    setIncludeChat(include);
    if (!include) {
      setChatExcerpt(null);
      return;
    }
    if (!inTauri()) return;
    try {
      const files = await listLogFiles();
      const chat = files.find((file) => file.toLowerCase().includes("chat"));
      setChatExcerpt(chat ? await readLogFile(chat) : null);
    } catch (readError) {
      setChatExcerpt(null);
      remember(messageOf(readError));
    }
  }

  async function open(url: string) {
    try {
      await openPage(assertZkillPage(url));
    } catch (openError) {
      remember(messageOf(openError));
    }
  }

  async function copyReport() {
    try {
      await navigator.clipboard.writeText(preview);
      setSendNote("Copied the report.");
    } catch {
      setSendNote("Could not copy the report.");
    }
  }

  async function sendReport() {
    try {
      await sendDiagnostic(preview);
      setSendNote("Report sent.");
      remember("Diagnostic report sent.");
    } catch (sendError) {
      setSendNote(messageOf(sendError));
    }
  }

  const preview = buildDiagnostic({
    version,
    os,
    lastError,
    includeRoute,
    routeText: route?.summary ?? null,
    includeChat,
    chatExcerpt,
  }).slice(0, 1800);

  const onRoute = Boolean(route && selectedId && route.path.some((system) => system.id === selectedId));
  const selected = route?.path.find((system) => system.id === selectedId) ?? null;
  const killName = onRoute ? selected?.name ?? null : lookup?.id === selectedId ? lookup.name : null;
  const killId = killName ? selectedId : null;
  const kills = onRoute && route && selectedId ? route.kills.get(selectedId) ?? [] : lookup?.id === selectedId ? lookup.kills : [];
  const killNote = onRoute ? null : lookup?.id === selectedId ? lookup.note : null;
  const destination = route?.path[route.path.length - 1];

  return (
    <>
      <Header
        onLogs={() => setLogsOpen(true)}
        session={session.name}
        onSession={session.loginConfigured ? () => void onSession() : null}
        sessionLabel={signingIn ? "Waiting for EVE" : session.loggedIn ? "Log out" : "Log in"}
      />
      <main className="wrap">
        <RouteForm
          form={form}
          fromSuggestions={suggestionsFor(universe, form.from)}
          toSuggestions={suggestionsFor(universe, form.to)}
          busy={busy}
          progress={progress}
          onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
          onSubmit={() => void submit()}
        />
        {gameSystem ? (
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setForm((current) => ({ ...current, from: gameSystem }))}>
              Use {gameSystem} as From
            </button>
          </div>
        ) : null}
        {!session.loggedIn ? (
          <p className="hint">
            Log in with the hauler character to check a player structure's access list. NPC stations do not use one. Faction standings are not checked.
          </p>
        ) : null}
        {mapError ? <p className="banner unavailable">{mapError}</p> : null}
        {error ? <p className="banner unavailable">{error}</p> : null}
        {choice ? (
          <section className="card">
            <h2>Which structure is the {choice.end === "from" ? "pickup" : "dropoff"}?</h2>
            <div className="actions">
              {choice.options.map((option) => (
                <button key={option.id} type="button" className="secondary" onClick={() => pickStructure(option)}>
                  {option.name}
                </button>
              ))}
            </div>
          </section>
        ) : null}
        {route ? (
          <>
            <section className={`banner ${route.verdict.tone}`} role="status">
              <strong>{route.verdict.tone === "clear" ? "Clear" : route.verdict.tone === "unavailable" ? "Not checked" : route.verdict.tone === "caution" ? "Caution" : "Danger"}</strong>
              <p>{route.verdict.sentence}</p>
              <p className="muted">
                {route.jumps} jumps · {route.modeLabel} · Kills fetched {route.fetchedAt}
              </p>
            </section>
            {route.gaps.map((gap) => (
              <p key={gap} className="gap">{gap}</p>
            ))}
            {route.shipNote ? <p className="hint">{route.shipNote}</p> : null}
            <div className="docks">
              <DockCard title="Pickup" report={route.pickup} />
              <DockCard title="Dropoff" report={route.dropoff} />
            </div>
            {destination ? (
              <section className="card">
                <h2>Destination</h2>
                <p className="muted">Set in EVE sends the destination system to EVE as {session.name ?? "the logged-in character"}.</p>
                <div className="actions">
                  <button type="button" className="secondary" onClick={() => void copyDestination()}>
                    Copy destination link
                  </button>
                  <button type="button" onClick={() => void sendDestination()} disabled={!inTauri()}>
                    Set in EVE
                  </button>
                </div>
                {notice ? <p className="muted">{notice}</p> : null}
              </section>
            ) : null}
            <div className="stage">
              <RouteMap systems={universe?.systems ?? []} path={route.path} threats={route.threats} selectedId={selectedId} onSelect={(id) => void selectSystem(id)} />
              <div className="side">
                <section className="card">
                  <div className="side-head">
                    <h2>Route</h2>
                  </div>
                  <RouteList path={route.path} threats={route.threats} selectedId={selectedId} onSelect={(id) => void selectSystem(id)} />
                </section>
                <section className="card">
                  <KillList systemName={killName} systemId={killId} kills={kills} note={killNote} onOpen={(url) => void open(url)} />
                </section>
              </div>
            </div>
          </>
        ) : (
          <div className="stage">
            <RouteMap systems={universe?.systems ?? []} path={[]} threats={new Map()} selectedId={null} onSelect={(id) => void selectSystem(id)} />
            <section className="card">
              <RouteList path={[]} threats={new Map()} selectedId={null} onSelect={() => {}} />
            </section>
          </div>
        )}
      </main>
      {logsOpen ? (
        <LogsDialog
          appLog={appLog}
          logFolder={logFolder}
          gameSystem={gameSystem}
          includeRoute={includeRoute}
          includeChat={includeChat}
          preview={preview}
          reportConfigured={session.reportConfigured}
          sendNote={sendNote}
          desktop={inTauri()}
          onClose={() => setLogsOpen(false)}
          onPickFolder={() => void chooseFolder()}
          onGuessFolder={() => void findLogs()}
          onFolderText={setLogFolder}
          onFolderCommit={(value) => void commitFolder(value)}
          onIncludeRoute={setIncludeRoute}
          onIncludeChat={(value) => void toggleChat(value)}
          onCopy={() => void copyReport()}
          onSend={() => void sendReport()}
        />
      ) : null}
    </>
  );
}
