import { describe, expect, it } from 'vitest';
import {
  applyChassisShapeOp,
  buildRectPoly,
  computeChassisMassAndCentroid,
  computePolygonProps,
  detectComponentOverhangs,
  detectSelfIntersection,
  generateChassisVertices,
  intersectRayWithPolygon,
} from './chassis';
import { analyzeProject } from './physics';
import { MATERIALS, createPresetProject } from './presets';
import { ChassisPlateSpec, DroneComponent } from './types';
import { buildBaseplateDxf } from '../utils/exportDxf';

describe('Phase 2: Chassis Geometry, Mass, Overhangs & DXF', () => {
  it('1. Computes exact Shoelace area & centroid for 100x80mm rect and asymmetric hexagon', () => {
    const rectVerts = generateChassisVertices('rect', { widthMm: 100, lengthMm: 80 });
    const rectProps = computePolygonProps(rectVerts);
    expect(rectProps.areaMm2).toBeCloseTo(8000, 4);
    expect(rectProps.centroid.x).toBeCloseTo(0, 4);
    expect(rectProps.centroid.y).toBeCloseTo(0, 4);
    expect(rectProps.isSelfIntersecting).toBe(false);

    const asymVerts = generateChassisVertices('hex_asym', {
      frontWidthMm: 100,
      midWidthMm: 100,
      rearWidthMm: 40,
      frontYMm: 80,
      midYMm: 20,
      rearYMm: -40,
    });
    const asymProps = computePolygonProps(asymVerts);
    expect(asymProps.centroid.x).toBeCloseTo(0, 4);
    expect(asymProps.centroid.y).toBeGreaterThan(20);
  });

  it('2. Computes PETG plate mass (infill=0.55) vs CF plate mass (infill=1.00)', () => {
    const rectVerts = generateChassisVertices('rect', { widthMm: 100, lengthMm: 80 });
    const petgSpec: ChassisPlateSpec = {
      preset: 'rect',
      vertices: rectVerts,
      holes: [],
      symmetryLockX: true,
      thicknessMm: 3,
      plateCount: 1,
      deckGapMm: 20,
      zBottomMm: 30,
      materialId: 'PETG',
      infillFactor: 0.55,
      standoffMassG: 0,
    };
    const petgRes = computeChassisMassAndCentroid(petgSpec, MATERIALS);
    // 8000 * 3 * 0.55 / 1000 * 1.27 = 16.764 g
    expect(petgRes.plateMassG).toBeCloseTo(16.764, 3);
    expect(petgRes.totalHubMassG).toBeCloseTo(16.764, 3);

    const cfSpec: ChassisPlateSpec = {
      ...petgSpec,
      materialId: 'CF_TUBE',
      infillFactor: 1.0,
      plateCount: 2,
      standoffMassG: 12,
    };
    const cfRes = computeChassisMassAndCentroid(cfSpec, MATERIALS);
    // 8000 * 3 * 2 * 1.0 / 1000 * 1.55 = 74.4 g + 12g standoffs = 86.4 g
    expect(cfRes.plateMassG).toBeCloseTo(74.4, 3);
    expect(cfRes.totalHubMassG).toBeCloseTo(86.4, 3);
  });

  it('3. intersectRayWithPolygon shortens 200mm arm exiting 100mm square hub (x=50) to L_eff = 150.0mm', () => {
    const squareVerts = generateChassisVertices('rect', { widthMm: 100, lengthMm: 100 });
    const res = intersectRayWithPolygon({ x: 0, y: 0 }, { x: 200, y: 0 }, squareVerts);
    expect(res.hubExitPoint.x).toBeCloseTo(50, 4);
    expect(res.hubExitPoint.y).toBeCloseTo(0, 4);
    expect(res.unsupportedLengthMm).toBeCloseTo(150.0, 4);
  });

  it('4. detectComponentOverhangs catches a rotated battery whose corner extends outside polygon', () => {
    const squareVerts = generateChassisVertices('rect', { widthMm: 100, lengthMm: 100 });
    const battery: DroneComponent = {
      id: 'bat-rot',
      name: 'Rotated Battery',
      category: 'battery',
      x: 15,
      y: 0,
      z: 20,
      rotationDeg: 45,
      widthMm: 30,
      lengthMm: 95,
      heightMm: 25,
      massG: 200,
    };
    const overhangs = detectComponentOverhangs([battery], squareVerts);
    expect(overhangs).toContain('bat-rot');
  });

  it('5. detectSelfIntersection flags a crossed bowtie quad', () => {
    const bowtie = [
      { x: -50, y: -50 },
      { x: 50, y: 50 },
      { x: 50, y: -50 },
      { x: -50, y: 50 },
    ];
    expect(detectSelfIntersection(bowtie)).toBe(true);
  });

  it('6. exportDxf generates valid AC1015 DXF with $INSUNITS=4, LWPOLYLINE, and all vertices', () => {
    const proj = createPresetProject('tricopter-y3-120');
    const snap = analyzeProject(proj);
    const dxf = buildBaseplateDxf(proj, snap);

    expect(dxf).toContain('AC1015');
    expect(dxf).toMatch(/\$INSUNITS\r?\n70\r?\n4/);
    expect(dxf).toContain('LWPOLYLINE');
    expect(dxf).toContain('OUTLINE');
    expect(dxf).toContain('ARM_AXES');
    expect(dxf).toContain('MOUNT_HOLES');
    expect(dxf).toContain('COM_MARKER');
    for (const v of proj.chassis!.vertices) {
      expect(dxf).toContain(v.x.toFixed(4));
      expect(dxf).toContain(v.y.toFixed(4));
    }
  });

  it('7. Respects allowOverhang on custom components while flagging non-overhang-allowed custom parts', () => {
    const squareVerts = generateChassisVertices('rect', { widthMm: 80, lengthMm: 80 });
    const gpsSensor: DroneComponent = {
      id: 'gps-1',
      name: 'GPS M8N',
      category: 'custom',
      customRole: 'rf_gps',
      workNote: 'GNSS + Compass',
      allowOverhang: true,
      x: 55,
      y: 0,
      z: 45,
      rotationDeg: 0,
      widthMm: 22,
      lengthMm: 22,
      heightMm: 10,
      massG: 18,
    };
    const becModule: DroneComponent = {
      id: 'bec-1',
      name: '5V UBEC',
      category: 'custom',
      customRole: 'power',
      workNote: '5V 3A UBEC',
      allowOverhang: false,
      x: 45,
      y: 0,
      z: 35,
      rotationDeg: 0,
      widthMm: 20,
      lengthMm: 16,
      heightMm: 6,
      massG: 11,
    };

    const overhangs = detectComponentOverhangs([gpsSensor, becModule], squareVerts);
    expect(overhangs).not.toContain('gps-1');
    expect(overhangs).toContain('bec-1');
  });
});

