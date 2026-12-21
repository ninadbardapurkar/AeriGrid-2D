import { AnalysisSnapshot, DroneProject, Point2D } from '../engine/types';

export type DxfEntity =
  | {
      type: 'LINE';
      layer: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
  | {
      type: 'CIRCLE';
      layer: string;
      cx: number;
      cy: number;
      r: number;
    }
  | {
      type: 'ARC';
      layer: string;
      cx: number;
      cy: number;
      r: number;
      startAngleDeg: number;
      endAngleDeg: number;
    }
  | {
      type: 'POLYLINE';
      layer: string;
      points: Point2D[];
      closed: boolean;
    };

export interface DxfLayerSpec {
  name: string;
  color: number;
}

export interface DxfR12Options {
  layers?: DxfLayerSpec[];
  insunits?: number;
}

export interface DxfValidationResult {
  valid: boolean;
  errors: string[];
  entityCount: number;
}

export interface DxfExportResult {
  ok: boolean;
  filename?: string;
  error?: string;
}

  const DEFAULT_LAYERS: DxfLayerSpec[] = [
  { name: '0', color: 7 },
  { name: 'OUTLINE', color: 7 },
  { name: 'ARM_AXES', color: 7 },
  { name: 'ARM_GEOMETRY', color: 7 },
  { name: 'MOUNT_HOLES', color: 7 },
  { name: 'COM_MARKER', color: 7 },
  { name: 'COMP_REF', color: 7 },
  { name: 'PREFLIGHT_WARN', color: 1 },
];

const EPSILON = 1e-6;

function fmt(n: number): string {
  if (!Number.isFinite(n)) {
    throw new Error(`Non-finite DXF coordinate/value encountered: ${n}`);
  }
  const rounded = Math.abs(n) < 1e-9 ? 0 : n;
  return rounded.toFixed(4);
}

/**
 * Sanitizes a DXF R12 layer name to strict ASCII alphanumeric + `_` (max 31 chars).
 */
export function sanitizeLayerName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 31) : '0';
}

/**
 * Sanitizes an exported DXF filename: strips spaces, parentheses, and unsafe chars,
 * prevents double `.dxf` extensions, and guarantees an ASCII-safe `<name>.dxf` filename.
 */
export function sanitizeDxfFilename(
  rawName: string | undefined | null,
  fallback = 'aerogrid-export'
): string {
  const base = (rawName ?? '')
    .trim()
    .replace(/(?:\.dxf)+$/i, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');
  const safeBase = base.length > 0 ? base : fallback;
  return `${safeBase}.dxf`;
}

function clampColor(color: number): number {
  if (!Number.isFinite(color)) return 7;
  const c = Math.round(color);
  return c >= 1 && c <= 255 ? c : 7;
}

function cleanPolylinePoints(points: Point2D[], closed: boolean): Point2D[] {
  const finitePts = points.filter(
    (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)
  );
  const deduped: Point2D[] = [];
  for (const pt of finitePts) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > EPSILON) {
      deduped.push({ x: pt.x, y: pt.y });
    }
  }
  if (closed && deduped.length >= 2) {
    const first = deduped[0];
    const last = deduped[deduped.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) <= EPSILON) {
      deduped.pop();
    }
  }
  return deduped;
}

