import { describe, expect, it } from 'vitest';
import { generateArduPilotTune, serializeArduPilotParamFile } from './ardupilot';
import { buildBomSummary } from './bom';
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

  it('3. Arm material & propeller material selections recalculate frame mass, T:W ratio, power, and BOM notes', () => {
    const base = createPresetProject('edhitha-y3-120');
    const cfSnap = analyzeProject({ ...base, armMaterial: 'carbon_fiber', propellerMaterial: 'glass_filled_nylon' });
    const alSnap = analyzeProject({ ...base, armMaterial: 'aluminum_6061', propellerMaterial: 'abs_3d_printed' });

    expect(alSnap.frameMassG).toBeGreaterThan(cfSnap.frameMassG);
    expect(alSnap.twRatio).toBeLessThan(cfSnap.twRatio);
    expect(alSnap.electronics.totalPowerWatts).toBeGreaterThan(cfSnap.electronics.totalPowerWatts);

    const bom = buildBomSummary({ ...base, armMaterial: 'nylon_cf', propellerMaterial: 'carbon_fiber' }, cfSnap);
    expect(bom.armMaterialLabel).toContain('Nylon-CF');
    expect(bom.propellerMaterialLabel).toBe('Carbon Fiber');
    expect(bom.propellerCode).toBe('1045');
  });

  it('4. Detaching propeller zeroes motor thrust, disables blade hit-test, and flags BOM + ArduPilot pre-flight warnings', () => {
    const proj = createPresetProject('quad-x-450');
    const attachedSnap = analyzeProject(proj);
    expect(attachedSnap.detachedPropMotorIds).toEqual([]);

    const detachedProj = {
      ...proj,
      components: proj.components.map((c, i) =>
        c.category === 'motor' && i === 0
          ? { ...c, propellerAttached: false, mountType: 't_mount' as const, shaftDiameterMm: 3.17 as const }
          : c
      ),
    };
    const detachedMotor = detachedProj.components.find((c) => c.propellerAttached === false)!;
    const r = detachedMotor.propDiameterMm! / 2;
    const angle = getEffectivePropAngleRad(detachedMotor, detachedProj.arms);
    expect(
      hitTestPropellerMm(
        detachedMotor,
        detachedProj.arms,
        { x: detachedMotor.x + r * 0.9 * Math.cos(angle), y: detachedMotor.y + r * 0.9 * Math.sin(angle) },
        1.0
      )
    ).toBe(false);

    const detachedSnap = analyzeProject(detachedProj);
    expect(detachedSnap.detachedPropMotorIds).toHaveLength(1);
    expect(detachedSnap.twRatio).toBeLessThan(attachedSnap.twRatio);

    const bom = buildBomSummary(detachedProj, detachedSnap);
    expect(bom.detachedPropCount).toBe(1);

    const tune = generateArduPilotTune(detachedProj, detachedSnap, 'copter-4.6');
    expect(tune.warnings.some((w) => w.includes('detached propellers'))).toBe(true);
    expect(serializeArduPilotParamFile(tune, detachedProj.name)).toContain('PREFLIGHT:');
  });

  it('5. Live electronics calculations update voltage, RPM, power, ESC headroom, and flight time', () => {
    const proj3S = createPresetProject('edhitha-y3-120');
    proj3S.environment = { ...proj3S.environment, batteryCapacityMah: 2200, batteryCellCount: 3, voltageSagPct: 10 };
    const snap3S = analyzeProject(proj3S);

    expect(snap3S.electronics.nominalVoltageV).toBeCloseTo(11.1, 1);
    expect(snap3S.electronics.saggedVoltageV).toBeCloseTo(9.99, 2);
    expect(snap3S.electronics.noLoadRpm).toBeGreaterThan(snap3S.electronics.loadedRpm);
    expect(snap3S.electronics.totalPowerWatts).toBeGreaterThan(0);
    expect(snap3S.electronics.escHeadroomPct).not.toBeNull();
    expect(snap3S.electronics.estimatedFlightTimeMin).toBeGreaterThan(0);

    const projBigBatt = {
      ...proj3S,
      environment: { ...proj3S.environment, batteryCapacityMah: 4400, batteryCellCount: 4, voltageSagPct: 0 },
    };
    const snapBig = analyzeProject(projBigBatt);
    expect(snapBig.electronics.nominalVoltageV).toBeCloseTo(14.8, 1);
    expect(snapBig.electronics.estimatedFlightTimeMin).toBeGreaterThan(snap3S.electronics.estimatedFlightTimeMin);
  });
});