describe('Phase 3: Boolean Chassis Shape Ops, Hole Mass & Multi-Loop DXF', () => {
  it('1. +ADD union merges overlapping 100x60mm rects (40x60mm overlap) to exact 9600mm²', () => {
    const rectA = buildRectPoly(-80, -30, 20, 30); // 100x60 = 6000
    const rectB = buildRectPoly(-20, -30, 80, 30); // 100x60 = 6000, overlap -20..20 (40x60 = 2400)
    const res = applyChassisShapeOp(rectA, [], rectB, 'add', false);

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.holes).toHaveLength(0);
    const props = computePolygonProps(res.vertices);
    expect(props.areaMm2).toBeCloseTo(9600, 1);
  });

  it('2. -CUT subtracts centered 40x40mm square from 100x100mm plate: netArea=8400, centroid=(0,0), 16% mass drop', () => {
    const base = buildRectPoly(-50, -50, 50, 50); // 100x100 = 10000
    const hole = buildRectPoly(-20, -20, 20, 20); // 40x40 = 1600
    const res = applyChassisShapeOp(base, [], hole, 'cut', false);

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.holes).toHaveLength(1);

    const specBase: ChassisPlateSpec = {
      preset: 'custom',
      vertices: base,
      holes: [],
      symmetryLockX: false,
      thicknessMm: 3,
      plateCount: 1,
      deckGapMm: 20,
      zBottomMm: 30,
      materialId: 'PETG',
      infillFactor: 1.0,
      standoffMassG: 0,
    };
    const specCut: ChassisPlateSpec = {
      ...specBase,
      vertices: res.vertices,
      holes: res.holes,
    };

    const baseMass = computeChassisMassAndCentroid(specBase, MATERIALS);
    const cutMass = computeChassisMassAndCentroid(specCut, MATERIALS);

    expect(cutMass.areaMm2).toBeCloseTo(8400, 1);
    expect(cutMass.centroid.x).toBeCloseTo(0, 4);
    expect(cutMass.centroid.y).toBeCloseTo(0, 4);
    expect(cutMass.plateMassG / baseMass.plateMassG).toBeCloseTo(0.84, 4);
  });

  it('3. -CUT + MIRROR X subtracts off-center 20x20mm square at x=+25 from 120x100mm plate -> 2 holes, netArea=11200, Cx=0', () => {
    const base = buildRectPoly(-60, -50, 60, 50); // 120x100 = 12000
    const offCenter = buildRectPoly(15, -10, 35, 10); // 20x20 centered at x=+25
    const res = applyChassisShapeOp(base, [], offCenter, 'cut', true);

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.holes).toHaveLength(2);

    const spec: ChassisPlateSpec = {
      preset: 'custom',
      vertices: res.vertices,
      holes: res.holes,
      symmetryLockX: true,
      thicknessMm: 3,
      plateCount: 1,
      deckGapMm: 20,
      zBottomMm: 30,
      materialId: 'PETG',
      infillFactor: 1.0,
      standoffMassG: 0,
    };
    const mass = computeChassisMassAndCentroid(spec, MATERIALS);
    expect(mass.areaMm2).toBeCloseTo(11200, 1);
    expect(mass.centroid.x).toBeCloseTo(0, 4);
  });

  it('4. Connected-piece guard rejects slicing a plate cleanly in half', () => {
    const base = buildRectPoly(-50, -50, 50, 50);
    const slice = buildRectPoly(-10, -60, 10, 60);
    const res = applyChassisShapeOp(base, [], slice, 'cut', false);
    expect(res.ok).toBe(false);
  });

  it('5. L_eff hole immunity: centered 40x40mm cutout inside 100x100mm hub keeps L_eff = 150.0mm', () => {
    const base = buildRectPoly(-50, -50, 50, 50);
    const hole = buildRectPoly(-20, -20, 20, 20);
    const res = applyChassisShapeOp(base, [], hole, 'cut', false);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const exit = intersectRayWithPolygon({ x: 0, y: 0 }, { x: 200, y: 0 }, res.vertices);
    expect(exit.unsupportedLengthMm).toBeCloseTo(150.0, 4);
  });

  it('6. Multi-loop DXF emits 2 closed LWPOLYLINE entities on layer OUTLINE when 1 hole is present', () => {
    const proj = createPresetProject('tricopter-y3-120');
    const base = buildRectPoly(-50, -50, 50, 50);
    const hole = buildRectPoly(-20, -20, 20, 20);
    proj.chassis = {
      ...proj.chassis!,
      vertices: base,
      holes: [hole],
    };
    const snap = analyzeProject(proj);
    const dxf = buildBaseplateDxf(proj, snap);

    const outlinePolys =
      dxf.match(/0\r?\nLWPOLYLINE\r?\n[\s\S]*?\r?\n8\r?\nOUTLINE\r?\n/g) ?? [];
    expect(outlinePolys).toHaveLength(2);
  });

  it('7. Custom material with density 2.0 g/cm³ doubles calculated plate and arm mass vs 1.0 g/cm³', () => {
    const base = createPresetProject('edhitha-y3-120');
    const makeProj = (density: number) => ({
      ...base,
      chassis: {
        ...base.chassis!,
        materialId: 'CUSTOM' as const,
        standoffMassG: 0,
      },
      arms: base.arms.map((a) => ({ ...a, material: 'CUSTOM' as const })),
      customMaterial: {
        name: 'Test Custom',
        densityGPerCm3: density,
        yieldStrengthMpa: 50,
        youngsModulusGpa: 3.0,
      },
    });

    const snap1 = analyzeProject(makeProj(1.0));
    const snap2 = analyzeProject(makeProj(2.0));

    expect(snap2.chassis.plateMassG).toBeCloseTo(snap1.chassis.plateMassG * 2, 4);
    expect(snap2.chassis.totalHubMassG).toBeCloseTo(snap1.chassis.totalHubMassG * 2, 4);
    expect(snap2.frameMassG).toBeCloseTo(snap1.frameMassG * 2, 4);
    for (let i = 0; i < snap1.armAnalyses.length; i++) {
      expect(snap2.armAnalyses[i].massG).toBeCloseTo(snap1.armAnalyses[i].massG * 2, 4);
    }
  });

  it('8. frameWeightMode: manual sets exact frameMassG and updates AUW with zero double-counting', () => {
    const base = createPresetProject('edhitha-y3-120');
    const componentMassG = base.components.reduce((sum, c) => sum + c.massG, 0);

    const snapManual = analyzeProject({
      ...base,
      frameWeightMode: 'manual',
      manualFrameMassG: 142.5,
    });

    expect(snapManual.frameMassG).toBeCloseTo(142.5, 4);
    expect(snapManual.auwG).toBeCloseTo(142.5 + componentMassG, 4);
    const hubPlusArms =
      snapManual.chassis.totalHubMassG +
      snapManual.armAnalyses.reduce((sum, a) => sum + a.massG, 0);
    expect(hubPlusArms).toBeCloseTo(142.5, 4);
  });
});
