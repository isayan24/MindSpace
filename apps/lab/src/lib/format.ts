export function parseBigIntSafe(raw: string | number | bigint | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'bigint') return raw >= 0n ? raw : null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || !Number.isInteger(raw)) return null;
    return BigInt(raw);
  }
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const val = BigInt(trimmed);
    return val >= 0n ? val : null;
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number | bigint | string | null | undefined): string {
  const big = parseBigIntSafe(bytes);
  if (big === null || big <= 0n) return '0 B';
  const value = Number(big);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}
