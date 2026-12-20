import {
  ArmVibrationResult,
  DroneProject,
  VibrationStatus,
  VibrationSummary,
} from './types';

export interface ArmVibrationInput {
  armId: string;
  name: string;
  motorId?: string;
  lengthMm: number;
  unsupportedLengthMm: number;
  areaMomentOfInertiaMm4: number;
  youngsModulusGpa: number | null;
  massG: number;
}

export interface CantileverFreqParams {
  effectiveLengthMm: number;
  areaMomentOfInertiaMm4: number;
  youngsModulusGpa: number | null;
  motorTipMassG: number;
  armEffectiveMassG: number;
}

export function computeCantileverNaturalFreqHz(
  params: CantileverFreqParams
): number | null {
  const {
    effectiveLengthMm,
    areaMomentOfInertiaMm4,
    youngsModulusGpa,
    motorTipMassG,
    armEffectiveMassG,
  } = params;

  if (
    youngsModulusGpa === null ||
    !Number.isFinite(youngsModulusGpa) ||
    youngsModulusGpa <= 0
  ) {
    return null;
  }

  if (
    !Number.isFinite(effectiveLengthMm) ||
    effectiveLengthMm <= 0 ||
    !Number.isFinite(areaMomentOfInertiaMm4) ||
    areaMomentOfInertiaMm4 <= 0
  ) {
    return null;
  }

  const lEffM = effectiveLengthMm / 1000;
  // E in Pa = GPa * 1e9; I in m^4 = mm^4 * 1e-12 => E * I = GPa * mm^4 * 1e-3
  const eiNm2 = youngsModulusGpa * areaMomentOfInertiaMm4 * 1e-3;
  const mEffKg = (Math.max(0, motorTipMassG) + 0.24 * Math.max(0, armEffectiveMassG)) / 1000;

  if (mEffKg <= 0 || !Number.isFinite(eiNm2) || eiNm2 <= 0) {
    return null;
  }

  const freq =
    (1 / (2 * Math.PI)) *
    Math.sqrt((3 * eiNm2) / (mEffKg * Math.pow(lEffM, 3)));

  return Number.isFinite(freq) ? freq : null;
}

export interface MotorExcitationParams {
  batteryCellsS: number;
  voltageSagPct: number;
  kv: number;
  propBlades: 2 | 3;
  hoverThrottleFrac: number;
  hoverRpmOverride?: number | null;
}

export interface MotorExcitationResult {
  vLoaded: number;
  maxRpm: number;
  hoverRpm: number;
  onePHoverHz: number;
  onePMaxHz: number;
  bpfHoverHz: number;
  bpfMaxHz: number;
}

export function computeMotorExcitation(
  params: MotorExcitationParams
): MotorExcitationResult {
  const cellsS = Math.max(1, params.batteryCellsS);
  const sagPct = Math.max(0, Math.min(90, params.voltageSagPct));
  const kv = Math.max(50, params.kv);
  const blades = params.propBlades === 3 ? 3 : 2;
  const clampedThrottle = Math.max(
    0.05,
    Math.min(1.0, Number.isFinite(params.hoverThrottleFrac) ? params.hoverThrottleFrac : 0.5)
  );

  const vLoaded = cellsS * 3.7 * (1 - sagPct / 100);
  const maxRpm = 0.8 * kv * vLoaded;
  const hoverRpm =
    params.hoverRpmOverride !== undefined &&
    params.hoverRpmOverride !== null &&
    Number.isFinite(params.hoverRpmOverride) &&
    params.hoverRpmOverride > 0
      ? params.hoverRpmOverride
      : maxRpm * Math.sqrt(clampedThrottle);

  const onePHoverHz = hoverRpm / 60;
  const onePMaxHz = maxRpm / 60;
  const bpfHoverHz = onePHoverHz * blades;
  const bpfMaxHz = onePMaxHz * blades;

  return {
    vLoaded,
    maxRpm,
    hoverRpm,
    onePHoverHz,
    onePMaxHz,
    bpfHoverHz,
    bpfMaxHz,
  };
}

export function classifyVibrationStatus(params: {
  naturalFreqHz: number | null;
  onePHoverHz: number;
  onePMaxHz: number;
  bpfHoverHz: number;
  bpfMaxHz: number;
}): { minHoverSepPct: number | null; status: VibrationStatus } {
  const { naturalFreqHz, onePHoverHz, onePMaxHz, bpfHoverHz, bpfMaxHz } = params;

  if (naturalFreqHz === null || !Number.isFinite(naturalFreqHz)) {
    return { minHoverSepPct: null, status: 'UNSPECIFIED' };
  }

  const sep1PPct =
    onePHoverHz > 0
      ? (Math.abs(naturalFreqHz - onePHoverHz) / onePHoverHz) * 100
      : 100;
  const sepBpfPct =
    bpfHoverHz > 0
      ? (Math.abs(naturalFreqHz - bpfHoverHz) / bpfHoverHz) * 100
      : 100;
  const minHoverSepPct = Math.min(sep1PPct, sepBpfPct);

  if (minHoverSepPct <= 15) {
    return { minHoverSepPct, status: 'RESONANCE' };
  }

  const in1PSweep =
    naturalFreqHz >= Math.min(onePHoverHz, onePMaxHz) &&
    naturalFreqHz <= Math.max(onePHoverHz, onePMaxHz);
  const inBpfSweep =
    naturalFreqHz >= Math.min(bpfHoverHz, bpfMaxHz) &&
    naturalFreqHz <= Math.max(bpfHoverHz, bpfMaxHz);

  if (minHoverSepPct <= 25 || in1PSweep || inBpfSweep) {
    return { minHoverSepPct, status: 'CAUTION' };
  }

  return { minHoverSepPct, status: 'CLEAR' };
}

