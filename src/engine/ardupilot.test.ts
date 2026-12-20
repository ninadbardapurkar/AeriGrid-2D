import { describe, expect, it } from 'vitest';
import {
  generateArduPilotTune,
  serializeArduPilotParamFile,
} from './ardupilot';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';

function getParam(
  params: Array<{ name: string; value: number }>,
  name: string
): number | undefined {
  return params.find((p) => p.name === name)?.value;
}

describe('ardupilot param & PID engine', () => {
  it('Test 1 (Frame Detection): edhitha-y3-120 detects FRAME_CLASS=7 & MOT_YAW_SV_ANGLE=30; quad-x-450 detects FRAME_CLASS=1, FRAME_TYPE=1', () => {
    const triProject = createPresetProject('edhitha-y3-120');
    const triAnalysis = analyzeProject(triProject);
    const triTune = generateArduPilotTune(triProject, triAnalysis, 'copter-4.6');

    expect(triTune.frame.frameClass).toBe(7);
    expect(getParam(triTune.params, 'FRAME_CLASS')).toBe(7);
    expect(getParam(triTune.params, 'MOT_YAW_SV_ANGLE')).toBe(30);

    const quadProject = createPresetProject('quad-x-450');
    const quadAnalysis = analyzeProject(quadProject);
    const quadTune = generateArduPilotTune(
      quadProject,
      quadAnalysis,
      'copter-4.6'
    );

    expect(quadTune.frame.frameClass).toBe(1);
    expect(quadTune.frame.frameType).toBe(1);
    expect(getParam(quadTune.params, 'FRAME_CLASS')).toBe(1);
    expect(getParam(quadTune.params, 'FRAME_TYPE')).toBe(1);
  });

  it('Test 2 (Vibration Notch Sync): INS_HNTCH_ENABLE=1, MODE=1, FREQ matches recommendedNotchHz, BW equals half of FREQ', () => {
    const project = createPresetProject('edhitha-y3-120');
    const analysis = analyzeProject(project);
    const tune = generateArduPilotTune(project, analysis, 'copter-4.6');

    expect(analysis.vibration.recommendedNotchHz).not.toBeNull();
    const expectedFreq = analysis.vibration.recommendedNotchHz!;

    expect(getParam(tune.params, 'INS_HNTCH_ENABLE')).toBe(1);
    expect(getParam(tune.params, 'INS_HNTCH_MODE')).toBe(1);
    expect(getParam(tune.params, 'INS_HNTCH_FREQ')).toBe(expectedFreq);
    expect(getParam(tune.params, 'INS_HNTCH_BW')).toBe(
      Math.max(10, Math.round(expectedFreq / 2))
    );
  });

  it('Test 3 (Prop Scaling & Firmware Target): 20" props lower INS_GYRO_FILTER & ATC_RAT_RLL_P vs 10"; copter-4.6 vs copter-4.7 switches PSC params', () => {
    const smallPropProject = createPresetProject('quad-x-450');
    smallPropProject.components = smallPropProject.components.map((c) =>
      c.category === 'motor' ? { ...c, propDiameterMm: 254 } : c
    );
    const smallAnalysis = analyzeProject(smallPropProject);
    const tune10 = generateArduPilotTune(
      smallPropProject,
      smallAnalysis,
      'copter-4.6'
    );

    const largePropProject = createPresetProject('quad-x-450');
    largePropProject.components = largePropProject.components.map((c) =>
      c.category === 'motor' ? { ...c, propDiameterMm: 508 } : c
    );
    const largeAnalysis = analyzeProject(largePropProject);
    const tune20 = generateArduPilotTune(
      largePropProject,
      largeAnalysis,
      'copter-4.6'
    );

    expect(getParam(tune20.params, 'INS_GYRO_FILTER')!).toBeLessThan(
      getParam(tune10.params, 'INS_GYRO_FILTER')!
    );
    expect(getParam(tune20.params, 'ATC_RAT_RLL_P')!).toBeLessThan(
      getParam(tune10.params, 'ATC_RAT_RLL_P')!
    );

    const tune46 = tune10;
    const tune47 = generateArduPilotTune(
      smallPropProject,
      smallAnalysis,
      'copter-4.7'
    );

    expect(getParam(tune46.params, 'PSC_ACCZ_P')).toBeDefined();
    expect(getParam(tune46.params, 'PSC_D_ACC_P')).toBeUndefined();

    expect(getParam(tune47.params, 'PSC_D_ACC_P')).toBeDefined();
    expect(getParam(tune47.params, 'PSC_ACCZ_P')).toBeUndefined();
    expect(getParam(tune47.params, 'PSC_D_ACC_P')!).toBeCloseTo(
      getParam(tune46.params, 'PSC_ACCZ_P')! * 0.1,
      2
    );
  });

  it('Test 4 (.param Format Integrity): every non-comment line matches strict PARAM,VALUE syntax with zero NaN/Infinity', () => {
    const project = createPresetProject('edhitha-y3-120');
    const analysis = analyzeProject(project);
    const tune = generateArduPilotTune(project, analysis, 'copter-4.6');
    const serialized = serializeArduPilotParamFile(tune, project.name);

    const lines = serialized.split('\n');
    const dataLines = lines.filter((l) => l.trim().length > 0 && !l.startsWith('#'));

    expect(dataLines.length).toBeGreaterThan(20);
    for (const line of dataLines) {
      expect(line).toMatch(/^[A-Z0-9_]+,-?\d+(\.\d+)?$/);
      expect(line).not.toContain('NaN');
      expect(line).not.toContain('Infinity');
    }
  });
});
