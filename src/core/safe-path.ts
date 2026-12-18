/** Relative log path. Rejects anything that could leave the chosen folder. */
export function relativeLogPath(requested: string): string | null {
  if (!requested || requested.length > 240) return null;
  const normalized = requested.split("\\").join("/");
  if (normalized.startsWith("/") || normalized.includes(":")) return null;
  const parts = normalized.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) return null;
  if (!normalized.toLowerCase().endsWith(".txt")) return null;
  return parts.join("/");
}

export function defaultLogRoots(home: string, platform: "linux" | "win32"): string[] {
  if (platform === "win32") {
    return [`${home}\\Documents\\EVE\\logs`];
  }
  return [
    `${home}/Documents/EVE/logs`,
    `${home}/.local/share/Steam/steamapps/compatdata/8500/pfx/drive_c/users/steamuser/My Documents/EVE/logs`,
  ];
}
