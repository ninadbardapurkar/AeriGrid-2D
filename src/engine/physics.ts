import {
  computeChassisMassAndCentroid,
  detectComponentOverhangs,
  intersectRayWithPolygon,
} from './chassis';
import {
  ARM_MATERIALS,
  PROPELLER_MATERIALS,
  resolveMaterialsMap,
} from './presets';
import { analyzeProjectVibration, ArmVibrationInput } from './vibration';
import {
  AnalysisSnapshot,
  ArmAnalysis,
  ArmCrossSection,
  ChassisAnalysis,
  DroneProject,
  ElectronicsAnalysis,
  MaterialSpec,
  MotorHoverState,
  PropClip,
} from './types';

const G_ACCEL = 9.80665;

/**
 * Maps local stress utilization u = sigma / sigma_yield (clamped to [0, 1])
 * to an 8-bit monochrome greyscale channel [0..255]:
 * - u = 0.00 -> 240 (#F0F0F0)
 * - u = 0.25 -> 190 (#BEBEBE)
 * - u = 0.50 ->  89 (#595959)
 * - u >= 0.85 ->  0 (#000000)
 */
export function stressUtilizationToGrayChannel(u: number): number {
  if (!Number.isFinite(u) || u <= 0) return 240;
  if (u >= 0.85) return 0;
  if (u <= 0.25) {
    const t = u / 0.25;
    return Math.round(240 + (190 - 240) * t);
  }
  if (u <= 0.5) {
    const t = (u - 0.25) / 0.25;
    return Math.round(190 + (89 - 190) * t);
  }
  const t = (u - 0.5) / 0.35;
  return Math.round(89 + (0 - 89) * t);
}

export function stressUtilizationToHex(u: number): string {
  const ch = Math.max(0, Math.min(255, stressUtilizationToGrayChannel(u)));
  const hex = ch.toString(16).padStart(2, '0').toUpperCase();
  return `#${hex}${hex}${hex}`;
}

export function computeCrossSectionProps(cs: ArmCrossSection): {
  areaMm2: number;
  momentOfInertiaMm4: number;
  cMm: number;
} {
  if (cs.kind === 'RECT') {
    const b = Math.max(1, cs.widthMm);
    const h = Math.max(1, cs.heightMm);
    return {
      areaMm2: b * h,
      momentOfInertiaMm4: (b * Math.pow(h, 3)) / 12,
      cMm: h / 2,
    };
  }
  const od = Math.max(2, cs.odMm);
  const id = Math.max(0, Math.min(od - 0.5, cs.idMm));
  const areaMm2 = (Math.PI / 4) * (od * od - id * id);
  const momentOfInertiaMm4 = (Math.PI / 64) * (Math.pow(od, 4) - Math.pow(id, 4));
  return {
    areaMm2,
    momentOfInertiaMm4,
    cMm: od / 2,
  };
}

/**
 * Computes air density ratio relative to sea level ISA (1.225 kg/m^3, 15°C)
 * using the standard tropospheric barometric pressure formula and ideal gas
 * temperature correction when ambientTempC is provided.
 */
export function computeAirDensityRatio(altitudeAslM: number, ambientTempC?: number): number {
  const h = Math.max(0, Math.min(11000, altitudeAslM));
  const tempRatioIsa = 1 - 2.25577e-5 * h;
  if (ambientTempC === undefined) {
    return Math.pow(tempRatioIsa, 4.25588);
  }
  const pressureRatio = Math.pow(tempRatioIsa, 5.25588);
  const t0K = 288.15;
  const tK = Math.max(180, ambientTempC + 273.15);
  return pressureRatio * (t0K / tK);
}

/**
 * Solves static hover thrust allocation for N motors to balance:
 * sum(T_i) = AUW, sum(T_i * (x_i - comX)) = 0, sum(T_i * (y_i - comY)) = 0
 * using minimum-norm / regularized pseudo-inverse around equal-share baseline.
 */
