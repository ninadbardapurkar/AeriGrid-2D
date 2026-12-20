import { describe, expect, it } from 'vitest';
import {
  computeTileElevation,
  computeWaveImpulse,
  getDeterministicCharVector,
} from './gridMotion';

describe('gridMotion engine', () => {
  it('computeTileElevation returns 1 at 0px, strictly decreases within radius, and 0 outside', () => {
    const atZero = computeTileElevation(0, 140);
    const atNear = computeTileElevation(40, 140);
    const atMid = computeTileElevation(90, 140);
    const atEdge = computeTileElevation(140, 140);
    const outside = computeTileElevation(200, 140);

    expect(atZero).toBe(1);
    expect(atNear).toBeGreaterThan(atMid);
    expect(atMid).toBeGreaterThan(0);
    expect(atEdge).toBe(0);
    expect(outside).toBe(0);
    expect(computeTileElevation(-5, 140)).toBe(0);
  });

  it('computeWaveImpulse peaks at waveRadiusPx and decays to 0 outside bandWidthPx', () => {
    expect(computeWaveImpulse(150, 150, 60)).toBe(1);
    expect(computeWaveImpulse(120, 150, 60)).toBeGreaterThan(0);
    expect(computeWaveImpulse(120, 150, 60)).toBeLessThan(1);
    expect(computeWaveImpulse(220, 150, 60)).toBe(0);
  });

  it('getDeterministicCharVector returns identical finite outputs for identical indices', () => {
    const a1 = getDeterministicCharVector(7);
    const a2 = getDeterministicCharVector(7);
    expect(a1).toEqual(a2);
    expect(Number.isFinite(a1.dx)).toBe(true);
    expect(Number.isFinite(a1.dy)).toBe(true);
    expect(Number.isFinite(a1.delayMs)).toBe(true);
  });
});
