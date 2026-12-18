/** EVE treats 0.45 and above as highsec. 0.45 displays as 0.5. */
export function isHighsec(security: number): boolean {
  return security >= 0.45;
}

export function displaySecurity(security: number): string {
  return (Math.round(security * 10) / 10).toFixed(1);
}

export function securityColor(security: number): string {
  const band = Math.round(Math.max(-1, Math.min(1, security)) * 10) / 10;
  if (band >= 1) return "#4aa3ff";
  if (band >= 0.9) return "#48b0e0";
  if (band >= 0.8) return "#3ec0a0";
  if (band >= 0.7) return "#4ec85a";
  if (band >= 0.6) return "#7ed14a";
  if (band >= 0.5) return "#f0e14a";
  if (band >= 0.4) return "#f0c44a";
  if (band >= 0.3) return "#f0a04a";
  if (band >= 0.2) return "#e07040";
  if (band >= 0.1) return "#d05040";
  if (band > 0) return "#c04040";
  return "#8a8f98";
}
