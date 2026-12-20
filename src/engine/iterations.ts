import {
  AnalysisSnapshot,
  DesignIteration,
  IterationMetrics,
  ProjectState,
} from './types';

export type MetricTrend = 'improved' | 'regressed' | 'neutral';

export interface IterationDiffTarget {
  versionTag: string;
  snapshot: ProjectState;
  metrics: IterationMetrics;
}

export interface IterationDiffResult {
  baseTag: string;
  targetTag: string;
  deltaAuwG: number;
  deltaFrameMassG: number;
  deltaComCotMm: number;
  deltaTwRatio: number;
  deltaMinSf: number | null;
  deltaCutouts: number;
  auwTrend: MetricTrend;
  frameMassTrend: MetricTrend;
  comCotTrend: MetricTrend;
  twRatioTrend: MetricTrend;
  minSfTrend: MetricTrend;
  structuralChanges: string[];
}

const EPSILON = 1e-6;

export function cloneProjectState<T>(value: T): T {
  if (typeof globalThis.structuredClone === 'function') {
    try {
      return globalThis.structuredClone(value);
    } catch {
      // Fall back to JSON cloning if structuredClone fails
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function extractIterationMetrics(
  project: ProjectState,
  analysis: AnalysisSnapshot
): IterationMetrics {
  return {
    auwG: analysis.auwG,
    frameMassG: analysis.frameMassG,
    comCotMm: analysis.comCotOffsetMm,
    twRatio: analysis.twRatio,
    minSf: analysis.minSafetyFactor,
    propClipCount: analysis.propClips.length,
    overhangCount: analysis.chassis.overhangIds.length,
    componentCount: project.components.length,
    chassisVertexCount: project.chassis?.vertices.length ?? 0,
    chassisCutoutCount: project.chassis?.holes.length ?? 0,
  };
}

function parseVersionTag(tag: string): { major: number; minor: number } | null {
  const match = /^v?(\d+)\.(\d+)$/i.exec(tag.trim());
  if (!match) return null;
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
  };
}

export function suggestNextVersionTag(
  iterations: DesignIteration[],
  bump: 'minor' | 'major' = 'minor'
): string {
  if (iterations.length === 0) {
    return 'v1.0';
  }

  let bestMajor = 1;
  let bestMinor = 0;
  let foundValid = false;

  for (const iter of iterations) {
    const parsed = parseVersionTag(iter.versionTag);
    if (!parsed) continue;
    if (
      !foundValid ||
      parsed.major > bestMajor ||
      (parsed.major === bestMajor && parsed.minor > bestMinor)
    ) {
      bestMajor = parsed.major;
      bestMinor = parsed.minor;
      foundValid = true;
    }
  }

  if (!foundValid) {
    return 'v1.0';
  }

  if (bump === 'major') {
    return `v${bestMajor + 1}.0`;
  }
  return `v${bestMajor}.${bestMinor + 1}`;
}

function classifyDelta(delta: number, lowerIsBetter: boolean): MetricTrend {
  if (Math.abs(delta) <= EPSILON) return 'neutral';
  if (lowerIsBetter) {
    return delta < 0 ? 'improved' : 'regressed';
  }
  return delta > 0 ? 'improved' : 'regressed';
}

function formatInches(mm: number): string {
  return `${(mm / 25.4).toFixed(1)}"`;
}

function formatMaterialLabel(project: ProjectState): string {
  const matId = project.chassis?.materialId ?? project.arms[0]?.material ?? 'CF_TUBE';
  if (matId === 'CUSTOM' && project.customMaterial?.name) {
    return `${matId} (${project.customMaterial.name})`;
  }
  return matId;
}

export function computeIterationDiff(
  base: IterationDiffTarget,
  target: IterationDiffTarget
): IterationDiffResult {
  const deltaAuwG = target.metrics.auwG - base.metrics.auwG;
  const deltaFrameMassG = target.metrics.frameMassG - base.metrics.frameMassG;
  const deltaComCotMm = target.metrics.comCotMm - base.metrics.comCotMm;
  const deltaTwRatio = target.metrics.twRatio - base.metrics.twRatio;
  const deltaMinSf =
    target.metrics.minSf !== null && base.metrics.minSf !== null
      ? target.metrics.minSf - base.metrics.minSf
      : null;
  const deltaCutouts =
    target.metrics.chassisCutoutCount - base.metrics.chassisCutoutCount;

  const structuralChanges: string[] = [];

  // Component additions / removals
  const baseIds = new Map(base.snapshot.components.map((c) => [c.id, c]));
  const targetIds = new Map(target.snapshot.components.map((c) => [c.id, c]));

  for (const comp of target.snapshot.components) {
    if (!baseIds.has(comp.id)) {
      structuralChanges.push(`+ Added ${comp.name}`);
    }
  }
  for (const comp of base.snapshot.components) {
    if (!targetIds.has(comp.id)) {
      structuralChanges.push(`- Removed ${comp.name}`);
    }
  }

  // Baseplate cutout count change
  if (deltaCutouts !== 0) {
    structuralChanges.push(
      `Cutouts: ${base.metrics.chassisCutoutCount} -> ${target.metrics.chassisCutoutCount}`
    );
  }

  // Material change
  const baseMat = formatMaterialLabel(base.snapshot);
  const targetMat = formatMaterialLabel(target.snapshot);
  if (baseMat !== targetMat) {
    structuralChanges.push(`Material: ${baseMat} -> ${targetMat}`);
  } else {
    const baseArmMats = new Set(base.snapshot.arms.map((a) => a.material));
    const targetArmMats = new Set(target.snapshot.arms.map((a) => a.material));
    const armChanged =
      baseArmMats.size !== targetArmMats.size ||
      [...baseArmMats].some((m) => !targetArmMats.has(m));
    if (armChanged) {
      structuralChanges.push(
        `Arm Material: ${[...baseArmMats].join('/')} -> ${[...targetArmMats].join('/')}`
      );
    }
  }

  // Propeller diameter changes
  const baseMotors = base.snapshot.components.filter(
    (c) => c.category === 'motor' && typeof c.propDiameterMm === 'number'
  );
  const targetMotors = target.snapshot.components.filter(
    (c) => c.category === 'motor' && typeof c.propDiameterMm === 'number'
  );

  const basePropSet = [...new Set(baseMotors.map((m) => m.propDiameterMm as number))];
  const targetPropSet = [...new Set(targetMotors.map((m) => m.propDiameterMm as number))];

  if (basePropSet.length === 1 && targetPropSet.length === 1) {
    if (Math.abs(basePropSet[0] - targetPropSet[0]) > 0.05) {
      structuralChanges.push(
        `Prop Ø: ${formatInches(basePropSet[0])} -> ${formatInches(targetPropSet[0])}`
      );
    }
  } else {
    for (const tMotor of targetMotors) {
      const bMotor = baseIds.get(tMotor.id);
      if (
        bMotor &&
        typeof bMotor.propDiameterMm === 'number' &&
        typeof tMotor.propDiameterMm === 'number' &&
        Math.abs(bMotor.propDiameterMm - tMotor.propDiameterMm) > 0.05
      ) {
        structuralChanges.push(
          `${tMotor.name} Prop Ø: ${formatInches(bMotor.propDiameterMm)} -> ${formatInches(tMotor.propDiameterMm)}`
        );
      }
    }
  }

  return {
    baseTag: base.versionTag,
    targetTag: target.versionTag,
    deltaAuwG,
    deltaFrameMassG,
    deltaComCotMm,
    deltaTwRatio,
    deltaMinSf,
    deltaCutouts,
    auwTrend: classifyDelta(deltaAuwG, true),
    frameMassTrend: classifyDelta(deltaFrameMassG, true),
    comCotTrend: classifyDelta(deltaComCotMm, true),
    twRatioTrend: classifyDelta(deltaTwRatio, false),
    minSfTrend:
      deltaMinSf === null ? 'neutral' : classifyDelta(deltaMinSf, false),
    structuralChanges,
  };
}

export function generateIterationId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `iter-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDesignIteration(params: {
  snapshot: ProjectState;
  analysis: AnalysisSnapshot;
  versionTag: string;
  title: string;
  notes?: string;
  parentIterationId?: string | null;
}): DesignIteration {
  const clonedSnapshot = cloneProjectState(params.snapshot);
  return {
    id: generateIterationId(),
    projectId: clonedSnapshot.id,
    versionTag: params.versionTag.trim(),
    title: params.title.trim() || params.versionTag.trim(),
    notes: (params.notes ?? '').trim(),
    parentIterationId: params.parentIterationId ?? null,
    createdAt: new Date().toISOString(),
    snapshot: clonedSnapshot,
    metrics: extractIterationMetrics(clonedSnapshot, params.analysis),
  };
}

export function haveProjectStatesDiverged(
  live: ProjectState,
  saved: ProjectState
): boolean {
  try {
    return JSON.stringify(live) !== JSON.stringify(saved);
  } catch {
    return true;
  }
}
