import { describe, expect, it } from 'vitest';
import { analyzeProject } from '../engine/physics';
import { createPresetProject } from '../engine/presets';
import {
  buildBaseplateDxf,
  buildFrameDxf,
  sanitizeDxfFilename,
  sanitizeLayerName,
  validateDxf,
} from './exportDxf';

function assertValidAc1015Dxf(dxf: string) {
  expect(dxf.endsWith('\r\n')).toBe(true);
  expect(dxf).toContain('\r\n');
  expect(dxf).not.toMatch(/[^\r]\n/);
  expect(dxf).not.toMatch(/\b(NaN|Infinity|-Infinity|undefined|null)\b/);

  const res = validateDxf(dxf);
  expect(res.errors).toEqual([]);
  expect(res.valid).toBe(true);
  expect(res.entityCount).toBeGreaterThan(0);

  // Required AC1015 sections in order
  const headerIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nHEADER\r\n');
  const classesIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nCLASSES\r\n');
  const tablesIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nTABLES\r\n');
  const blocksIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nBLOCKS\r\n');
  const entitiesIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nENTITIES\r\n');
  const objectsIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nOBJECTS\r\n');
  const eofIdx = dxf.indexOf('0\r\nEOF\r\n');

  expect(headerIdx).toBe(0);
  expect(classesIdx).toBeGreaterThan(headerIdx);
  expect(tablesIdx).toBeGreaterThan(classesIdx);
  expect(blocksIdx).toBeGreaterThan(tablesIdx);
  expect(entitiesIdx).toBeGreaterThan(blocksIdx);
  expect(objectsIdx).toBeGreaterThan(entitiesIdx);
  expect(eofIdx).toBeGreaterThan(objectsIdx);

  expect(dxf).toContain('$ACADVER\r\n1\r\nAC1015');
  expect(dxf).toContain('$HANDSEED\r\n5\r\n');
  expect(dxf).toContain('*Model_Space');
  expect(dxf).toContain('*Paper_Space');
  expect(dxf).toContain('CONTINUOUS');
}

describe('DXF export pipeline', () => {
  it('generates valid AC1015 DXF for baseplate export (aerogrid-baseplate)', () => {
    const project = createPresetProject('quad-x-450');
    const analysis = analyzeProject(project);
    const dxf = buildBaseplateDxf(project, analysis);

    assertValidAc1015Dxf(dxf);
    expect(dxf).toContain('8\r\nOUTLINE\r\n');
    expect(dxf).toContain('8\r\nARM_AXES\r\n');
    expect(dxf).toContain('8\r\nMOUNT_HOLES\r\n');
    expect(dxf).toContain('8\r\nCOM_MARKER\r\n');
  });

  it('generates valid AC1015 DXF for tricopter/frame export (Edhitha_Y3_Tricopter_SolidWorks)', () => {
    const project = createPresetProject('edhitha-y3-120');
    const analysis = analyzeProject(project);
    const dxf = buildFrameDxf(project, analysis);

    assertValidAc1015Dxf(dxf);
    expect(dxf).toContain('8\r\nOUTLINE\r\n');
    expect(dxf).toContain('8\r\nARM_AXES\r\n');
    expect(dxf).toContain('8\r\nARM_GEOMETRY\r\n');
    expect(dxf).toContain('8\r\nMOUNT_HOLES\r\n');
  });

  it('filters out NaN/Infinity coordinates, zero-length arms, and degenerate components', () => {
    const project = createPresetProject('tricopter-y3-120');
    project.arms.push({
      id: 'zero-arm',
      name: 'Zero Arm',
      startX: 10,
      startY: 10,
      endX: 10,
      endY: 10,
      z: 50,
      material: 'CF_TUBE',
      crossSection: { kind: 'TUBE', odMm: 16, idMm: 14 },
    });
    project.components.push({
      id: 'bad-comp',
      name: 'Bad Comp',
      category: 'custom',
      x: Number.NaN,
      y: Number.POSITIVE_INFINITY,
      z: 0,
      rotationDeg: 0,
      widthMm: 0,
      lengthMm: 10,
      heightMm: 5,
      massG: 10,
    });
    if (project.chassis) {
      project.chassis.vertices = [
        { x: -40, y: -40 },
        { x: -40, y: -40 }, // duplicate vertex
        { x: 40, y: -40 },
        { x: Number.NaN, y: 0 }, // invalid vertex
        { x: 40, y: 40 },
        { x: -40, y: 40 },
      ];
    }

    const analysis = analyzeProject(project);
    const dxf = buildFrameDxf(project, analysis);

    assertValidAc1015Dxf(dxf);
  });

  it('validateDxf rejects malformed DXF strings', () => {
    expect(validateDxf('').valid).toBe(false);
    expect(validateDxf('0\r\nSECTION\r\n2\r\nENTITIES\r\n0\r\nEOF\r\n').valid).toBe(false);

    const project = createPresetProject('edhitha-y3-120');
    const valid = buildBaseplateDxf(project, analyzeProject(project));
    const corrupted = valid.replace('0.0000', 'NaN');
    const res = validateDxf(corrupted);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('NaN'))).toBe(true);
  });

  it('sanitizes DXF filenames and layer names safely', () => {
    expect(sanitizeDxfFilename('aerogrid-baseplate.dxf')).toBe('aerogrid-baseplate.dxf');
    expect(sanitizeDxfFilename('Edhitha_Y3_Tricopter_SolidWorks')).toBe(
      'Edhitha_Y3_Tricopter_SolidWorks.dxf'
    );
    expect(sanitizeDxfFilename('Edhitha Y3 Tricopter (SolidWorks).dxf.dxf')).toBe(
      'Edhitha_Y3_Tricopter_SolidWorks.dxf'
    );
    expect(sanitizeDxfFilename('   ')).toBe('aerogrid-export.dxf');
    expect(sanitizeLayerName('My Layer / 1')).toBe('My_Layer_1');
  });
});
