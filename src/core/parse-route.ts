/** Split a pasted route. System names can contain spaces, so this only splits on arrows, commas, or new lines. */
export function parseHopList(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const pieces = trimmed.split(/\s*(?:>|→|->)\s*|\s*,\s*|\n+/);
  return pieces.map((piece) => piece.trim()).filter((piece) => piece.length > 0);
}

export function parseAvoidList(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0);
}
