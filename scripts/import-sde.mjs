import { createReadStream, createWriteStream, existsSync, mkdirSync, statSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const cache = path.join(root, "data", "cache");
const snapshot = process.env.SDE_SNAPSHOT || "latest";
const base = `https://www.fuzzwork.co.uk/dump/${snapshot}/csv`;
const files = [
  "mapSolarSystems.csv",
  "mapSolarSystemJumps.csv",
  "staStations.csv",
  "mapDenormalize.csv",
  "invGroups.csv",
  "invTypes.csv",
];

const structureWords = ["Astrahus", "Fortizar", "Keepstar", "Raitaru", "Azbel", "Sotiyo", "Athanor", "Tatara", "Ansiblex", "Pharolux", "Tenebrex", "Metenox"];

function parseCsv(line) {
  const cells = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else quoted = false;
      } else current += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      cells.push(current);
      current = "";
    } else current += char;
  }
  cells.push(current);
  return cells;
}

async function download(name) {
  const dest = path.join(cache, name);
  if (existsSync(dest) && statSync(dest).size > 0) {
    console.log(`cached ${name}`);
    return dest;
  }
  const url = `${base}/${name}`;
  console.log(`downloading ${url}`);
  const response = await fetch(url, { headers: { "User-Agent": "FoxHaul Intel SDE import" } });
  if (!response.ok || !response.body) throw new Error(`${name} returned ${response.status}`);
  if (name === "mapSolarSystems.csv") {
    const modified = response.headers.get("last-modified") || new Date().toUTCString();
    await writeFile(path.join(cache, "snapshot.txt"), `${snapshot}\n${modified}\n${url}\n`);
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(dest));
  return dest;
}

function takeRecords(buffer) {
  const records = [];
  let quoted = false;
  let start = 0;
  for (let i = 0; i < buffer.length; i += 1) {
    const char = buffer[i];
    if (char === '"') {
      if (quoted && i + 1 >= buffer.length) return { records, rest: buffer.slice(start) };
      if (quoted && buffer[i + 1] === '"') i += 1;
      else quoted = !quoted;
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && i + 1 >= buffer.length) return { records, rest: buffer.slice(start) };
      const record = buffer.slice(start, i);
      if (char === "\r" && buffer[i + 1] === "\n") i += 1;
      start = i + 1;
      if (record.length > 0) records.push(record);
    }
  }
  return { records, rest: buffer.slice(start) };
}

async function table(file, onRow) {
  const input = createReadStream(file, { encoding: "utf8" });
  let header = null;
  let count = 0;
  let pending = "";
  const consume = (records) => {
    for (const record of records) {
      const cells = parseCsv(record);
      if (!header) {
        header = cells.map((cell) => cell.replace(/^\uFEFF/, ""));
        continue;
      }
      const row = {};
      header.forEach((name, index) => {
        row[name] = cells[index] ?? "";
      });
      onRow(row);
      count += 1;
    }
  };
  for await (const chunk of input) {
    pending += chunk;
    const taken = takeRecords(pending);
    pending = taken.rest;
    consume(taken.records);
  }
  if (pending.trim()) consume([pending]);
  return count;
}

await mkdir(cache, { recursive: true });
const paths = {};
for (const name of files) paths[name] = await download(name);

const snapshotText = existsSync(path.join(cache, "snapshot.txt"))
  ? (await readFile(path.join(cache, "snapshot.txt"), "utf8")).trim().split("\n")
  : [snapshot, "unknown", base];
const version = `fuzzwork ${snapshotText[0]} ${snapshotText[1]}`;

const systems = [];
await table(paths["mapSolarSystems.csv"], (row) => {
  systems.push([
    Number(row.solarSystemID),
    row.solarSystemName,
    Number(row.security),
    Number(row.x),
    Number(row.y),
    Number(row.z),
    Number(row.regionID),
  ]);
});

const jumps = [];
await table(paths["mapSolarSystemJumps.csv"], (row) => {
  jumps.push([Number(row.fromSolarSystemID), Number(row.toSolarSystemID)]);
});

const stations = [];
await table(paths["staStations.csv"], (row) => {
  stations.push([Number(row.stationID), row.stationName, Number(row.solarSystemID)]);
});

const gates = [];
await table(paths["mapDenormalize.csv"], (row) => {
  if (row.groupID !== "10") return;
  gates.push([Number(row.solarSystemID), Number(row.x), Number(row.y), Number(row.z)]);
});