function computeExtents(entities: DxfEntity[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const expand = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const ent of entities) {
    if (ent.type === 'LINE') {
      expand(ent.x1, ent.y1);
      expand(ent.x2, ent.y2);
    } else if (ent.type === 'CIRCLE' || ent.type === 'ARC') {
      if (Number.isFinite(ent.r) && ent.r > EPSILON) {
        expand(ent.cx - ent.r, ent.cy - ent.r);
        expand(ent.cx + ent.r, ent.cy + ent.r);
      }
    } else if (ent.type === 'POLYLINE') {
      for (const pt of ent.points) {
        expand(pt.x, pt.y);
      }
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    return { minX: -100, minY: -100, maxX: 100, maxY: 100 };
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Validates a generated ASCII DXF string before returning or downloading.
 * Checks alternating integer group-code / value pairs, balanced SECTION/ENDSEC and
 * TABLE/ENDTAB, required sections, non-empty ENTITIES, POLYLINE/VERTEX/SEQEND integrity,
 * finite numeric coordinates, zero NaN/Infinity/undefined tokens, and terminating EOF.
 */
export function validateDxf(dxfText: string): DxfValidationResult {
  const errors: string[] = [];

  if (!dxfText || typeof dxfText !== 'string') {
    return { valid: false, errors: ['DXF content is empty'], entityCount: 0 };
  }

  if (dxfText.charCodeAt(0) === 0xfeff) {
    errors.push('DXF must not contain a UTF-8 BOM');
  }

  const normalized = dxfText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  while (rawLines.length > 0 && rawLines[rawLines.length - 1] === '') {
    rawLines.pop();
  }

  if (rawLines.length < 4 || rawLines.length % 2 !== 0) {
    errors.push(
      `DXF line count must be an even number >= 4 (got ${rawLines.length})`
    );
    return { valid: false, errors, entityCount: 0 };
  }

  const pairs: Array<{ code: string; value: string; lineNum: number }> = [];
  for (let i = 0; i < rawLines.length; i += 2) {
    const code = rawLines[i].trim();
    const value = rawLines[i + 1];
    if (!/^-?\d+$/.test(code)) {
      errors.push(`Invalid group code "${rawLines[i]}" at line ${i + 1}`);
    }
    if (/^(NaN|Infinity|-Infinity|undefined|null)$/i.test(value.trim())) {
      errors.push(`Invalid token "${value.trim()}" at line ${i + 2}`);
    }
    pairs.push({ code, value, lineNum: i + 1 });
  }

  const lastPair = pairs[pairs.length - 1];
  if (lastPair.code !== '0' || lastPair.value.trim() !== 'EOF') {
    errors.push('DXF must terminate with 0 / EOF');
  }

  let sectionDepth = 0;
  let tableDepth = 0;
  let currentSection: string | null = null;
  const seenSections = new Set<string>();
  let entityCount = 0;
  let inPolyline = false;
  let polylineClosed = false;
  let polylineVertexCount = 0;

  const coordCodes = new Set(['10', '20', '30', '11', '21', '31', '40', '50', '51']);

  for (let i = 0; i < pairs.length; i++) {
    const { code, value, lineNum } = pairs[i];
    const trimmed = value.trim();

    if (code === '0') {
      if (trimmed === 'SECTION') {
        sectionDepth++;
        if (sectionDepth > 1) {
          errors.push(`Nested SECTION without ENDSEC at line ${lineNum}`);
        }
        const next = pairs[i + 1];
        if (next && next.code === '2') {
          currentSection = next.value.trim();
          seenSections.add(currentSection);
        } else {
          errors.push(`SECTION missing group code 2 name at line ${lineNum}`);
        }
      } else if (trimmed === 'ENDSEC') {
        if (inPolyline) {
          errors.push(`Unclosed POLYLINE before ENDSEC at line ${lineNum}`);
          inPolyline = false;
        }
        if (sectionDepth <= 0) {
          errors.push(`Unmatched ENDSEC at line ${lineNum}`);
        } else {
          sectionDepth--;
        }
        currentSection = null;
      } else if (trimmed === 'TABLE') {
        tableDepth++;
      } else if (trimmed === 'ENDTAB') {
        if (tableDepth <= 0) {
          errors.push(`Unmatched ENDTAB at line ${lineNum}`);
        } else {
          tableDepth--;
        }
      } else if (currentSection === 'ENTITIES' && trimmed !== 'EOF') {
        if (trimmed === 'POLYLINE') {
          if (inPolyline) {
            errors.push(`Nested POLYLINE without SEQEND at line ${lineNum}`);
          }
          inPolyline = true;
          polylineClosed = false;
          polylineVertexCount = 0;
          entityCount++;
        } else if (trimmed === 'VERTEX') {
          if (!inPolyline) {
            errors.push(`VERTEX outside POLYLINE at line ${lineNum}`);
          } else {
            polylineVertexCount++;
          }
        } else if (trimmed === 'SEQEND') {
          if (!inPolyline) {
            errors.push(`Unmatched SEQEND at line ${lineNum}`);
          } else {
            const minVerts = polylineClosed ? 3 : 2;
            if (polylineVertexCount < minVerts) {
              errors.push(
                `POLYLINE has too few VERTEX entities (${polylineVertexCount} < ${minVerts}) near line ${lineNum}`
              );
            }
            inPolyline = false;
          }
        } else {
          if (inPolyline) {
            errors.push(
              `Unexpected entity "${trimmed}" inside unclosed POLYLINE at line ${lineNum}`
            );
            inPolyline = false;
          }
          entityCount++;
        }
      }
    } else if (currentSection === 'ENTITIES') {
      if (coordCodes.has(code)) {
        const num = Number(trimmed);
        if (!Number.isFinite(num)) {
          errors.push(
            `Non-finite coordinate at group code ${code} (line ${lineNum + 1}): "${trimmed}"`
          );
        }
      }
      if (inPolyline && polylineVertexCount === 0 && code === '70') {
        polylineClosed = (Number.parseInt(trimmed, 10) & 1) === 1;
      }
    }
  }

  if (sectionDepth !== 0) {
    errors.push(`Unbalanced SECTION/ENDSEC (depth=${sectionDepth})`);
  }
  if (tableDepth !== 0) {
    errors.push(`Unbalanced TABLE/ENDTAB (depth=${tableDepth})`);
  }
  for (const required of ['HEADER', 'TABLES', 'BLOCKS', 'ENTITIES']) {
    if (!seenSections.has(required)) {
      errors.push(`Missing required DXF section: ${required}`);
    }
  }
  if (entityCount === 0) {
    errors.push('ENTITIES section is empty');
  }

  return {
    valid: errors.length === 0,
    errors,
    entityCount,
  };
}

/**
 * Strict, minimal AutoCAD R12 (AC1009) DXF writer for maximum cross-importer reliability.
 * Emits HEADER ($ACADVER=AC1009, $INSUNITS, $EXTMIN/$EXTMAX), TABLES (VPORT, LTYPE,
 * LAYER, STYLE), BLOCKS, ENTITIES (LINE, CIRCLE, ARC, POLYLINE+VERTEX+SEQEND), and EOF.
 */
export function buildDxfR12(
  entities: DxfEntity[],
  options: DxfR12Options = {}
): string {
  const insunits = options.insunits ?? 4;
  const layersInput = options.layers ?? DEFAULT_LAYERS;

  const layerMap = new Map<string, DxfLayerSpec>();
  layerMap.set('0', { name: '0', color: 7 });
  for (const l of layersInput) {
    const safeName = sanitizeLayerName(l.name);
    if (!layerMap.has(safeName)) {
      layerMap.set(safeName, { name: safeName, color: clampColor(l.color) });
    }
  }

  const validEntities: DxfEntity[] = [];
  for (const ent of entities) {
    const layer = sanitizeLayerName(ent.layer);
    if (!layerMap.has(layer)) {
      layerMap.set(layer, { name: layer, color: 7 });
    }

    if (ent.type === 'LINE') {
      if (
        Number.isFinite(ent.x1) &&
        Number.isFinite(ent.y1) &&
        Number.isFinite(ent.x2) &&
        Number.isFinite(ent.y2) &&
        Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1) > EPSILON
      ) {
        validEntities.push({ ...ent, layer });
      }
    } else if (ent.type === 'CIRCLE') {
      if (
        Number.isFinite(ent.cx) &&
        Number.isFinite(ent.cy) &&
        Number.isFinite(ent.r) &&
        ent.r > EPSILON
      ) {
        validEntities.push({ ...ent, layer });
      }
    } else if (ent.type === 'ARC') {
      if (
        Number.isFinite(ent.cx) &&
        Number.isFinite(ent.cy) &&
        Number.isFinite(ent.r) &&
        ent.r > EPSILON &&
        Number.isFinite(ent.startAngleDeg) &&
        Number.isFinite(ent.endAngleDeg)
      ) {
        validEntities.push({ ...ent, layer });
      }
    } else if (ent.type === 'POLYLINE') {
      const pts = cleanPolylinePoints(ent.points, ent.closed);
      const minVerts = ent.closed ? 3 : 2;
      if (pts.length >= minVerts) {
        validEntities.push({ ...ent, layer, points: pts });
      }
    }
  }

  const resolvedLayers = Array.from(layerMap.values());
  const ext = computeExtents(validEntities);
  const cx = (ext.minX + ext.maxX) / 2;
  const cy = (ext.minY + ext.maxY) / 2;
  const viewHeight = Math.max(50, ext.maxY - ext.minY, ext.maxX - ext.minX);

  const lines: string[] = [];

  // 1. HEADER
  lines.push(
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$ACADVER',
    '1',
    'AC1009',
    '9',
    '$INSUNITS',
    '70',
    `${insunits}`,
    '9',
    '$MEASUREMENT',
    '70',
    '1',
    '9',
    '$EXTMIN',
    '10',
    fmt(ext.minX),
    '20',
    fmt(ext.minY),
    '30',
    '0.0',
    '9',
    '$EXTMAX',
    '10',
    fmt(ext.maxX),
    '20',
    fmt(ext.maxY),
    '30',
    '0.0',
    '0',
    'ENDSEC'
  );

  // 2. TABLES (VPORT, LTYPE, LAYER, STYLE)
  lines.push('0', 'SECTION', '2', 'TABLES');

  // VPORT (*ACTIVE)
  lines.push(
    '0',
    'TABLE',
    '2',
    'VPORT',
    '70',
    '1',
    '0',
    'VPORT',
    '2',
    '*ACTIVE',
    '70',
    '0',
    '10',
    '0.0',
    '20',
    '0.0',
    '11',
    '1.0',
    '21',
    '1.0',
    '12',
    fmt(cx),
    '22',
    fmt(cy),
    '40',
    fmt(viewHeight),
    '41',
    '1.0',
    '0',
    'ENDTAB'
  );

  // LTYPE (CONTINUOUS)
  lines.push(
    '0',
    'TABLE',
    '2',
    'LTYPE',
    '70',
    '1',
    '0',
    'LTYPE',
    '2',
    'CONTINUOUS',
    '70',
    '0',
    '3',
    'Solid line',
    '72',
    '65',
    '73',
    '0',
    '40',
    '0.0',
    '0',
    'ENDTAB'
  );

  // LAYER
  lines.push('0', 'TABLE', '2', 'LAYER', '70', `${resolvedLayers.length}`);
  for (const l of resolvedLayers) {
    lines.push(
      '0',
      'LAYER',
      '2',
      l.name,
      '70',
      '0',
      '62',
      `${l.color}`,
      '6',
      'CONTINUOUS'
    );
  }
  lines.push('0', 'ENDTAB');

  // STYLE (STANDARD)
  lines.push(
    '0',
    'TABLE',
    '2',
    'STYLE',
    '70',
    '1',
    '0',
    'STYLE',
    '2',
    'STANDARD',
    '70',
    '0',
    '40',
    '0.0',
    '41',
    '1.0',
    '50',
    '0.0',
    '71',
    '0',
    '42',
    '2.5',
    '3',
    'txt',
    '4',
    '',
    '0',
    'ENDTAB'
  );

  lines.push('0', 'ENDSEC');

  // 3. BLOCKS (minimal valid R12 structure)
  lines.push('0', 'SECTION', '2', 'BLOCKS', '0', 'ENDSEC');

  // 4. ENTITIES
  lines.push('0', 'SECTION', '2', 'ENTITIES');

  for (const ent of validEntities) {
    if (ent.type === 'LINE') {
      lines.push(
        '0',
        'LINE',
        '8',
        ent.layer,
        '10',
        fmt(ent.x1),
        '20',
        fmt(ent.y1),
        '30',
        '0.0',
        '11',
        fmt(ent.x2),
        '21',
        fmt(ent.y2),
        '31',
        '0.0'
      );
    } else if (ent.type === 'CIRCLE') {
      lines.push(
        '0',
        'CIRCLE',
        '8',
        ent.layer,
        '10',
        fmt(ent.cx),
        '20',
        fmt(ent.cy),
        '30',
        '0.0',
        '40',
        fmt(ent.r)
      );
    } else if (ent.type === 'ARC') {
      lines.push(
        '0',
        'ARC',
        '8',
        ent.layer,
        '10',
        fmt(ent.cx),
        '20',
        fmt(ent.cy),
        '30',
        '0.0',
        '40',
        fmt(ent.r),
        '50',
        fmt(ent.startAngleDeg),
        '51',
        fmt(ent.endAngleDeg)
      );
    } else if (ent.type === 'POLYLINE') {
      lines.push(
        '0',
        'POLYLINE',
        '8',
        ent.layer,
        '66',
        '1',
        '70',
        ent.closed ? '1' : '0',
        '10',
        '0.0',
        '20',
        '0.0',
        '30',
        '0.0'
      );
      for (const pt of ent.points) {
        lines.push(
          '0',
          'VERTEX',
          '8',
          ent.layer,
          '10',
          fmt(pt.x),
          '20',
          fmt(pt.y),
          '30',
          '0.0'
        );
      }
      lines.push('0', 'SEQEND', '8', ent.layer);
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');

  return lines.join('\r\n') + '\r\n';
}

function collectProjectDxfEntities(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  includeArmOutlines: boolean
): DxfEntity[] {
  const entities: DxfEntity[] = [];

  const verts = project.chassis?.vertices ?? [];
  if (verts.length >= 3) {
    entities.push({
      type: 'POLYLINE',
      layer: 'OUTLINE',
      points: verts,
      closed: true,
    });
  }

  for (const hole of project.chassis?.holes ?? []) {
    if (hole.length < 3) continue;
    entities.push({
      type: 'POLYLINE',
      layer: 'OUTLINE',
      points: hole,
      closed: true,
    });
  }

  for (const arm of project.arms) {
    entities.push({
      type: 'LINE',
      layer: 'ARM_AXES',
      x1: arm.startX,
      y1: arm.startY,
      x2: arm.endX,
      y2: arm.endY,
    });

    const dx = arm.endX - arm.startX;
    const dy = arm.endY - arm.startY;
    const len = Math.hypot(dx, dy);

    if (len > EPSILON) {
      const nx = -dy / len;
      const ny = dx / len;

      if (includeArmOutlines) {
        const halfW =
          arm.crossSection.kind === 'TUBE'
            ? arm.crossSection.odMm / 2
            : arm.crossSection.widthMm / 2;
        if (Number.isFinite(halfW) && halfW > EPSILON) {
          entities.push({
            type: 'POLYLINE',
            layer: 'ARM_GEOMETRY',
            closed: true,
            points: [
              { x: arm.startX + nx * halfW, y: arm.startY + ny * halfW },
              { x: arm.endX + nx * halfW, y: arm.endY + ny * halfW },
              { x: arm.endX - nx * halfW, y: arm.endY - ny * halfW },
              { x: arm.startX - nx * halfW, y: arm.startY - ny * halfW },
            ],
          });
        }
      }

      const armInfo = analysis.armAnalyses.find((a) => a.armId === arm.id);
      if (
        armInfo &&
        Number.isFinite(armInfo.hubExitPoint.x) &&
        Number.isFinite(armInfo.hubExitPoint.y)
      ) {
        entities.push({
          type: 'LINE',
          layer: 'ARM_AXES',
          x1: armInfo.hubExitPoint.x - nx * 4,
          y1: armInfo.hubExitPoint.y - ny * 4,
          x2: armInfo.hubExitPoint.x + nx * 4,
          y2: armInfo.hubExitPoint.y + ny * 4,
        });
      }
    }
  }

  // MOUNT_HOLES: FC 30.5x30.5mm M3 holes (R = 1.6mm) + motor mount circles
  const fc = project.components.find((c) => c.category === 'fc');
  const fcX = fc && Number.isFinite(fc.x) ? fc.x : 0;
  const fcY = fc && Number.isFinite(fc.y) ? fc.y : 0;
  const halfHole = 30.5 / 2;
  const m3R = 1.6;
  const fcHoles = [
    { x: fcX - halfHole, y: fcY - halfHole },
    { x: fcX + halfHole, y: fcY - halfHole },
    { x: fcX + halfHole, y: fcY + halfHole },
    { x: fcX - halfHole, y: fcY + halfHole },
  ];
  for (const h of fcHoles) {
    entities.push({
      type: 'CIRCLE',
      layer: 'MOUNT_HOLES',
      cx: h.x,
      cy: h.y,
      r: m3R,
    });
  }

  for (const m of project.components) {
    if (m.category === 'motor') {
      entities.push({
        type: 'CIRCLE',
        layer: 'MOUNT_HOLES',
        cx: m.x,
        cy: m.y,
        r: 4.0,
      });
      if (m.propellerAttached === false) {
        entities.push({
          type: 'CIRCLE',
          layer: 'PREFLIGHT_WARN',
          cx: m.x,
          cy: m.y,
          r: 12.0,
        });
      }
    }
  }

  // COM_MARKER: crosshair + circle at COM
  const comX = Number.isFinite(analysis.com.x) ? analysis.com.x : 0;
  const comY = Number.isFinite(analysis.com.y) ? analysis.com.y : 0;
  entities.push(
    {
      type: 'LINE',
      layer: 'COM_MARKER',
      x1: comX - 6,
      y1: comY,
      x2: comX + 6,
      y2: comY,
    },
    {
      type: 'LINE',
      layer: 'COM_MARKER',
      x1: comX,
      y1: comY - 6,
      x2: comX,
      y2: comY + 6,
    },
    {
      type: 'CIRCLE',
      layer: 'COM_MARKER',
      cx: comX,
      cy: comY,
      r: 3.0,
    }
  );

  // COMP_REF: rotated 1:1 mm reference footprints for custom & chassis components
  for (const comp of project.components) {
    if (comp.category === 'motor') continue;
    if (
      !Number.isFinite(comp.x) ||
      !Number.isFinite(comp.y) ||
      !Number.isFinite(comp.widthMm) ||
      !Number.isFinite(comp.lengthMm) ||
      comp.widthMm <= EPSILON ||
      comp.lengthMm <= EPSILON
    ) {
      continue;
    }
    const hw = comp.widthMm / 2;
    const hl = comp.lengthMm / 2;
    const rotDeg = Number.isFinite(comp.rotationDeg) ? comp.rotationDeg : 0;
    const rad = (-rotDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const corners = [
      { x: -hw, y: -hl },
      { x: hw, y: -hl },
      { x: hw, y: hl },
      { x: -hw, y: hl },
    ].map((c) => ({
      x: comp.x + c.x * cos - c.y * sin,
      y: comp.y + c.x * sin + c.y * cos,
    }));
    entities.push({
      type: 'POLYLINE',
      layer: 'COMP_REF',
      points: corners,
      closed: true,
    });
  }

  return entities;
}

/**
 * Generates an ASCII AutoCAD R12 (AC1009) DXF string in 1:1 millimeter units
 * for maximum cross-importer reliability (SolidWorks, AutoCAD, Onshape, LibreCAD, QCAD).
 */
export function buildBaseplateDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot
): string {
  const entities = collectProjectDxfEntities(project, analysis, false);
  return buildDxfR12(entities);
}

/**
 * Generates a full frame/assembly AutoCAD R12 (AC1009) DXF string (baseplate + arm geometry)
 * routed through the same unified `buildDxfR12` serializer.
 */
export function buildFrameDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot
): string {
  const entities = collectProjectDxfEntities(project, analysis, true);
  return buildDxfR12(entities);
}

/**
 * Pre-download gate: sanitizes filename, runs `validateDxf`, and blocks download
 * if validation fails, returning the exact failure reason.
 */
export function downloadValidatedDxf(
  dxfText: string,
  filename: string
): DxfExportResult {
  const validation = validateDxf(dxfText);
  if (!validation.valid) {
    return {
      ok: false,
      error: `DXF export blocked: ${validation.errors.join('; ')}`,
    };
  }
  const safeFilename = sanitizeDxfFilename(filename);
  const blob = new Blob([dxfText], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFilename;
  a.click();
  URL.revokeObjectURL(url);
  return { ok: true, filename: safeFilename };
}

export function exportBaseplateDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  filename = 'aerogrid-baseplate.dxf'
): DxfExportResult {
  try {
    const dxf = buildBaseplateDxf(project, analysis);
    return downloadValidatedDxf(dxf, filename);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'DXF export failed',
    };
  }
}

export function exportFrameDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  filename?: string
): DxfExportResult {
  try {
    const dxf = buildFrameDxf(project, analysis);
    const targetName = filename ?? `${project.name || 'aerogrid-frame'}`;
    return downloadValidatedDxf(dxf, targetName);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'DXF export failed',
    };
  }
}
