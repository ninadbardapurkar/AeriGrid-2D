import { describe, expect, it } from 'vitest';
import {
  computeIterationDiff,
  createDesignIteration,
  extractIterationMetrics,
  suggestNextVersionTag,
} from './iterations';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';
import { DesignIteration } from './types';

function makeDummyIteration(versionTag: string): DesignIteration {
  const project = createPresetProject('edhitha-y3-120');
  const analysis = analyzeProject(project);
  return createDesignIteration({
    snapshot: project,
    analysis,
    versionTag,
    title: `Snapshot ${versionTag}`,
  });
}

describe('iterations engine', () => {
  it('Test 1 (suggestNextVersionTag): empty -> v1.0, v1.0 minor -> v1.1, v1.4 major -> v2.0', () => {
    expect(suggestNextVersionTag([])).toBe('v1.0');
    expect(suggestNextVersionTag([makeDummyIteration('v1.0')], 'minor')).toBe(
      'v1.1'
    );
    expect(
      suggestNextVersionTag(
        [makeDummyIteration('v1.0'), makeDummyIteration('v1.4')],
        'major'
      )
    ).toBe('v2.0');
  });

  it('Test 2 (Immutability): mutating live ProjectState after snapshot creation does not alter stored snapshot', () => {
    const liveProject = createPresetProject('edhitha-y3-120');
    const initialVertexX = liveProject.chassis!.vertices[0].x;
    const initialHoleCount = liveProject.chassis!.holes.length;
    const initialCompX = liveProject.components[0].x;

    const analysis = analyzeProject(liveProject);
    const saved = createDesignIteration({
      snapshot: liveProject,
      analysis,
      versionTag: 'v1.0',
      title: 'Baseline',
    });

    // Mutate liveProject in place across vertices, holes, and component coordinates
    liveProject.chassis!.vertices[0].x = 9999;
    liveProject.chassis!.holes.push([
      { x: -10, y: -10 },
      { x: 10, y: -10 },
      { x: 10, y: 10 },
      { x: -10, y: 10 },
    ]);
    liveProject.components[0].x = -777;

    expect(saved.snapshot.chassis!.vertices[0].x).toBe(initialVertexX);
    expect(saved.snapshot.chassis!.holes.length).toBe(initialHoleCount);
    expect(saved.snapshot.components[0].x).toBe(initialCompX);
  });

  it('Test 3 (computeIterationDiff): computes signed deltas including null SF and detects added/removed parts & cutout changes', () => {
    const baseProject = createPresetProject('edhitha-y3-120');
    const baseAnalysis = analyzeProject(baseProject);
    const baseIter = createDesignIteration({
      snapshot: baseProject,
      analysis: baseAnalysis,
      versionTag: 'v1.0',
      title: 'Base',
    });

    const targetProject = createPresetProject('edhitha-y3-120');
    // Remove first non-motor component if present, or last component, and add a new payload
    const removedComp = targetProject.components.find(
      (c) => c.category !== 'motor'
    )!;
    targetProject.components = targetProject.components.filter(
      (c) => c.id !== removedComp.id
    );
    targetProject.components.push({
      id: 'custom-jj-test',
      name: 'JJ',
      category: 'custom',
      x: 0,
      y: 0,
      z: 30,
      rotationDeg: 0,
      widthMm: 20,
      lengthMm: 20,
      heightMm: 10,
      massG: 25,
    });
    // Add 2 cutouts to chassis
    targetProject.chassis!.holes.push(
      [
        { x: -5, y: -5 },
        { x: 5, y: -5 },
        { x: 5, y: 5 },
        { x: -5, y: 5 },
      ],
      [
        { x: -15, y: -5 },
        { x: -8, y: -5 },
        { x: -8, y: 5 },
        { x: -15, y: 5 },
      ]
    );

    // Force null SF in target by switching arms & chassis to CUSTOM with null yieldStrengthMpa
    targetProject.customMaterial = {
      name: 'Unrated Composite',
      densityGPerCm3: 1.5,
      yieldStrengthMpa: null,
      youngsModulusGpa: null,
    };
    targetProject.chassis!.materialId = 'CUSTOM';
    targetProject.arms = targetProject.arms.map((a) => ({
      ...a,
      material: 'CUSTOM',
    }));

    const targetAnalysis = analyzeProject(targetProject);
    const targetMetrics = extractIterationMetrics(targetProject, targetAnalysis);

    const diff = computeIterationDiff(baseIter, {
      versionTag: 'LIVE',
      snapshot: targetProject,
      metrics: targetMetrics,
    });

    expect(diff.deltaAuwG).toBeCloseTo(
      targetMetrics.auwG - baseIter.metrics.auwG,
      5
    );
    expect(diff.deltaComCotMm).toBeCloseTo(
      targetMetrics.comCotMm - baseIter.metrics.comCotMm,
      5
    );
    expect(diff.deltaTwRatio).toBeCloseTo(
      targetMetrics.twRatio - baseIter.metrics.twRatio,
      5
    );
    expect(diff.deltaMinSf).toBeNull();
    expect(diff.minSfTrend).toBe('neutral');
    expect(diff.deltaCutouts).toBe(2);
    expect(diff.structuralChanges).toContain('+ Added JJ');
    expect(diff.structuralChanges).toContain(`- Removed ${removedComp.name}`);
    expect(diff.structuralChanges).toContain(
      `Cutouts: ${baseIter.metrics.chassisCutoutCount} -> ${targetMetrics.chassisCutoutCount}`
    );
  });

  it('Test 4 (Classification): lower AUW & lower COM-COT are improved; lower T:W & lower MIN SF are regressed', () => {
    const baseProject = createPresetProject('edhitha-y3-120');
    const baseIter = makeDummyIteration('v1.0');
    baseIter.metrics = {
      ...baseIter.metrics,
      auwG: 800,
      frameMassG: 180,
      comCotMm: 8.5,
      twRatio: 2.5,
      minSf: 3.0,
    };

    const targetMetrics = {
      ...baseIter.metrics,
      auwG: 760,
      frameMassG: 165,
      comCotMm: 3.2,
      twRatio: 2.1,
      minSf: 2.2,
    };

    const diff = computeIterationDiff(baseIter, {
      versionTag: 'v1.1',
      snapshot: baseProject,
      metrics: targetMetrics,
    });

    expect(diff.auwTrend).toBe('improved');
    expect(diff.frameMassTrend).toBe('improved');
    expect(diff.comCotTrend).toBe('improved');
    expect(diff.twRatioTrend).toBe('regressed');
    expect(diff.minSfTrend).toBe('regressed');
  });
});