const groups = new Map();
await table(paths["invGroups.csv"], (row) => {
  groups.set(row.groupID, { categoryId: row.categoryID, name: row.groupName });
});

const ships = [];
const structures = [];
await table(paths["invTypes.csv"], (row) => {
  const group = groups.get(row.groupID);
  const name = row.typeName;
  if (!group) return;
  const keepShip = group.categoryId === "6" && (row.published === "1" || name === "Bowhead" || name === "Avalanche");
  if (keepShip) ships.push([Number(row.typeID), name, Number(row.groupID), group.name]);
  if (structureWords.some((word) => name.includes(word))) structures.push([Number(row.typeID), name]);
});

if (systems.length < 5000 || jumps.length < 1000 || stations.length < 1000 || gates.length < 1000) {
  throw new Error(`SDE import looked incomplete: ${systems.length} systems, ${jumps.length} jumps, ${stations.length} stations, ${gates.length} gates`);
}

// Region ids from 11000000 up are wormhole, abyssal, and void space. None of
// them have stargates. Hauling only needs highsec, lowsec, and nullsec.
const kspaceIds = new Set(systems.filter((row) => row[6] < 11000000).map((row) => row[0]));
const kspace = systems.filter((row) => kspaceIds.has(row[0]));
const kspaceJumps = jumps.filter((row) => kspaceIds.has(row[0]) && kspaceIds.has(row[1]));
const kspaceStations = stations.filter((row) => kspaceIds.has(row[2]));
const kspaceGates = gates.filter((row) => kspaceIds.has(row[0]));
if (kspace.length < 5000 || kspaceJumps.length < 1000 || kspaceStations.length < 1000) {
  throw new Error(`K-space slice looked incomplete: ${kspace.length} systems, ${kspaceJumps.length} jumps, ${kspaceStations.length} stations`);
}

const data = { version, source: snapshotText[2] || base, systems: kspace, jumps: kspaceJumps, stations: kspaceStations, gates: kspaceGates, ships, structures };
mkdirSync(path.join(root, "public"), { recursive: true });
mkdirSync(path.join(root, "src-tauri", "resources"), { recursive: true });
await writeFile(path.join(root, "public", "universe.json"), JSON.stringify(data));

const dbPath = path.join(root, "src-tauri", "resources", "universe.sqlite");
if (existsSync(dbPath)) {
  const { unlinkSync } = await import("node:fs");
  unlinkSync(dbPath);
}
const db = new DatabaseSync(dbPath);
db.exec(`
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE systems (id INTEGER PRIMARY KEY, name TEXT, security REAL, x REAL, y REAL, z REAL, region_id INTEGER);
  CREATE TABLE jumps (a INTEGER, b INTEGER);
  CREATE TABLE stations (id INTEGER PRIMARY KEY, name TEXT, system_id INTEGER);
  CREATE TABLE gates (system_id INTEGER, x REAL, y REAL, z REAL);
  CREATE TABLE ships (id INTEGER PRIMARY KEY, name TEXT, group_id INTEGER, group_name TEXT);
  CREATE TABLE structures (id INTEGER PRIMARY KEY, name TEXT);
`);
const insertMeta = db.prepare("INSERT INTO meta VALUES (?, ?)");
const insertSystem = db.prepare("INSERT INTO systems VALUES (?, ?, ?, ?, ?, ?, ?)");
const insertJump = db.prepare("INSERT INTO jumps VALUES (?, ?)");
const insertStation = db.prepare("INSERT INTO stations VALUES (?, ?, ?)");
const insertGate = db.prepare("INSERT INTO gates VALUES (?, ?, ?, ?)");
const insertShip = db.prepare("INSERT INTO ships VALUES (?, ?, ?, ?)");
const insertStructure = db.prepare("INSERT INTO structures VALUES (?, ?)");
db.exec("BEGIN");
insertMeta.run("version", version);
insertMeta.run("source", data.source);
for (const row of kspace) insertSystem.run(...row);
for (const row of kspaceJumps) insertJump.run(...row);
for (const row of kspaceStations) insertStation.run(...row);
for (const row of kspaceGates) insertGate.run(...row);
for (const row of ships) insertShip.run(...row);
for (const row of structures) insertStructure.run(...row);
db.exec("COMMIT");
db.close();

console.log(`wrote ${kspace.length} systems, ${kspaceJumps.length} jumps, ${kspaceStations.length} stations, ${kspaceGates.length} gates, ${ships.length} ships, ${structures.length} structures`);
console.log(version);
