import { describe, expect, it } from 'vitest';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';
import { getEffectivePropAngleRad, hitTestPropellerMm } from './propeller';

describe('Procedural CAD Propeller Geometry & Clipping', () => {
  it('1. Increasing Edhitha Y3-120 props from 10" (254mm) to 14" (355.6mm) triggers ~26.6mm overlap', () => {
    const proj = createPresetProject('edhitha-y3-120');
    const baseSnap = analyzeProject(proj);
    expect(baseSnap.propClips).toHaveLength(0);

    // Resize all motors to 14" (355.6 mm)
    proj.components = proj.components.map((c) =>
      c.category === 'motor' ? { ...c, propDiameterMm: 355.6 } : c
    );
    const bigSnap = analyzeProject(proj);
    // Front motors are at (-164.5, 95) and (164.5, 95) -> 329.0mm apart
    // Overlap = 355.6 - 329.0 = 26.6mm (and front-to-rear is 285mm -> 70.6mm)
    expect(bigSnap.propClips.length).toBeGreaterThanOrEqual(1);
    const frontClip = bigSnap.propClips.find(
      (c) =>
        (c.motorAId === 'm-fl' && c.motorBId === 'm-fr') ||
        (c.motorAId === 'm-fr' && c.motorBId === 'm-fl')
    );
    expect(frontClip).toBeDefined();
    expect(frontClip!.overlapMm).toBeCloseTo(26.6, 1);
  });

  it('2. hitTestPropellerMm hits blade tip & sweep ring, but returns false on empty interior air & motor bell', () => {
    const proj = createPresetProject('edhitha-y3-120');
    const m1 = proj.components.find((c) => c.id === 'm-fl')!;
    const r = m1.propDiameterMm! / 2; // 127 mm
    const angle = getEffectivePropAngleRad(m1, proj.arms);

    // Blade tip (at 90% radius along blade 0) -> true
    const onBlade = {
      x: m1.x + r * 0.9 * Math.cos(angle),
      y: m1.y + r * 0.9 * Math.sin(angle),
    };
    expect(hitTestPropellerMm(m1, proj.arms, onBlade, 1.0)).toBe(true);

    // Outer dashed sweep circumference (90 deg away from blade, at r) -> true
    const onRing = {
      x: m1.x + r * Math.cos(angle + Math.PI / 2),
      y: m1.y + r * Math.sin(angle + Math.PI / 2),
    };
    expect(hitTestPropellerMm(m1, proj.arms, onRing, 1.0)).toBe(true);

    // Empty interior air between blades (90 deg away from blade, at 0.5*r) -> false
    const emptyAir = {
      x: m1.x + r * 0.5 * Math.cos(angle + Math.PI / 2),
      y: m1.y + r * 0.5 * Math.sin(angle + Math.PI / 2),
    };
    expect(hitTestPropellerMm(m1, proj.arms, emptyAir, 1.0)).toBe(false);

    // Central motor bell (dist = 5mm <= 14mm) -> false
    const onBell = { x: m1.x + 5, y: m1.y };
    expect(hitTestPropellerMm(m1, proj.arms, onBell, 1.0)).toBe(false);
  });
});
