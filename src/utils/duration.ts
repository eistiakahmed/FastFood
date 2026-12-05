/**
 * Parses a duration string like "15m", "7d", "12h", "30s" (optionally
 * combined, e.g. "1d12h") into total seconds. Mirrors the format
 * jsonwebtoken accepts for `expiresIn`.
 */
export function parseDurationToSeconds(input: string): number {
  const match = /^(\d+(?:\.\d+)?(?:[smhd])?)+$/.exec(input.trim());
  if (!match) {
    throw new Error(`Invalid duration: "${input}"`);
  }

  const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  let total = 0;
  for (const part of input.trim().matchAll(/(\d+(?:\.\d+)?)([smhd]?)/g)) {
    const value = Number(part[1]);
    const unit = part[2] || 's';
    total += value * units[unit];
  }
  return Math.floor(total);
}
