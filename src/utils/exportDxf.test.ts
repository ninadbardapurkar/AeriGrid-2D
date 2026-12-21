import { describe, expect, it } from 'vitest';
import { analyzeProject } from '../engine/physics';
import { createPresetProject } from '../engine/presets';
import {
  buildBaseplateDxf,
  buildDxfR12,
  buildFrameDxf,
  downloadValidatedDxf,
  sanitizeDxfFilename,
  sanitizeLayerName,
  validateDxf,
} from './exportDxf';

function assertValidR12Dxf(dxf: string) {
  expect(dxf.endsWith('\r\n')).toBe(true);
  expect(dxf).toContain('\r\n');
  expect(dxf).not.toMatch(/[^\r]\n/);
  expect(dxf).not.toMatch(/\b(NaN|Infinity|-Infinity|undefined|null)\b/);
  expect(dxf).not.toContain('LWPOLYLINE');

  const res = validateDxf(dxf);
  expect(res.errors).toEqual([]);
  expect(res.valid).toBe(true);
  expect(res.entityCount).toBeGreaterThan(0);

  const headerIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nHEADER\r\n');
  const tablesIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nTABLES\r\n');
  const blocksIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nBLOCKS\r\n');
  const entitiesIdx = dxf.indexOf('0\r\nSECTION\r\n2\r\nENTITIES\r\n');
  const eofIdx = dxf.indexOf('0\r\nEOF\r\n');

  expect(headerIdx).toBe(0);
  expect(tablesIdx).toBeGreaterThan(headerIdx);
  expect(blocksIdx).toBeGreaterThan(tablesIdx);
  expect(entitiesIdx).toBeGreaterThan(blocksIdx);
  expect(eofIdx).toBeGreaterThan(entitiesIdx);
  expect(eofIdx + '0\r\nEOF\r\n'.length).toBe(dxf.length);

  expect(dxf).toContain('$ACADVER\r\n1\r\nAC1009');
  expect(dxf).toContain('$EXTMIN\r\n');
  expect(dxf).toContain('$EXTMAX\r\n');
  expect(dxf).toContain('*ACTIVE');
  expect(dxf).toContain('CONTINUOUS');
  expect(dxf).toContain('STANDARD');
  expect(dxf).toContain('POLYLINE');
  expect(dxf).toContain('VERTEX');
  expect(dxf).toContain('SEQEND');
}

describe('DXF R12 (AC1009) export pipeline', () => {
  it('generates valid R12 DXF for baseplate export with expected entity count', () => {
    const project = createPresetProject('quad-x-450');
    const analysis = analyzeProject(project);
    const dxf = buildBaseplateDxf(project, analysis);

    assertValidR12Dxf(dxf);
    const validation = validateDxf(dxf);
    // 1 outline + 4 arms*2 + 4 fc holes + 4 motor holes + 3 COM + 2 non-motor comps = 22
    expect(validation.entityCount).toBeGreaterThanOrEqual(16);
    expect(dxf).toContain('8\r\nOUTLINE\r\n');
    expect(dxf).toContain('8\r\nARM_AXES\r\n');
    expect(dxf).toContain('8\r\nMOUNT_HOLES\r\n');
    expect(dxf).toContain('8\r\nCOM_MARKER\r\n');
  });

  it('generates valid R12 DXF for Y3 tricopter frame export with arm geometry', () => {
    const project = createPresetProject('edhitha-y3-120');
    const analysis = analyzeProject(project);
    const dxf = buildFrameDxf(project, analysis);

    assertValidR12Dxf(dxf);
    const validation = validateDxf(dxf);
    // 1 outline + 4 holes + 3*(axis+arm_geom+tick) + 4 fc + 3 motors + 3 COM + non-motor comps
    expect(validation.entityCount).toBeGreaterThanOrEqual(24);
    expect(dxf).toContain('8\r\nOUTLINE\r\n');
    expect(dxf).toContain('8\r\nARM_AXES\r\n');
    expect(dxf).toContain('8\r\nARM_GEOMETRY\r\n');
    expect(dxf).toContain('8\r\nMOUNT_HOLES\r\n');
  });

  it('supports ARC and filters NaN/Infinity/zero-length/degenerate entities', () => {
    const dxf = buildDxfR12([
      {
        type: 'ARC',
        layer: 'OUTLINE',
        cx: 0,
        cy: 0,
        r: 25,
        startAngleDeg: 0,
        endAngleDeg: 90,
      },
      {
        type: 'LINE',
        layer: 'ARM_AXES',
        x1: 5,
        y1: 5,
        x2: 5,
        y2: 5, // zero-length -> skipped
      },
      {
        type: 'CIRCLE',
        layer: 'MOUNT_HOLES',
        cx: Number.NaN,
        cy: 0,
        r: 3, // NaN -> skipped
      },
      {
        type: 'POLYLINE',
        layer: 'OUTLINE',
        closed: true,
        points: [
          { x: -10, y: -10 },
          { x: -10, y: -10 }, // duplicate -> deduped
          { x: 10, y: -10 },
          { x: 10, y: 10 },
        ],
      },
    ]);

    assertValidR12Dxf(dxf);
    expect(validateDxf(dxf).entityCount).toBe(2); // ARC + POLYLINE
    expect(dxf).toContain('0\r\nARC\r\n');
  });

  it('blocks download and returns exact reason when validateDxf fails', () => {
    expect(validateDxf('').valid).toBe(false);
    expect(validateDxf('0\r\nSECTION\r\n2\r\nENTITIES\r\n0\r\nEOF\r\n').valid).toBe(false);

    const project = createPresetProject('edhitha-y3-120');
    const valid = buildBaseplateDxf(project, analyzeProject(project));
    const corrupted = valid.replace('0.0000', 'NaN');

    const res = validateDxf(corrupted);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes('NaN'))).toBe(true);

    const dl = downloadValidatedDxf(corrupted, 'test.dxf');
    expect(dl.ok).toBe(false);
    expect(dl.error).toContain('DXF export blocked');
    expect(dl.error).toContain('NaN');
  });

  it('sanitizes DXF filenames and R12 layer names safely', () => {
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
