import { describe, expect, it } from 'vitest';
import {
  analyzeProject,
  computeAirDensityRatio,
  computeCrossSectionProps,
  stressUtilizationToGrayChannel,
} from './physics';
import { createPresetProject } from './presets';
import { DroneProject } from './types';

function makeSymmetricY3Project(batteryY = 0): DroneProject {
  const r = 180;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  return {
    id: 'test-y3',
    name: 'Symmetric Y3 Test',
    presetId: 'custom',
    environment: {
      altitudeAslM: 0,
      voltageSagPct: 0,
      blockageDeratePct: 0,
    },
    arms: [],
    components: [
      {
        id: 'm-fl',
        name: 'Motor FL',
        category: 'motor',
        x: r * Math.cos(rad(150)),
        y: r * Math.sin(rad(150)),
        z: 40,
        rotationDeg: 0,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 24,
        massG: 50,
        peakThrustG: 1000,
        propDiameterMm: 203,
        spinDirection: 'CW',
      },
      {
        id: 'm-fr',
        name: 'Motor FR',
        category: 'motor',
        x: r * Math.cos(rad(30)),
        y: r * Math.sin(rad(30)),
        z: 40,
        rotationDeg: 0,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 24,
        massG: 50,
        peakThrustG: 1000,
        propDiameterMm: 203,
        spinDirection: 'CCW',
      },
      {
        id: 'm-rear',
        name: 'Motor Rear',
        category: 'motor',
        x: 0,
        y: -r,
        z: 40,
        rotationDeg: 180,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 24,
        massG: 50,
        peakThrustG: 1000,
        propDiameterMm: 203,
        spinDirection: 'CW',
      },
      {
        id: 'bat-1',
        name: 'Battery',
        category: 'battery',
        x: 0,
        y: batteryY,
        z: 20,
        rotationDeg: 0,
        widthMm: 35,
        lengthMm: 100,
        heightMm: 25,
        massG: 180,
      },
    ],
  };
}

