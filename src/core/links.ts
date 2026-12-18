const KILL = /^https:\/\/zkillboard\.com\/kill\/[0-9]+\/$/;
const CHARACTER = /^https:\/\/zkillboard\.com\/character\/[0-9]+\/$/;
const SYSTEM = /^https:\/\/zkillboard\.com\/system\/[0-9]+\/$/;

export function killUrl(id: number): string {
  if (!Number.isInteger(id) || id <= 0) throw new Error("bad kill id");
  return `https://zkillboard.com/kill/${id}/`;
}

export function characterUrl(id: number): string {
  if (!Number.isInteger(id) || id <= 0) throw new Error("bad character id");
  return `https://zkillboard.com/character/${id}/`;
}

export function systemUrl(id: number): string {
  if (!Number.isInteger(id) || id <= 0) throw new Error("bad system id");
  return `https://zkillboard.com/system/${id}/`;
}

export function assertZkillPage(url: string): string {
  if (KILL.test(url) || CHARACTER.test(url) || SYSTEM.test(url)) return url;
  throw new Error("refusing to open this address");
}

export function eveSystemLink(systemId: number, name: string): string {
  if (!Number.isInteger(systemId) || systemId <= 0) throw new Error("bad system id");
  const safe = name.replace(/[<>]/g, "");
  return `<url=showinfo:5//${systemId}>${safe}</url>`;
}