const STATUS_SEVERITY: Record<VibrationStatus, number> = {
  RESONANCE: 3,
  CAUTION: 2,
  UNSPECIFIED: 1,
  CLEAR: 0,
};

export function analyzeProjectVibration(params: {
  project: DroneProject;
  armInputs: ArmVibrationInput[];
  hoverThrottlePct: number;
  unstableHover: boolean;
}): VibrationSummary {
  const { project, armInputs, hoverThrottlePct, unstableHover } = params;
  const cellsS = project.environment.batteryCellsS ?? 3;
  const sagPct = project.environment.voltageSagPct ?? 0;
  const hoverThrottleFrac =
    !unstableHover && Number.isFinite(hoverThrottlePct)
      ? Math.max(0.05, Math.min(1.0, hoverThrottlePct / 100))
      : 0.5;

  const servos = project.components.filter((c) => c.category === 'servo');
  const results: ArmVibrationResult[] = [];

  for (const arm of armInputs) {
    const motor = arm.motorId
      ? project.components.find(
          (c) => c.id === arm.motorId && c.category === 'motor'
        ) ?? null
      : null;

    if (!motor) continue;

    // Include tilt-yaw servo mass if mounted within 45 mm of this arm's motor shaft
    let tipServoMassG = 0;
    for (const srv of servos) {
      const distMm = Math.hypot(srv.x - motor.x, srv.y - motor.y);
      if (distMm <= 45) {
        tipServoMassG += srv.massG;
      }
    }

    const motorTipMassG = motor.massG + tipServoMassG;
    const armEffectiveMassG =
      arm.lengthMm > 0
        ? arm.massG * (arm.unsupportedLengthMm / arm.lengthMm)
        : arm.massG;

    const naturalFreqHz = computeCantileverNaturalFreqHz({
      effectiveLengthMm: arm.unsupportedLengthMm,
      areaMomentOfInertiaMm4: arm.areaMomentOfInertiaMm4,
      youngsModulusGpa: arm.youngsModulusGpa,
      motorTipMassG,
      armEffectiveMassG,
    });

    const excitation = computeMotorExcitation({
      batteryCellsS: cellsS,
      voltageSagPct: sagPct,
      kv: motor.kv ?? 1000,
      propBlades: motor.propBlades === 3 ? 3 : 2,
      hoverThrottleFrac,
      hoverRpmOverride: motor.hoverRpmOverride,
    });

    const { minHoverSepPct, status } = classifyVibrationStatus({
      naturalFreqHz,
      onePHoverHz: excitation.onePHoverHz,
      onePMaxHz: excitation.onePMaxHz,
      bpfHoverHz: excitation.bpfHoverHz,
      bpfMaxHz: excitation.bpfMaxHz,
    });

    results.push({
      armId: arm.armId,
      name: arm.name,
      motorId: motor.id,
      motorName: motor.name,
      effectiveLengthMm: arm.unsupportedLengthMm,
      areaMomentOfInertiaMm4: arm.areaMomentOfInertiaMm4,
      youngsModulusGpa: arm.youngsModulusGpa,
      effectiveTipMassG: motorTipMassG,
      naturalFreqHz,
      onePHoverHz: excitation.onePHoverHz,
      onePMaxHz: excitation.onePMaxHz,
      bpfHoverHz: excitation.bpfHoverHz,
      bpfMaxHz: excitation.bpfMaxHz,
      minHoverSepPct,
      status,
    });
  }

  let worstStatus: VibrationStatus = 'CLEAR';
  let lowestNaturalFreqHz: number | null = null;
  let onePSum = 0;
  let onePCount = 0;

  for (const r of results) {
    if (STATUS_SEVERITY[r.status] > STATUS_SEVERITY[worstStatus]) {
      worstStatus = r.status;
    }
    if (r.naturalFreqHz !== null) {
      lowestNaturalFreqHz =
        lowestNaturalFreqHz === null
          ? r.naturalFreqHz
          : Math.min(lowestNaturalFreqHz, r.naturalFreqHz);
    }
    if (r.onePHoverHz !== null && Number.isFinite(r.onePHoverHz)) {
      onePSum += r.onePHoverHz;
      onePCount += 1;
    }
  }

  const recommendedNotchHz =
    onePCount > 0 ? Math.round(onePSum / onePCount) : null;

  return {
    arms: results,
    worstStatus,
    lowestNaturalFreqHz,
    recommendedNotchHz,
  };
}
