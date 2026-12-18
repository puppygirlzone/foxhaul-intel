const JUMP = /Jumping from .+ to ([A-Za-z0-9' -]+)/g;
const UNDOCK = /to ([A-Za-z0-9' -]+) solar system/g;

export function currentSystemFromLog(text: string): string | null {
  let found: string | null = null;
  for (const match of text.matchAll(JUMP)) found = match[1].trim();
  for (const match of text.matchAll(UNDOCK)) found = match[1].trim();
  return found;
}
