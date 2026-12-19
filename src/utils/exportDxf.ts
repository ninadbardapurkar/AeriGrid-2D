import { AnalysisSnapshot, DroneProject } from '../engine/types';

function fmt(n: number): string {
  return Number.isFinite(n) ? n.toFixed(4) : '0.0000';
}

function dxfLine(
  layer: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): string[] {
  return [
    '0',
    'LINE',
    '8',
    layer,
    '10',
    fmt(x1),
    '20',
    fmt(y1),
    '30',
    '0.0',
    '11',
    fmt(x2),
    '21',
    fmt(y2),
    '31',
    '0.0',
  ];
}

function dxfCircle(layer: string, cx: number, cy: number, r: number): string[] {
  return [
    '0',
    'CIRCLE',
    '8',
    layer,
    '10',
    fmt(cx),
    '20',
    fmt(cy),
    '30',
    '0.0',
    '40',
    fmt(r),
  ];
}

/**
 * Generates an ASCII AutoCAD R2000 (AC1015) DXF string in 1:1 millimeter units ($INSUNITS = 4)
 * for direct import into Onshape or other parametric CAD tools.
 */
export function buildBaseplateDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot
): string {
  const lines: string[] = [];

  // HEADER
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
    '$INSUNITS',
    '70',
    '4',
    '9',
    '$MEASUREMENT',
    '70',
    '1',
    '0',
    'ENDSEC'
  );

  // TABLES -> LAYER
  const layers = [
    { name: 'OUTLINE', color: '7' },
    { name: 'ARM_AXES', color: '7' },
    { name: 'MOUNT_HOLES', color: '7' },
    { name: 'COM_MARKER', color: '7' },
    { name: 'COMP_REF', color: '7' },
  ];

  lines.push('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', `${layers.length}`);
  for (const l of layers) {
    lines.push(
      '0',
      'LAYER',
      '2',
      l.name,
      '70',
      '0',
      '62',
      l.color,
      '6',
      'CONTINUOUS'
    );
  }
  lines.push('0', 'ENDTAB', '0', 'ENDSEC');

  // ENTITIES
  lines.push('0', 'SECTION', '2', 'ENTITIES');

  const verts = project.chassis?.vertices ?? [];
  if (verts.length >= 3) {
    lines.push(
      '0',
      'LWPOLYLINE',
      '8',
      'OUTLINE',
      '90',
      `${verts.length}`,
      '70',
      '1'
    );
    for (const v of verts) {
      lines.push('10', fmt(v.x), '20', fmt(v.y));
    }
  }

  for (const hole of project.chassis?.holes ?? []) {
    if (hole.length < 3) continue;
    lines.push(
      '0',
      'LWPOLYLINE',
      '8',
      'OUTLINE',
      '90',
      `${hole.length}`,
      '70',
      '1'
    );
    for (const v of hole) {
      lines.push('10', fmt(v.x), '20', fmt(v.y));
    }
  }

  // ARM_AXES: lines from origin/start to motor + tick at hubExitPoint
  for (const arm of project.arms) {
    lines.push(...dxfLine('ARM_AXES', arm.startX, arm.startY, arm.endX, arm.endY));
    const armInfo = analysis.armAnalyses.find((a) => a.armId === arm.id);
    if (armInfo) {
      const dx = arm.endX - arm.startX;
      const dy = arm.endY - arm.startY;
      const len = Math.hypot(dx, dy);
      if (len > 1e-6) {
        const nx = (-dy / len) * 4;
        const ny = (dx / len) * 4;
        lines.push(
          ...dxfLine(
            'ARM_AXES',
            armInfo.hubExitPoint.x - nx,
            armInfo.hubExitPoint.y - ny,
            armInfo.hubExitPoint.x + nx,
            armInfo.hubExitPoint.y + ny
          )
        );
      }
    }
  }

  // MOUNT_HOLES: FC 30.5x30.5mm M3 holes (R = 1.6mm) + motor mount circles
  const fc = project.components.find((c) => c.category === 'fc');
  const fcX = fc?.x ?? 0;
  const fcY = fc?.y ?? 0;
  const halfHole = 30.5 / 2;
  const m3R = 1.6;
  const fcHoles = [
    { x: fcX - halfHole, y: fcY - halfHole },
    { x: fcX + halfHole, y: fcY - halfHole },
    { x: fcX + halfHole, y: fcY + halfHole },
    { x: fcX - halfHole, y: fcY + halfHole },
  ];
  for (const h of fcHoles) {
    lines.push(...dxfCircle('MOUNT_HOLES', h.x, h.y, m3R));
  }

  for (const m of project.components) {
    if (m.category === 'motor') {
      lines.push(...dxfCircle('MOUNT_HOLES', m.x, m.y, 4.0));
    }
  }

  // COM_MARKER: crosshair + circle at COM
  const comX = analysis.com.x;
  const comY = analysis.com.y;
  lines.push(...dxfLine('COM_MARKER', comX - 6, comY, comX + 6, comY));
  lines.push(...dxfLine('COM_MARKER', comX, comY - 6, comX, comY + 6));
  lines.push(...dxfCircle('COM_MARKER', comX, comY, 3.0));

  // COMP_REF: rotated 1:1 mm reference footprints for custom & chassis components
  for (const comp of project.components) {
    if (comp.category === 'motor') continue;
    const hw = comp.widthMm / 2;
    const hl = comp.lengthMm / 2;
    const rad = (-comp.rotationDeg * Math.PI) / 180;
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
    lines.push('0', 'LWPOLYLINE', '8', 'COMP_REF', '90', '4', '70', '1');
    for (const pt of corners) {
      lines.push('10', fmt(pt.x), '20', fmt(pt.y));
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n') + '\n';
}

export function exportBaseplateDxf(
  project: DroneProject,
  analysis: AnalysisSnapshot
): void {
  const dxf = buildBaseplateDxf(project, analysis);
  const blob = new Blob([dxf], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'aerogrid-baseplate.dxf';
  a.click();
  URL.revokeObjectURL(url);
}