function solveHoverAllocation(
  motors: Array<{ id: string; name: string; x: number; y: number; maxEffG: number }>,
  auwG: number,
  comX: number,
  comY: number
): { states: MotorHoverState[]; hoverThrottlePct: number; unstable: boolean } {
  const n = motors.length;
  if (n === 0 || auwG <= 0) {
    return { states: [], hoverThrottlePct: 0, unstable: true };
  }

  // Baseline equal thrust per motor
  const baseT = auwG / n;

  // Solve 3x3 normal equations A * (A^T A)^-1 or dampened (A A^T + lambda I) for moment residual
  // Residual moments if every motor outputs baseT:
  let resMx = 0;
  let resMy = 0;
  for (const m of motors) {
    resMx += baseT * (m.x - comX);
    resMy += baseT * (m.y - comY);
  }

  // Rows of A (3 x n): [1, dx_i, dy_i]
  // Since sum(1 * dT_i) = 0, sum(dx_i * dT_i) = -resMx, sum(dy_i * dT_i) = -resMy
  // Form 3x3 G = A * A^T
  const G = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const m of motors) {
    const dx = m.x - comX;
    const dy = m.y - comY;
    const row = [1, dx, dy];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        G[r][c] += row[r] * row[c];
      }
    }
  }
  // Small Tikhonov regularization for degenerate geometries
  G[0][0] += 1e-6;
  G[1][1] += 1e-3;
  G[2][2] += 1e-3;

  const rhs = [0, -resMx, -resMy];
  const lambda = solve3x3(G, rhs);

  let unstable = false;
  let totalAllocated = 0;
  let sumMax = 0;

  const states: MotorHoverState[] = motors.map((m) => {
    const dx = m.x - comX;
    const dy = m.y - comY;
    const dT = lambda[0] + lambda[1] * dx + lambda[2] * dy;
    const hoverThrustG = Math.max(0, baseT + dT);
    const dutyPct = m.maxEffG > 0 ? (hoverThrustG / m.maxEffG) * 100 : 999;
    if (baseT + dT < 0 || dutyPct > 100 || m.maxEffG <= 0) {
      unstable = true;
    }
    totalAllocated += hoverThrustG;
    sumMax += m.maxEffG;
    return {
      motorId: m.id,
      name: m.name,
      hoverThrustG,
      maxEffectiveThrustG: m.maxEffG,
      dutyPct,
    };
  });

  if (Math.abs(totalAllocated - auwG) > Math.max(5, auwG * 0.05)) {
    unstable = true;
  }

  const hoverThrottlePct = sumMax > 0 ? (auwG / sumMax) * 100 : 100;
  if (hoverThrottlePct > 95) {
    unstable = true;
  }

  return { states, hoverThrottlePct, unstable };
}

function solve3x3(m: number[][], b: number[]): number[] {
  const a = m.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) {
        pivot = r;
      }
    }
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const diag = a[col][col];
    if (Math.abs(diag) < 1e-12) continue;
    for (let c = col; c < 4; c++) a[col][c] /= diag;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const factor = a[r][col];
      for (let c = col; c < 4; c++) {
        a[r][c] -= factor * a[col][c];
      }
    }
  }
  return [a[0][3], a[1][3], a[2][3]];
}

