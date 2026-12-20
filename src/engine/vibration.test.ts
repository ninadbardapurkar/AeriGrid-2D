import { describe, expect, it } from 'vitest';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';
import {
  classifyVibrationStatus,
  computeCantileverNaturalFreqHz,
} from './vibration';

describe('vibration engine', () => {
  it('Test 1 (Exact Formula): computeCantileverNaturalFreqHz matches hand-calculated Rayleigh-Ritz value within 0.5 Hz', () => {
    // E = 70 GPa, I = 1000 mm^4 => EI = 70 * 1000 * 1e-3 = 70 N*m^2
    // L_eff = 200 mm => 0.2 m, L^3 = 0.008 m^3
    // motorTipMassG = 60 g, armEffectiveMassG = 50 g => m_eff = (60 + 0.24 * 50) / 1000 = 0.072 kg
    // k_eff = 3 * 70 / 0.008 = 26250 N/m
    // f_n = (1 / (2 * pi)) * sqrt(26250 / 0.072) = 96.101 Hz
    const expectedHz =
      (1 / (2 * Math.PI)) * Math.sqrt((3 * 70) / (0.072 * Math.pow(0.2, 3)));

    const actualHz = computeCantileverNaturalFreqHz({
      effectiveLengthMm: 200,
      areaMomentOfInertiaMm4: 1000,
      youngsModulusGpa: 70,
      motorTipMassG: 60,
      armEffectiveMassG: 50,
    });

    expect(actualHz).not.toBeNull();
    expect(Math.abs(actualHz! - expectedHz)).toBeLessThan(0.5);
  });

  it('Test 2 (Material Stiffness Shift): switching an arm from PETG to CF_TUBE increases naturalFreqHz significantly', () => {
    const petgProject = createPresetProject('edhitha-y3-120');
    petgProject.arms = petgProject.arms.map((a) => ({
      ...a,
      material: 'PETG',
    }));
    const petgAnalysis = analyzeProject(petgProject);

    const cfProject = createPresetProject('edhitha-y3-120');
    cfProject.arms = cfProject.arms.map((a) => ({
      ...a,
      material: 'CF_TUBE',
    }));
    const cfAnalysis = analyzeProject(cfProject);

    const petgFn = petgAnalysis.vibration.arms[0].naturalFreqHz!;
    const cfFn = cfAnalysis.vibration.arms[0].naturalFreqHz!;

    expect(petgFn).toBeGreaterThan(0);
    expect(cfFn).toBeGreaterThan(petgFn * 3);
  });

  it('Test 3 (Resonance Detection): naturalFreqHz within ±15% of hover 1P/BPF classifies as RESONANCE, and >1.3*bpfHoverHz flips to CLEAR', () => {
    const onePHoverHz = 100;
    const onePMaxHz = 140;
    const bpfHoverHz = 200;
    const bpfMaxHz = 280;

    // 195 Hz is 2.5% below bpfHoverHz (within ±15%)
    const res = classifyVibrationStatus({
      naturalFreqHz: 195,
      onePHoverHz,
      onePMaxHz,
      bpfHoverHz,
      bpfMaxHz,
    });
    expect(res.status).toBe('RESONANCE');

    // 320 Hz is well above 1.3 * bpfHoverHz (260 Hz) and above bpfMaxHz (280 Hz)
    const clear = classifyVibrationStatus({
      naturalFreqHz: 320,
      onePHoverHz,
      onePMaxHz,
      bpfHoverHz,
      bpfMaxHz,
    });
    expect(clear.status).toBe('CLEAR');
  });

  it('Test 4 (Custom Null Modulus): CUSTOM material with youngsModulusGpa: null returns naturalFreqHz: null and UNSPECIFIED with zero NaN/Infinity', () => {
    const project = createPresetProject('edhitha-y3-120');
    project.customMaterial = {
      name: 'Unrated Polymer',
      densityGPerCm3: 1.2,
      yieldStrengthMpa: null,
      youngsModulusGpa: null,
    };
    project.arms = project.arms.map((a) => ({
      ...a,
      material: 'CUSTOM',
    }));

    const analysis = analyzeProject(project);
    expect(analysis.vibration.worstStatus).toBe('UNSPECIFIED');
    expect(analysis.vibration.lowestNaturalFreqHz).toBeNull();
    for (const arm of analysis.vibration.arms) {
      expect(arm.naturalFreqHz).toBeNull();
      expect(arm.minHoverSepPct).toBeNull();
      expect(arm.status).toBe('UNSPECIFIED');
    }
  });
});
