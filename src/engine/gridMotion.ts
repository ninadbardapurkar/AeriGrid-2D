export function computeTileElevation(
  distancePx: number,
  radiusPx: number
): number {
  if (
    !Number.isFinite(distancePx) ||
    !Number.isFinite(radiusPx) ||
    radiusPx <= 0 ||
    distancePx < 0
  ) {
    return 0;
  }
  if (distancePx >= radiusPx) return 0;
  const norm = 1 - distancePx / radiusPx;
  // Smooth cubic ease-out falloff in [0, 1]
  return 1 - Math.pow(1 - norm, 3);
}

export function computeWaveImpulse(
  distancePx: number,
  waveRadiusPx: number,
  bandWidthPx: number
): number {
  if (
    !Number.isFinite(distancePx) ||
    !Number.isFinite(waveRadiusPx) ||
    !Number.isFinite(bandWidthPx) ||
    bandWidthPx <= 0 ||
    waveRadiusPx < 0 ||
    distancePx < 0
  ) {
    return 0;
  }
  const delta = Math.abs(distancePx - waveRadiusPx);
  if (delta >= bandWidthPx) return 0;
  const norm = 1 - delta / bandWidthPx;
  return norm * norm;
}

export interface CharAssemblyVector {
  dx: number;
  dy: number;
  delayMs: number;
}

export function getDeterministicCharVector(index: number): CharAssemblyVector {
  const safeIdx = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  // Deterministic pseudo-hash so renders are pure, repeatable, and testable
  const h1 = ((safeIdx * 73 + 19) % 17) - 8; // [-8, +8]
  const h2 = ((safeIdx * 41 + 7) % 15) - 7; // [-7, +7]
  const dx = (h1 === 0 ? 3 : h1) * 2.5;
  const dy = (h2 === 0 ? -4 : h2) * 2.5;
  const delayMs = Math.min(safeIdx * 18, 480);
  return { dx, dy, delayMs };
}
