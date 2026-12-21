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
      type: 'LWPOLYLINE';
      layer: string;
      points: Point2D[];
      closed: boolean;
    };

export interface DxfLayerSpec {
  name: string;
  color: number;
}

export interface DxfValidationResult {
  valid: boolean;
  errors: string[];
  entityCount: number;
}

const DEFAULT_LAYERS: DxfLayerSpec[] = [
  { name: '0', color: 7 },
  { name: 'OUTLINE', color: 7 },
  { name: 'ARM_AXES', color: 7 },
  { name: 'ARM_GEOMETRY', color: 7 },
  { name: 'MOUNT_HOLES', color: 7 },
  { name: 'COM_MARKER', color: 7 },
  { name: 'COMP_REF', color: 7 },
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
 * Sanitizes a DXF layer name to be ASCII-safe and compliant with AutoCAD table naming rules.
 */
export function sanitizeLayerName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 31) : '0';
}

/**
 * Sanitizes an exported DXF filename: strips invalid characters, prevents double `.dxf`
 * extensions, and guarantees an ASCII-safe `<name>.dxf` filename.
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

/**
 * Validates a generated ASCII AC1015 DXF string before returning or downloading.
 */
export function validateDxf(dxf: string): DxfValidationResult {
  const errors: string[] = [];

  if (!dxf || typeof dxf !== 'string') {
    return { valid: false, errors: ['DXF content is empty'], entityCount: 0 };
  }

  const normalized = dxf.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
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

  const pairs: Array<{ code: string; value: string }> = [];
  for (let i = 0; i < rawLines.length; i += 2) {
    const code = rawLines[i].trim();
    const value = rawLines[i + 1];
    if (/^(NaN|Infinity|-Infinity|undefined|null)$/i.test(value.trim())) {
      errors.push(`Invalid token "${value.trim()}" at line ${i + 2}`);
    }
    pairs.push({ code, value });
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
  let inLwPolyline = false;
  let lwDeclaredVerts = 0;
  let lwXCount = 0;
  let lwYCount = 0;
  let lwClosed = false;

  const flushLwPolyline = () => {
    if (!inLwPolyline) return;
    const minVerts = lwClosed ? 3 : 2;
    if (lwDeclaredVerts < minVerts) {
      errors.push(
        `LWPOLYLINE has too few vertices (${lwDeclaredVerts} < ${minVerts})`
      );
    }
    if (lwXCount !== lwDeclaredVerts || lwYCount !== lwDeclaredVerts) {
      errors.push(
        `LWPOLYLINE vertex count mismatch: declared=${lwDeclaredVerts}, x=${lwXCount}, y=${lwYCount}`
      );
    }
    inLwPolyline = false;
    lwDeclaredVerts = 0;
    lwXCount = 0;
    lwYCount = 0;
    lwClosed = false;
  };

  const coordCodes = new Set(['10', '20', '30', '11', '21', '31', '40']);

  for (let i = 0; i < pairs.length; i++) {
    const { code, value } = pairs[i];
    const trimmed = value.trim();

    if (code === '0') {
      flushLwPolyline();

      if (trimmed === 'SECTION') {
        sectionDepth++;
        if (sectionDepth > 1) {
          errors.push('Nested SECTION encountered without ENDSEC');
        }
        const next = pairs[i + 1];
        if (next && next.code === '2') {
          currentSection = next.value.trim();
          seenSections.add(currentSection);
        } else {
          errors.push('SECTION missing group code 2 section name');
        }
      } else if (trimmed === 'ENDSEC') {
        if (sectionDepth <= 0) {
          errors.push('Unmatched ENDSEC encountered');
        } else {
          sectionDepth--;
        }
        currentSection = null;
      } else if (trimmed === 'TABLE') {
        tableDepth++;
      } else if (trimmed === 'ENDTAB') {
        if (tableDepth <= 0) {
          errors.push('Unmatched ENDTAB encountered');
        } else {
          tableDepth--;
        }
      } else if (currentSection === 'ENTITIES' && trimmed !== 'EOF') {
        entityCount++;
        if (trimmed === 'LWPOLYLINE') {
          inLwPolyline = true;
          lwDeclaredVerts = 0;
          lwXCount = 0;
          lwYCount = 0;
          lwClosed = false;
        }
      }
    } else if (currentSection === 'ENTITIES') {
      if (coordCodes.has(code)) {
        const num = Number(trimmed);
        if (!Number.isFinite(num)) {
          errors.push(`Non-finite coordinate at group code ${code}: "${trimmed}"`);
        }
      }
      if (inLwPolyline) {
        if (code === '90') {
          lwDeclaredVerts = Number.parseInt(trimmed, 10);
        } else if (code === '70') {
          lwClosed = (Number.parseInt(trimmed, 10) & 1) === 1;
        } else if (code === '10') {
          lwXCount++;
        } else if (code === '20') {
          lwYCount++;
        }
      }
    }
  }

  flushLwPolyline();

  if (sectionDepth !== 0) {
    errors.push(`Unbalanced SECTION/ENDSEC (depth=${sectionDepth})`);
  }
  if (tableDepth !== 0) {
    errors.push(`Unbalanced TABLE/ENDTAB (depth=${tableDepth})`);
  }
  for (const required of ['HEADER', 'CLASSES', 'TABLES', 'BLOCKS', 'ENTITIES']) {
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
 * Unified, validated AC1015 (AutoCAD 2000) DXF serializer.
 * Emits complete HEADER ($ACADVER, $DWGCODEPAGE, $INSUNITS, $MEASUREMENT, $HANDSEED),
 * CLASSES, TABLES (VPORT, LTYPE, LAYER, STYLE, VIEW, UCS, APPID, DIMSTYLE, BLOCK_RECORD),
 * BLOCKS (*Model_Space, *Paper_Space), ENTITIES (with handles, 330 owners, 100 subclasses),
 * OBJECTS, and terminating EOF with CRLF line endings.
 */
export function buildDxfDocument(
  entities: DxfEntity[],
  layers: DxfLayerSpec[] = DEFAULT_LAYERS
): string {
  // Reserve fixed handles 1..2F for tables, blocks, and root objects; entities start at 0x100.
  let nextHandle = 0x100;
  const allocHandle = (): string => {
    const h = nextHandle.toString(16).toUpperCase();
    nextHandle++;
    return h;
  };

  // Deduplicate and sanitize layers, ensuring layer '0' is always present
  const layerMap = new Map<string, DxfLayerSpec>();
  layerMap.set('0', { name: '0', color: 7 });
  for (const l of layers) {
    const safeName = sanitizeLayerName(l.name);
    if (!layerMap.has(safeName)) {
      layerMap.set(safeName, {
        name: safeName,
        color: Number.isFinite(l.color) && l.color > 0 ? Math.round(l.color) : 7,
      });
    }
  }
  for (const ent of entities) {
    const safeLayer = sanitizeLayerName(ent.layer);
    if (!layerMap.has(safeLayer)) {
      layerMap.set(safeLayer, { name: safeLayer, color: 7 });
    }
  }
  const resolvedLayers = Array.from(layerMap.values());

  // Pre-build entity lines so we know final $HANDSEED before writing HEADER
  const entityLines: string[] = [];
  const modelSpaceBlockRecordHandle = '1F';

  for (const ent of entities) {
    const layer = sanitizeLayerName(ent.layer);
    if (ent.type === 'LINE') {
      if (
        !Number.isFinite(ent.x1) ||
        !Number.isFinite(ent.y1) ||
        !Number.isFinite(ent.x2) ||
        !Number.isFinite(ent.y2) ||
        Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1) <= EPSILON
      ) {
        continue;
      }
      entityLines.push(
        '0',
        'LINE',
        '5',
        allocHandle(),
        '330',
        modelSpaceBlockRecordHandle,
        '100',
        'AcDbEntity',
        '8',
        layer,
        '100',
        'AcDbLine',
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
      if (
        !Number.isFinite(ent.cx) ||
        !Number.isFinite(ent.cy) ||
        !Number.isFinite(ent.r) ||
        ent.r <= EPSILON
      ) {
        continue;
      }
      entityLines.push(
        '0',
        'CIRCLE',
        '5',
        allocHandle(),
        '330',
        modelSpaceBlockRecordHandle,
        '100',
        'AcDbEntity',
        '8',
        layer,
        '100',
        'AcDbCircle',
        '10',
        fmt(ent.cx),
        '20',
        fmt(ent.cy),
        '30',
        '0.0',
        '40',
        fmt(ent.r)
      );
    } else if (ent.type === 'LWPOLYLINE') {
      const pts = cleanPolylinePoints(ent.points, ent.closed);
      const minVerts = ent.closed ? 3 : 2;
      if (pts.length < minVerts) continue;
      entityLines.push(
        '0',
        'LWPOLYLINE',
        '5',
        allocHandle(),
        '330',
        modelSpaceBlockRecordHandle,
        '100',
        'AcDbEntity',
        '8',
        layer,
        '100',
        'AcDbPolyline',
        '90',
        `${pts.length}`,
        '70',
        ent.closed ? '1' : '0',
        '43',
        '0.0'
      );
      for (const pt of pts) {
        entityLines.push('10', fmt(pt.x), '20', fmt(pt.y));
      }
    }
  }

  // Allocate layer handles starting at 0x30..0xFF (or via allocHandle after entities)
  const layerHandles = resolvedLayers.map(() => allocHandle());
  const handseed = allocHandle();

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
    'AC1015',
    '9',
    '$DWGCODEPAGE',
    '3',
    'ANSI_1252',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '9',
    '$MEASUREMENT',
    '70',
    '1',
    '9',
    '$HANDSEED',
    '5',
    handseed,
    '0',
    'ENDSEC'
  );

  // 2. CLASSES
  lines.push('0', 'SECTION', '2', 'CLASSES', '0', 'ENDSEC');

  // 3. TABLES
  lines.push('0', 'SECTION', '2', 'TABLES');

  // VPORT
  lines.push('0', 'TABLE', '2', 'VPORT', '5', '8', '330', '0', '100', 'AcDbSymbolTable', '70', '0', '0', 'ENDTAB');

  // LTYPE
  lines.push(
    '0',
    'TABLE',
    '2',
    'LTYPE',
    '5',
    '5',
    '330',
    '0',
    '100',
    'AcDbSymbolTable',
    '70',
    '3',
    '0',
    'LTYPE',
    '5',
    '14',
    '330',
    '5',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbLinetypeTableRecord',
    '2',
    'BYBLOCK',
    '70',
    '0',
    '3',
    '',
    '72',
    '65',
    '73',
    '0',
    '40',
    '0.0',
    '0',
    'LTYPE',
    '5',
    '15',
    '330',
    '5',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbLinetypeTableRecord',
    '2',
    'BYLAYER',
    '70',
    '0',
    '3',
    '',
    '72',
    '65',
    '73',
    '0',
    '40',
    '0.0',
    '0',
    'LTYPE',
    '5',
    '16',
    '330',
    '5',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbLinetypeTableRecord',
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
  lines.push(
    '0',
    'TABLE',
    '2',
    'LAYER',
    '5',
    '2',
    '330',
    '0',
    '100',
    'AcDbSymbolTable',
    '70',
    `${resolvedLayers.length}`
  );
  resolvedLayers.forEach((l, idx) => {
    lines.push(
      '0',
      'LAYER',
      '5',
      layerHandles[idx],
      '330',
      '2',
      '100',
      'AcDbSymbolTableRecord',
      '100',
      'AcDbLayerTableRecord',
      '2',
      l.name,
      '70',
      '0',
      '62',
      `${l.color}`,
      '6',
      'CONTINUOUS'
    );
  });
  lines.push('0', 'ENDTAB');

  // STYLE
  lines.push(
    '0',
    'TABLE',
    '2',
    'STYLE',
    '5',
    '3',
    '330',
    '0',
    '100',
    'AcDbSymbolTable',
    '70',
    '1',
    '0',
    'STYLE',
    '5',
    '11',
    '330',
    '3',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbTextStyleTableRecord',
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

  // VIEW
  lines.push('0', 'TABLE', '2', 'VIEW', '5', '6', '330', '0', '100', 'AcDbSymbolTable', '70', '0', '0', 'ENDTAB');

  // UCS
  lines.push('0', 'TABLE', '2', 'UCS', '5', '7', '330', '0', '100', 'AcDbSymbolTable', '70', '0', '0', 'ENDTAB');

  // APPID
  lines.push(
    '0',
    'TABLE',
    '2',
    'APPID',
    '5',
    '9',
    '330',
    '0',
    '100',
    'AcDbSymbolTable',
    '70',
    '1',
    '0',
    'APPID',
    '5',
    '12',
    '330',
    '9',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbRegAppTableRecord',
    '2',
    'ACAD',
    '70',
    '0',
    '0',
    'ENDTAB'
  );

  // DIMSTYLE
  lines.push(
    '0',
    'TABLE',
    '2',
    'DIMSTYLE',
    '5',
    'A',
    '330',
    '0',
    '100',
    'AcDbSymbolTable',
    '70',
    '1',
    '100',
    'AcDbDimStyleTable',
    '71',
    '1',
    '0',
    'DIMSTYLE',
    '105',
    '27',
    '330',
    'A',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbDimStyleTableRecord',
    '2',
    'STANDARD',
    '70',
    '0',
    '0',
    'ENDTAB'
  );

  // BLOCK_RECORD
  lines.push(
    '0',
    'TABLE',
    '2',
    'BLOCK_RECORD',
    '5',
    '1',
    '330',
    '0',
    '100',
    'AcDbSymbolTable',
    '70',
    '2',
    '0',
    'BLOCK_RECORD',
    '5',
    modelSpaceBlockRecordHandle,
    '330',
    '1',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbBlockTableRecord',
    '2',
    '*Model_Space',
    '0',
    'BLOCK_RECORD',
    '5',
    '1B',
    '330',
    '1',
    '100',
    'AcDbSymbolTableRecord',
    '100',
    'AcDbBlockTableRecord',
    '2',
    '*Paper_Space',
    '0',
    'ENDTAB',
    '0',
    'ENDSEC'
  );

  // 4. BLOCKS
  lines.push(
    '0',
    'SECTION',
    '2',
    'BLOCKS',
    '0',
    'BLOCK',
    '5',
    '20',
    '330',
    modelSpaceBlockRecordHandle,
    '100',
    'AcDbEntity',
    '8',
    '0',
    '100',
    'AcDbBlockBegin',
    '2',
    '*Model_Space',
    '70',
    '0',
    '10',
    '0.0',
    '20',
    '0.0',
    '30',
    '0.0',
    '3',
    '*Model_Space',
    '1',
    '',
    '0',
    'ENDBLK',
    '5',
    '21',
    '330',
    modelSpaceBlockRecordHandle,
    '100',
    'AcDbEntity',
    '8',
    '0',
    '100',
    'AcDbBlockEnd',
    '0',
    'BLOCK',
    '5',
    '1C',
    '330',
    '1B',
    '100',
    'AcDbEntity',
    '8',
    '0',
    '100',
    'AcDbBlockBegin',
    '2',
    '*Paper_Space',
    '70',
    '0',
    '10',
    '0.0',
    '20',
    '0.0',
    '30',
    '0.0',
    '3',
    '*Paper_Space',
    '1',
    '',
    '0',
    'ENDBLK',
    '5',
    '1D',
    '330',
    '1B',
    '100',
    'AcDbEntity',
    '8',
    '0',
    '100',
    'AcDbBlockEnd',
    '0',
    'ENDSEC'
  );

  // 5. ENTITIES
  lines.push('0', 'SECTION', '2', 'ENTITIES', ...entityLines, '0', 'ENDSEC');

  // 6. OBJECTS
  lines.push(
    '0',
    'SECTION',
    '2',
    'OBJECTS',
    '0',
    'DICTIONARY',
    '5',
    'C',
    '330',
    '0',
    '100',
    'AcDbDictionary',
    '281',
    '1',
    '3',
    'ACAD_GROUP',
    '350',
    'D',
    '0',
    'DICTIONARY',
    '5',
    'D',
    '330',
    'C',
    '100',
    'AcDbDictionary',
    '281',
    '1',
    '0',
    'ENDSEC'
  );

  // 7. EOF
  lines.push('0', 'EOF');

  const dxf = lines.join('\r\n') + '\r\n';
  const validation = validateDxf(dxf);
  if (!validation.valid) {
    throw new Error(`DXF validation failed: ${validation.errors.join('; ')}`);
  }
  return dxf;
}

function collectBaseplateEntities(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  includeArmOutlines: boolean
): DxfEntity[] {
  const entities: DxfEntity[] = [];

  const verts = project.chassis?.vertices ?? [];
  if (verts.length >= 3) {
    entities.push({
      type: 'LWPOLYLINE',
      layer: 'OUTLINE',
      points: verts,
      closed: true,
    });
  }

  for (const hole of project.chassis?.holes ?? []) {
    if (hole.length < 3) continue;
    entities.push({
      type: 'LWPOLYLINE',
      layer: 'OUTLINE',
      points: hole,
      closed: true,
    });
  }

  // ARM_AXES: lines from origin/start to motor + tick at hubExitPoint (+ optional arm tube/beam outline)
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
            type: 'LWPOLYLINE',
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
      type: 'LWPOLYLINE',
      layer: 'COMP_REF',
      points: corners,
      closed: true,
    });
  }

  return entities;
}

/**
 * Generates an ASCII AutoCAD R2000 (AC1015) DXF string in 1:1 millimeter units ($INSUNITS = 4)
 * for direct import into Onshape, SolidWorks, AutoCAD, or other parametric CAD tools.
 */
export function buildBaseplateDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot
): string {
  const entities = collectBaseplateEntities(project, analysis, false);
  return buildDxfDocument(entities);
}

/**
 * Generates a full frame/assembly AC1015 DXF string (baseplate + arm geometry outlines)
 * routed through the same unified, validated DXF builder.
 */
export function buildFrameDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot
): string {
  const entities = collectBaseplateEntities(project, analysis, true);
  return buildDxfDocument(entities);
}

function triggerDxfDownload(dxf: string, filename: string): void {
  const validation = validateDxf(dxf);
  if (!validation.valid) {
    throw new Error(`Refusing to export invalid DXF: ${validation.errors.join('; ')}`);
  }
  const blob = new Blob([dxf], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeDxfFilename(filename);
  a.click();
  URL.revokeObjectURL(url);
}

export function exportBaseplateDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  filename = 'aerogrid-baseplate.dxf'
): void {
  const dxf = buildBaseplateDxf(project, analysis);
  triggerDxfDownload(dxf, filename);
}

export function exportFrameDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  filename?: string
): void {
  const dxf = buildFrameDxf(project, analysis);
  const targetName =
    filename ?? `${project.name || 'aerogrid-frame'}`;
  triggerDxfDownload(dxf, targetName);
}