export function analyzeProject(project: DroneProject): AnalysisSnapshot {
  const airDensityRatio = computeAirDensityRatio(
    project.environment.altitudeAslM,
    project.environment.ambientTempC
  );
  const sagFactor = Math.max(0.1, 1 - project.environment.voltageSagPct / 100);
  const blockFactor = Math.max(0.1, 1 - project.environment.blockageDeratePct / 100);
  const effectiveDerateFactor = airDensityRatio * sagFactor * blockFactor;

  const materials = resolveMaterialsMap(project.customMaterial);

  // Compute frame arm masses and moment contributions
  let frameMassG = 0;
  let momentX = 0;
  let momentY = 0;
  let momentZ = 0;

  const armMassMap = new Map<string, { lengthMm: number; massG: number }>();

  const chassisVertices = project.chassis?.vertices ?? [];
  const chassisProps = project.chassis
    ? computeChassisMassAndCentroid(project.chassis, materials)
    : {
        areaMm2: 0,
        perimeterMm: 0,
        plateMassG: 0,
        totalHubMassG: 0,
        centroid: { x: 0, y: 0, z: 0 },
        isSelfIntersecting: false,
      };
  const overhangIds = project.chassis
    ? detectComponentOverhangs(project.components, chassisVertices)
    : [];

  const chassisAnalysis: ChassisAnalysis = {
    ...chassisProps,
    overhangIds,
  };

  const armMatOverride = project.armMaterial
    ? ARM_MATERIALS[project.armMaterial]
    : undefined;
  const resolveArmMaterial = (armMatId: keyof typeof materials): MaterialSpec => {
    if (armMatOverride) {
      return {
        id: armMatOverride.legacyMaterialId,
        label: armMatOverride.label,
        densityGPerCm3: armMatOverride.densityGPerCm3,
        yieldStrengthMPa: armMatOverride.yieldStrengthMPa,
        youngsModulusGPa: armMatOverride.youngsModulusGPa,
      };
    }
    return materials[armMatId] ?? materials.CF_TUBE;
  };

  for (const arm of project.arms) {
    const lengthMm = Math.hypot(arm.endX - arm.startX, arm.endY - arm.startY);
    const mat = resolveArmMaterial(arm.material);
    const cs = computeCrossSectionProps(arm.crossSection);
    const armInfill =
      arm.infillFactor !== undefined
        ? Math.max(0.1, Math.min(1.0, arm.infillFactor))
        : 1.0;
    // volume in cm^3 = areaMm2 * lengthMm * infill / 1000
    const massG = (cs.areaMm2 * lengthMm * armInfill * mat.densityGPerCm3) / 1000;
    armMassMap.set(arm.id, { lengthMm, massG });
  }

  // Apply manual frame weight override if active (zero double-counting)
  const weightMode = project.frameWeightMode ?? 'calculated';
  const manualTotal = project.manualFrameMassG;
  if (
    weightMode === 'manual' &&
    manualTotal !== null &&
    manualTotal !== undefined &&
    Number.isFinite(manualTotal) &&
    manualTotal >= 0
  ) {
    const calcHubMass = chassisAnalysis.totalHubMassG;
    let calcArmsMass = 0;
    for (const info of armMassMap.values()) {
      calcArmsMass += info.massG;
    }
    const calcTotal = calcHubMass + calcArmsMass;
    if (calcTotal > 1e-6) {
      const scale = manualTotal / calcTotal;
      chassisAnalysis.totalHubMassG = calcHubMass * scale;
      chassisAnalysis.plateMassG = chassisAnalysis.plateMassG * scale;
      for (const info of armMassMap.values()) {
        info.massG *= scale;
      }
    } else if (project.chassis) {
      chassisAnalysis.totalHubMassG = manualTotal;
      chassisAnalysis.plateMassG = manualTotal;
    } else if (project.arms.length > 0) {
      const each = manualTotal / project.arms.length;
      for (const info of armMassMap.values()) {
        info.massG = each;
      }
    }
  }

  if (chassisAnalysis.totalHubMassG > 0) {
    frameMassG += chassisAnalysis.totalHubMassG;
    momentX += chassisAnalysis.totalHubMassG * chassisAnalysis.centroid.x;
    momentY += chassisAnalysis.totalHubMassG * chassisAnalysis.centroid.y;
    momentZ += chassisAnalysis.totalHubMassG * chassisAnalysis.centroid.z;
  }

  for (const arm of project.arms) {
    const info = armMassMap.get(arm.id);
    if (!info) continue;
    frameMassG += info.massG;
    const midX = (arm.startX + arm.endX) / 2;
    const midY = (arm.startY + arm.endY) / 2;
    momentX += info.massG * midX;
    momentY += info.massG * midY;
    momentZ += info.massG * arm.z;
  }

  let componentMassG = 0;
  for (const c of project.components) {
    const m = Math.max(0, c.massG);
    componentMassG += m;
    momentX += m * c.x;
    momentY += m * c.y;
    momentZ += m * c.z;
  }

  const auwG = frameMassG + componentMassG;
  const com =
    auwG > 0
      ? { x: momentX / auwG, y: momentY / auwG, z: momentZ / auwG }
      : { x: 0, y: 0, z: 0 };

  const propMatSpec =
    PROPELLER_MATERIALS[project.propellerMaterial ?? 'glass_filled_nylon'] ??
    PROPELLER_MATERIALS.glass_filled_nylon;
  const motors = project.components.filter((c) => c.category === 'motor');
  const detachedPropMotorIds: string[] = [];
  let totalEffectiveThrustG = 0;
  let thrustMomentX = 0;
  let thrustMomentY = 0;

  const motorInputs = motors.map((m) => {
    const attached = m.propellerAttached !== false;
    if (!attached) {
      detachedPropMotorIds.push(m.id);
    }
    const peakG = attached ? Math.max(0, m.peakThrustG ?? 0) : 0;
    const maxEffG =
      peakG * effectiveDerateFactor * propMatSpec.thrustEfficiencyFactor;
    totalEffectiveThrustG += maxEffG;
    thrustMomentX += maxEffG * m.x;
    thrustMomentY += maxEffG * m.y;
    return {
      id: m.id,
      name: m.name,
      x: m.x,
      y: m.y,
      maxEffG,
      propDiameterMm: attached ? Math.max(0, m.propDiameterMm ?? 0) : 0,
    };
  });

  const cot =
    totalEffectiveThrustG > 0
      ? {
          x: thrustMomentX / totalEffectiveThrustG,
          y: thrustMomentY / totalEffectiveThrustG,
        }
      : { x: 0, y: 0 };

  const comCotOffsetMm = Math.hypot(com.x - cot.x, com.y - cot.y);
  const twRatio = auwG > 0 ? totalEffectiveThrustG / auwG : 0;

  const { states: motorHoverStates, hoverThrottlePct, unstable: unstableHover } =
    solveHoverAllocation(motorInputs, auwG, com.x, com.y);

  // Prop clipping detection
  const propClips: PropClip[] = [];
  for (let i = 0; i < motorInputs.length; i++) {
    for (let j = i + 1; j < motorInputs.length; j++) {
      const a = motorInputs[i];
      const b = motorInputs[j];
      const rA = a.propDiameterMm / 2;
      const rB = b.propDiameterMm / 2;
      if (rA <= 0 || rB <= 0) continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const overlapMm = rA + rB - dist;
      if (overlapMm > 0.05) {
        propClips.push({
          motorAId: a.id,
          motorBId: b.id,
          motorAName: a.name,
          motorBName: b.name,
          overlapMm,
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
          radiusA: rA,
          radiusB: rB,
          ax: a.x,
          ay: a.y,
          bx: b.x,
          by: b.y,
        });
      }
    }
  }

  // Cantilever bending stress using real unsupported arm length L_eff from hub exit point
  let minSafetyFactor: number | null = project.arms.length === 0 ? Infinity : null;
  const vibrationArmInputs: ArmVibrationInput[] = [];
  const armAnalyses: ArmAnalysis[] = project.arms.map((arm) => {
    const info = armMassMap.get(arm.id) ?? { lengthMm: 0, massG: 0 };
    const mat = resolveArmMaterial(arm.material);
    const cs = computeCrossSectionProps(arm.crossSection);
    const linkedMotor = motorInputs.find((m) => m.id === arm.motorId);
    const tipForceG = linkedMotor ? linkedMotor.maxEffG : auwG / Math.max(1, project.arms.length);
    const tipForceN = (tipForceG / 1000) * G_ACCEL;

    const exit = intersectRayWithPolygon(
      { x: arm.startX, y: arm.startY },
      { x: arm.endX, y: arm.endY },
      chassisVertices
    );
    vibrationArmInputs.push({
      armId: arm.id,
      name: arm.name,
      motorId: arm.motorId,
      lengthMm: info.lengthMm,
      unsupportedLengthMm: exit.unsupportedLengthMm,
      areaMomentOfInertiaMm4: cs.momentOfInertiaMm4,
      youngsModulusGpa: mat.youngsModulusGPa,
      massG: info.massG,
    });
    const L = Math.max(1, exit.unsupportedLengthMm);
    const bendingMomentNmm = tipForceN * L;
    // sigma = M * c / I (N*mm * mm / mm^4 = N/mm^2 = MPa)
    const bendingStressMPa =
      cs.momentOfInertiaMm4 > 0 ? (bendingMomentNmm * cs.cMm) / cs.momentOfInertiaMm4 : 0;
    // delta = F * L^3 / (3 * E * I), E in MPa = youngsModulusGPa * 1000
    const eMPa =
      mat.youngsModulusGPa !== null && mat.youngsModulusGPa > 0
        ? mat.youngsModulusGPa * 1000
        : null;
    const tipDeflectionMm =
      eMPa !== null && cs.momentOfInertiaMm4 > 0
        ? (tipForceN * Math.pow(L, 3)) / (3 * eMPa * cs.momentOfInertiaMm4)
        : null;
    const safetyFactor: number | null =
      mat.yieldStrengthMPa !== null && mat.yieldStrengthMPa > 0
        ? bendingStressMPa > 1e-6
          ? mat.yieldStrengthMPa / bendingStressMPa
          : 99.9
        : null;
    if (safetyFactor !== null) {
      minSafetyFactor =
        minSafetyFactor === null ? safetyFactor : Math.min(minSafetyFactor, safetyFactor);
    }
    return {
      armId: arm.id,
      name: arm.name,
      lengthMm: info.lengthMm,
      unsupportedLengthMm: exit.unsupportedLengthMm,
      hubExitPoint: exit.hubExitPoint,
      massG: info.massG,
      bendingMomentNmm,
      bendingStressMPa,
      tipDeflectionMm,
      safetyFactor,
      material: arm.material,
    };
  });

  if (minSafetyFactor !== null && !Number.isFinite(minSafetyFactor)) {
    minSafetyFactor = 99.9;
  }

  const vibration = analyzeProjectVibration({
    project,
    armInputs: vibrationArmInputs,
    hoverThrottlePct,
    unstableHover,
  });

  const batteryCapacityMah = Math.max(
    100,
    Number.isFinite(project.environment.batteryCapacityMah)
      ? project.environment.batteryCapacityMah!
      : 2200
  );
  const batteryCellCount = Math.max(
    1,
    Math.round(
      Number.isFinite(project.environment.batteryCellCount)
        ? project.environment.batteryCellCount!
        : Number.isFinite(project.environment.batteryCellsS)
          ? project.environment.batteryCellsS!
          : 3
    )
  );
  const nominalVoltageV = batteryCellCount * 3.7;
  const sagPct = Math.max(0, Math.min(60, project.environment.voltageSagPct || 0));
  const saggedVoltageV = nominalVoltageV * (1 - sagPct / 100);
  const kvValues = motors
    .map((m) => m.kv)
    .filter((kv): kv is number => typeof kv === 'number' && Number.isFinite(kv) && kv > 0);
  const avgMotorKv =
    kvValues.length > 0
      ? kvValues.reduce((sum, v) => sum + v, 0) / kvValues.length
      : 1000;
  const noLoadRpm = avgMotorKv * saggedVoltageV;
  const attachedMotorCount = motors.length - detachedPropMotorIds.length;
  const loadedRpm =
    attachedMotorCount > 0 && totalEffectiveThrustG > 0
      ? noLoadRpm * (0.72 + 0.16 * Math.min(1, Math.max(0, hoverThrottlePct / 100)))
      : 0;
  const totalPowerWatts =
    attachedMotorCount > 0 && totalEffectiveThrustG > 0 && auwG > 0
      ? ((auwG / 1000) * 145) / propMatSpec.thrustEfficiencyFactor
      : 0;
  const perMotorPowerWatts =
    attachedMotorCount > 0 ? totalPowerWatts / attachedMotorCount : 0;
  const totalCurrentAmps = saggedVoltageV > 0 ? totalPowerWatts / saggedVoltageV : 0;
  const perMotorAmps =
    attachedMotorCount > 0 ? totalCurrentAmps / attachedMotorCount : 0;
  const escRatingAmps = 30;
  const escHeadroomPct =
    attachedMotorCount > 0
      ? Math.max(0, ((escRatingAmps - perMotorAmps) / escRatingAmps) * 100)
      : null;
  const estimatedFlightTimeMin =
    totalCurrentAmps > 0
      ? ((batteryCapacityMah / 1000) * 0.8 / totalCurrentAmps) * 60
      : 0;

  const electronics: ElectronicsAnalysis = {
    batteryCapacityMah,
    batteryCellCount,
    nominalVoltageV,
    saggedVoltageV,
    avgMotorKv,
    noLoadRpm,
    loadedRpm,
    perMotorPowerWatts,
    totalPowerWatts,
    totalCurrentAmps,
    escHeadroomPct,
    estimatedFlightTimeMin,
  };

  return {
    auwG,
    frameMassG,
    chassis: chassisAnalysis,
    com,
    cot,
    comCotOffsetMm,
    airDensityRatio,
    effectiveDerateFactor,
    totalEffectiveThrustG,
    twRatio,
    hoverThrottlePct,
    unstableHover,
    motorHoverStates,
    propClips,
    armAnalyses,
    minSafetyFactor,
    vibration,
    detachedPropMotorIds,
    electronics,
  };
}
