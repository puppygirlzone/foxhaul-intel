import { isKillWindow, redisqUrl, zkillSystemUrl } from "./zkill.ts";

/** Hosts the desktop shell is allowed to contact. Discord is not in this list; reports use the compiled webhook. */
export function assertPublicGet(url: string): void {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("bad url");
  }
  if (parsed.protocol !== "https:") throw new Error("only https");
  if (parsed.username || parsed.password) throw new Error("credentials in url are not allowed");
  if (parsed.port) throw new Error("unexpected port");
  if (url.includes("..") || url.includes("\\")) throw new Error("bad url");

  if (parsed.hostname === "zkillboard.com") {
    const match = parsed.pathname.match(/^\/api\/kills\/solarSystemID\/([0-9]+)\/pastSeconds\/([0-9]+)\/$/);
    if (!match || parsed.search) throw new Error("that zKill address is not allowed");
    zkillSystemUrl(Number(match[1]), Number(match[2]));
    if (!isKillWindow(Number(match[2]))) throw new Error("bad kill window");
    return;
  }

  if (parsed.hostname === "zkillredisq.zkillboard.com") {
    if (parsed.pathname !== "/listen.php") throw new Error("that zKill address is not allowed");
    const queue = parsed.searchParams.get("queueID") ?? "";
    redisqUrl(queue);
    if (parsed.searchParams.get("ttw") !== "10") throw new Error("bad redisq request");
    if ([...parsed.searchParams.keys()].some((key) => key !== "queueID" && key !== "ttw")) {
      throw new Error("bad redisq request");
    }
    return;
  }

  throw new Error("that address is not allowed");
}
