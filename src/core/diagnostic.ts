export function redact(text: string): string {
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/g, "Bearer [redacted]")
    .replace(/https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\S+/gi, "[webhook redacted]")
    .replace(/access_token[=:]\s*\S+/gi, "access_token=[redacted]")
    .replace(/refresh_token[=:]\s*\S+/gi, "refresh_token=[redacted]");
}

export function buildDiagnostic(input: {
  version: string;
  os: string;
  lastError: string | null;
  includeRoute: boolean;
  routeText: string | null;
  includeChat: boolean;
  chatExcerpt: string | null;
}): string {
  const lines = [
    "FoxHaul Intel diagnostic",
    `Version: ${input.version}`,
    `OS: ${input.os}`,
    `Last error: ${input.lastError ? redact(input.lastError) : "none"}`,
  ];
  if (input.includeRoute && input.routeText) {
    lines.push("Route:", redact(input.routeText));
  }
  if (input.includeChat && input.chatExcerpt) {
    lines.push("Game log excerpt:", redact(input.chatExcerpt));
  }
  return lines.join("\n");
}