describe('AeroGrid 2D Physics Engine', () => {
  it('1. Symmetric 120° Y3 with COM at (0,0) allocates exact 1/3 AUW per motor', () => {
    const proj = makeSymmetricY3Project(0);
    const snap = analyzeProject(proj);

    expect(snap.com.x).toBeCloseTo(0, 4);
    expect(snap.com.y).toBeCloseTo(0, 4);
    expect(snap.comCotOffsetMm).toBeCloseTo(0, 4);

    const expectedPerMotor = snap.auwG / 3;
    expect(snap.motorHoverStates).toHaveLength(3);
    for (const m of snap.motorHoverStates) {
      expect(m.hoverThrustG).toBeCloseTo(expectedPerMotor, 2);
    }
    expect(snap.unstableHover).toBe(false);
  });

  it('2. Shifting 180g battery +40mm along +Y shifts COM.y > 0, increases front motor thrust, decreases tail thrust, and conserves AUW', () => {
    const baseSnap = analyzeProject(makeSymmetricY3Project(0));
    const shiftedSnap = analyzeProject(makeSymmetricY3Project(40));

    expect(shiftedSnap.com.y).toBeGreaterThan(baseSnap.com.y);
    expect(shiftedSnap.com.y).toBeCloseTo((180 * 40) / shiftedSnap.auwG, 4);

    const baseFl = baseSnap.motorHoverStates.find((m) => m.motorId === 'm-fl')!;
    const baseFr = baseSnap.motorHoverStates.find((m) => m.motorId === 'm-fr')!;
    const baseRear = baseSnap.motorHoverStates.find((m) => m.motorId === 'm-rear')!;

    const shiftedFl = shiftedSnap.motorHoverStates.find((m) => m.motorId === 'm-fl')!;
    const shiftedFr = shiftedSnap.motorHoverStates.find((m) => m.motorId === 'm-fr')!;
    const shiftedRear = shiftedSnap.motorHoverStates.find((m) => m.motorId === 'm-rear')!;

    expect(shiftedFl.hoverThrustG).toBeGreaterThan(baseFl.hoverThrustG);
    expect(shiftedFr.hoverThrustG).toBeGreaterThan(baseFr.hoverThrustG);
    expect(shiftedRear.hoverThrustG).toBeLessThan(baseRear.hoverThrustG);

    const totalHoverThrust = shiftedSnap.motorHoverStates.reduce(
      (acc, m) => acc + m.hoverThrustG,
      0
    );
    expect(totalHoverThrust).toBeCloseTo(shiftedSnap.auwG, 2);
  });

  it('3. 900m ASL (25°C) vs 0m sea level (15°C) reduces effective max thrust by ~10–13%', () => {
    const seaLevelRatio = computeAirDensityRatio(0, 15);
    const hotHighRatio = computeAirDensityRatio(900, 25);

    expect(seaLevelRatio).toBeCloseTo(1.0, 4);
    const reductionPct = (1 - hotHighRatio / seaLevelRatio) * 100;
    expect(reductionPct).toBeGreaterThanOrEqual(10);
    expect(reductionPct).toBeLessThanOrEqual(13.5);

    const proj0 = makeSymmetricY3Project(0);
    proj0.environment = { altitudeAslM: 0, ambientTempC: 15, voltageSagPct: 0, blockageDeratePct: 0 };
    const proj900 = makeSymmetricY3Project(0);
    proj900.environment = { altitudeAslM: 900, ambientTempC: 25, voltageSagPct: 0, blockageDeratePct: 0 };

    const snap0 = analyzeProject(proj0);
    const snap900 = analyzeProject(proj900);
    const thrustReductionPct =
      (1 - snap900.totalEffectiveThrustG / snap0.totalEffectiveThrustG) * 100;
    expect(thrustReductionPct).toBeCloseTo(reductionPct, 4);
  });

  it('4. Two 254mm (10-inch) props spaced 230mm apart report exact 24.0mm overlap', () => {
    const proj: DroneProject = {
      id: 'test-clip',
      name: 'Prop Clip Test',
      presetId: 'custom',
      environment: { altitudeAslM: 0, voltageSagPct: 0, blockageDeratePct: 0 },
      arms: [],
      components: [
        {
          id: 'm1',
          name: 'M1',
          category: 'motor',
          x: -115,
          y: 0,
          z: 40,
          rotationDeg: 0,
          widthMm: 28,
          lengthMm: 28,
          heightMm: 24,
          massG: 50,
          peakThrustG: 1000,
          propDiameterMm: 254,
          spinDirection: 'CW',
        },
        {
          id: 'm2',
          name: 'M2',
          category: 'motor',
          x: 115,
          y: 0,
          z: 40,
          rotationDeg: 0,
          widthMm: 28,
          lengthMm: 28,
          heightMm: 24,
          massG: 50,
          peakThrustG: 1000,
          propDiameterMm: 254,
          spinDirection: 'CCW',
        },
      ],
    };

    const snap = analyzeProject(proj);
    expect(snap.propClips).toHaveLength(1);
    expect(snap.propClips[0].overlapMm).toBeCloseTo(24.0, 4);
  });

  it('5. Cantilever bending unit check: 15x15mm rect arm (L=200mm, F=10N) and 16/14mm CF tube', () => {
    const rectProps = computeCrossSectionProps({
      kind: 'RECT',
      widthMm: 15,
      heightMm: 15,
    });
    expect(rectProps.momentOfInertiaMm4).toBeCloseTo(4218.75, 4);

    // 10 N = (10 / 9.80665) * 1000 g
    const forceG = (10 / 9.80665) * 1000;
    const proj: DroneProject = {
      id: 'test-bending',
      name: 'Bending Test',
      presetId: 'custom',
      environment: { altitudeAslM: 0, voltageSagPct: 0, blockageDeratePct: 0 },
      arms: [
        {
          id: 'arm-rect',
          name: 'Rect Arm',
          startX: 0,
          startY: 0,
          endX: 200,
          endY: 0,
          z: 30,
          motorId: 'm-rect',
          material: 'PLA',
          crossSection: { kind: 'RECT', widthMm: 15, heightMm: 15 },
        },
        {
          id: 'arm-tube',
          name: 'CF Tube Arm',
          startX: 0,
          startY: 0,
          endX: -200,
          endY: 0,
          z: 30,
          motorId: 'm-tube',
          material: 'CF_TUBE',
          crossSection: { kind: 'TUBE', odMm: 16, idMm: 14 },
        },
      ],
      components: [
        {
          id: 'm-rect',
          name: 'M Rect',
          category: 'motor',
          x: 200,
          y: 0,
          z: 40,
          rotationDeg: 0,
          widthMm: 28,
          lengthMm: 28,
          heightMm: 24,
          massG: 50,
          peakThrustG: forceG,
          propDiameterMm: 200,
          spinDirection: 'CW',
        },
        {
          id: 'm-tube',
          name: 'M Tube',
          category: 'motor',
          x: -200,
          y: 0,
          z: 40,
          rotationDeg: 0,
          widthMm: 28,
          lengthMm: 28,
          heightMm: 24,
          massG: 50,
          peakThrustG: forceG,
          propDiameterMm: 200,
          spinDirection: 'CCW',
        },
      ],
    };

    const snap = analyzeProject(proj);
    const rectArm = snap.armAnalyses.find((a) => a.armId === 'arm-rect')!;
    expect(rectArm.bendingMomentNmm).toBeCloseTo(2000, 2);
    expect(Math.abs(rectArm.bendingStressMPa - 3.556)).toBeLessThan(0.01);

    const tubeProps = computeCrossSectionProps({
      kind: 'TUBE',
      odMm: 16,
      idMm: 14,
    });
    const expectedTubeI = (Math.PI / 64) * (Math.pow(16, 4) - Math.pow(14, 4));
    expect(tubeProps.momentOfInertiaMm4).toBeCloseTo(expectedTubeI, 4);

    const tubeArm = snap.armAnalyses.find((a) => a.armId === 'arm-tube')!;
    const expectedTubeSigma = (2000 * 8) / expectedTubeI;
    expect(tubeArm.bendingStressMPa).toBeCloseTo(expectedTubeSigma, 2);
    expect(tubeArm.safetyFactor).toBeCloseTo(600 / expectedTubeSigma, 1);
  });

  it('6. Preset smoke checks: Y3-120 safe vs Y3-Asym prop clip & low SF', () => {
    const safeSnap = analyzeProject(createPresetProject('tricopter-y3-120'));
    expect(safeSnap.propClips.length).toBe(0);
    expect(safeSnap.minSafetyFactor).toBeGreaterThan(2.0);
    expect(safeSnap.unstableHover).toBe(false);

    const asymSnap = analyzeProject(createPresetProject('tricopter-y3-asym'));
    expect(asymSnap.propClips.length).toBeGreaterThan(0);
    expect(asymSnap.minSafetyFactor).toBeLessThan(2.0);
    expect(asymSnap.comCotOffsetMm).toBeGreaterThan(1.0);
  });

  it('7. Edhitha Y3-120 (800g Target) startup preset geometry, clearance, overhangs & SF', () => {
    const proj = createPresetProject('edhitha-y3-120');
    const snap = analyzeProject(proj);

    const m1 = proj.components.find((c) => c.id === 'm-fl')!;
    const m2 = proj.components.find((c) => c.id === 'm-fr')!;
    const m3 = proj.components.find((c) => c.id === 'm-rear')!;

    const frontSpan = Math.hypot(m2.x - m1.x, m2.y - m1.y);
    const frontToRearSpan = Math.abs(m1.y - m3.y);
    const propClearance = frontSpan - m1.propDiameterMm!;

    expect(frontSpan).toBeCloseTo(329.0, 0);
    expect(frontToRearSpan).toBeCloseTo(285.0, 4);
    expect(propClearance).toBeCloseTo(75.0, 0);

    expect(snap.propClips).toHaveLength(0);
    expect(snap.chassis.overhangIds).toHaveLength(0);
    expect(snap.chassis.isSelfIntersecting).toBe(false);
    expect(proj.chassis?.holes).toHaveLength(4);
    expect(snap.minSafetyFactor).toBeGreaterThanOrEqual(2.0);
    expect(snap.twRatio).toBeGreaterThanOrEqual(2.2);
    expect(snap.unstableHover).toBe(false);
  });

  it('8. Custom material with yieldStrengthMpa: null returns safetyFactor: null (no NaN or Infinity)', () => {
    const base = createPresetProject('edhitha-y3-120');
    const proj: DroneProject = {
      ...base,
      customMaterial: {
        name: 'Unknown Foam',
        densityGPerCm3: 0.8,
        yieldStrengthMpa: null,
        youngsModulusGpa: null,
      },
      arms: base.arms.map((a) => ({ ...a, material: 'CUSTOM' })),
    };

    const snap = analyzeProject(proj);
    expect(snap.armAnalyses.length).toBeGreaterThan(0);
    for (const arm of snap.armAnalyses) {
      expect(arm.safetyFactor).toBeNull();
      expect(arm.tipDeflectionMm).toBeNull();
    }
    expect(snap.minSafetyFactor).toBeNull();
  });

  it('9. stressUtilizationToGrayChannel returns > 180 RGB at u=0.1 and < 30 RGB at u>=0.9', () => {
    const lowGray = stressUtilizationToGrayChannel(0.1);
    const highGray = stressUtilizationToGrayChannel(0.9);
    const maxGray = stressUtilizationToGrayChannel(1.0);

    expect(lowGray).toBeGreaterThan(180);
    expect(highGray).toBeLessThan(30);
    expect(maxGray).toBe(0);
  });
});
