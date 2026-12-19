import * as polygonClipping from 'polygon-clipping';
import {
  ChassisBoolMode,
  ChassisPlateSpec,
  ChassisPreset,
  DroneComponent,
  MaterialId,
  MaterialSpec,
  Point2D,
} from './types';

const pc =
  (polygonClipping as unknown as { default?: typeof polygonClipping }).default ??
  polygonClipping;

export interface ChassisParams {
  widthMm?: number;
  lengthMm?: number;
  radiusMm?: number;
  chamferMm?: number;
  frontWidthMm?: number;
  midWidthMm?: number;
  rearWidthMm?: number;
  frontYMm?: number;
  midYMm?: number;
  rearYMm?: number;
}

export function generateChassisVertices(
  preset: ChassisPreset,
  params: ChassisParams = {}
): Point2D[] {
  if (preset === 'rect') {
    const hw = Math.max(10, (params.widthMm ?? 90) / 2);
    const hl = Math.max(10, (params.lengthMm ?? 120) / 2);
    return [
      { x: -hw, y: -hl },
      { x: hw, y: -hl },
      { x: hw, y: hl },
      { x: -hw, y: hl },
    ];
  }

  if (preset === 'hex_reg') {
    const r = Math.max(15, params.radiusMm ?? 65);
    const verts: Point2D[] = [];
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      verts.push({
        x: Math.round(r * Math.cos(angle) * 10) / 10,
        y: Math.round(r * Math.sin(angle) * 10) / 10,
      });
    }
    return verts;
  }

  if (preset === 'hex_asym') {
    const fw = Math.max(10, (params.frontWidthMm ?? 80) / 2);
    const mw = Math.max(10, (params.midWidthMm ?? 100) / 2);
    const rw = Math.max(10, (params.rearWidthMm ?? 56) / 2);
    const fy = params.frontYMm ?? 65;
    const my = params.midYMm ?? 10;
    const ry = params.rearYMm ?? -70;
    return [
      { x: -rw, y: ry },
      { x: rw, y: ry },
      { x: mw, y: my },
      { x: fw, y: fy },
      { x: -fw, y: fy },
      { x: -mw, y: my },
    ];
  }

  if (preset === 'octagon') {
    const hw = Math.max(15, (params.widthMm ?? 110) / 2);
    const hl = Math.max(15, (params.lengthMm ?? 130) / 2);
    const c = Math.max(2, Math.min(hw - 2, hl - 2, params.chamferMm ?? 24));
    return [
      { x: -hw + c, y: -hl },
      { x: hw - c, y: -hl },
      { x: hw, y: -hl + c },
      { x: hw, y: hl - c },
      { x: hw - c, y: hl },
      { x: -hw + c, y: hl },
      { x: -hw, y: hl - c },
      { x: -hw, y: -hl + c },
    ];
  }

  return [
    { x: -45, y: -55 },
    { x: 45, y: -55 },
    { x: 45, y: 55 },
    { x: -45, y: 55 },
  ];
}

function orient2d(a: Point2D, b: Point2D, c: Point2D): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsProperlyIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const o1 = orient2d(a, b, c);
  const o2 = orient2d(a, b, d);
  const o3 = orient2d(c, d, a);
  const o4 = orient2d(c, d, b);
  return o1 * o2 < -1e-9 && o3 * o4 < -1e-9;
}

export function detectSelfIntersection(vertices: Point2D[]): boolean {
  const n = vertices.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = vertices[j];
      const d = vertices[(j + 1) % n];
      if (segmentsProperlyIntersect(a, b, c, d)) {
        return true;
      }
    }
  }
  return false;
}

export interface PolygonProps {
  areaMm2: number;
  perimeterMm: number;
  centroid: Point2D;
  ccwVertices: Point2D[];
  isSelfIntersecting: boolean;
}

export function computePolygonProps(vertices: Point2D[]): PolygonProps {
  const n = vertices.length;
  if (n < 3) {
    return {
      areaMm2: 0,
      perimeterMm: 0,
      centroid: { x: 0, y: 0 },
      ccwVertices: [...vertices],
      isSelfIntersecting: false,
    };
  }

  let signedArea2 = 0;
  let cxAcc = 0;
  let cyAcc = 0;
  let perimeterMm = 0;

  for (let i = 0; i < n; i++) {
    const p0 = vertices[i];
    const p1 = vertices[(i + 1) % n];
    const cross = p0.x * p1.y - p1.x * p0.y;
    signedArea2 += cross;
    cxAcc += (p0.x + p1.x) * cross;
    cyAcc += (p0.y + p1.y) * cross;
    perimeterMm += Math.hypot(p1.x - p0.x, p1.y - p0.y);
  }

  const areaMm2 = Math.abs(signedArea2) / 2;
  const centroid =
    Math.abs(signedArea2) > 1e-6
      ? { x: cxAcc / (3 * signedArea2), y: cyAcc / (3 * signedArea2) }
      : { x: 0, y: 0 };

  const ccwVertices = signedArea2 < 0 ? [...vertices].reverse() : [...vertices];
  const isSelfIntersecting = detectSelfIntersection(vertices);

  return {
    areaMm2,
    perimeterMm,
    centroid,
    ccwVertices,
    isSelfIntersecting,
  };
}

export function computeChassisMassAndCentroid(
  chassis: ChassisPlateSpec,
  materials: Record<MaterialId, MaterialSpec>
): {
  areaMm2: number;
  perimeterMm: number;
  plateMassG: number;
  totalHubMassG: number;
  centroid: { x: number; y: number; z: number };
  isSelfIntersecting: boolean;
} {
  const poly = computePolygonProps(chassis.vertices);
  const holes = chassis.holes ?? [];

  let holeAreaSum = 0;
  let holeCxMoment = 0;
  let holeCyMoment = 0;
  let holePerimSum = 0;

  for (const h of holes) {
    if (h.length < 3) continue;
    const hp = computePolygonProps(h);
    holeAreaSum += hp.areaMm2;
    holeCxMoment += hp.areaMm2 * hp.centroid.x;
    holeCyMoment += hp.areaMm2 * hp.centroid.y;
    holePerimSum += hp.perimeterMm;
  }

  const netAreaMm2 = Math.max(0, poly.areaMm2 - holeAreaSum);
  const netCentroid =
    netAreaMm2 > 1e-6
      ? {
          x: (poly.areaMm2 * poly.centroid.x - holeCxMoment) / netAreaMm2,
          y: (poly.areaMm2 * poly.centroid.y - holeCyMoment) / netAreaMm2,
        }
      : poly.centroid;

  const mat = materials[chassis.materialId] ?? materials.PETG;
  const thickness = Math.max(0.5, chassis.thicknessMm);
  const infill = Math.max(0.1, Math.min(1.0, chassis.infillFactor));
  const plates = chassis.plateCount === 2 ? 2 : 1;

  const volumeCm3 = (netAreaMm2 * thickness * plates * infill) / 1000;
  const plateMassG = volumeCm3 * mat.densityGPerCm3;
  const totalHubMassG =
    plateMassG + (plates === 2 ? Math.max(0, chassis.standoffMassG) : 0);

  const zMid =
    plates === 2
      ? chassis.zBottomMm + thickness + chassis.deckGapMm / 2
      : chassis.zBottomMm + thickness / 2;

  return {
    areaMm2: netAreaMm2,
    perimeterMm: poly.perimeterMm + holePerimSum,
    plateMassG,
    totalHubMassG,
    centroid: { x: netCentroid.x, y: netCentroid.y, z: zMid },
    isSelfIntersecting: poly.isSelfIntersecting,
  };
}

/**
 * Finds the outermost intersection point where the segment from `origin` to `target`
 * exits the polygon boundary, returning the exit point and unsupported cantilever length L_eff.
 */
export function intersectRayWithPolygon(
  origin: Point2D,
  target: Point2D,
  vertices: Point2D[]
): { hubExitPoint: Point2D; unsupportedLengthMm: number } {
  const totalLen = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (vertices.length < 3 || totalLen < 1e-6) {
    return { hubExitPoint: { ...origin }, unsupportedLengthMm: totalLen };
  }

  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  let maxT = 0;
  let hit = false;

  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const sx = b.x - a.x;
    const sy = b.y - a.y;

    const denom = dx * sy - dy * sx;
    if (Math.abs(denom) < 1e-9) continue;

    const qpx = a.x - origin.x;
    const qpy = a.y - origin.y;

    const t = (qpx * sy - qpy * sx) / denom;
    const u = (qpx * dy - qpy * dx) / denom;

    if (t >= 0 && t <= 1 && u >= -1e-6 && u <= 1 + 1e-6) {
      if (t > maxT) {
        maxT = t;
        hit = true;
      }
    }
  }

  if (!hit) {
    return { hubExitPoint: { ...origin }, unsupportedLengthMm: totalLen };
  }

  const hubExitPoint = {
    x: origin.x + maxT * dx,
    y: origin.y + maxT * dy,
  };
  const unsupportedLengthMm = Math.hypot(target.x - hubExitPoint.x, target.y - hubExitPoint.y);

  return { hubExitPoint, unsupportedLengthMm };
}

export function isPointInPolygon(pt: Point2D, vertices: Point2D[]): boolean {
  const n = vertices.length;
  if (n < 3) return false;

  // Include boundary points with a small tolerance
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lenSq = abx * abx + aby * aby;
    if (lenSq > 0) {
      const t = Math.max(0, Math.min(1, ((pt.x - a.x) * abx + (pt.y - a.y) * aby) / lenSq));
      const px = a.x + t * abx;
      const py = a.y + t * aby;
      if (Math.hypot(pt.x - px, pt.y - py) < 1e-3) {
        return true;
      }
    }
  }

  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function detectComponentOverhangs(
  components: DroneComponent[],
  vertices: Point2D[]
): string[] {
  if (vertices.length < 3) return [];
  const overhangIds: string[] = [];

  for (const comp of components) {
    if (
      comp.category === 'motor' ||
      comp.allowOverhang === true ||
      (comp.category === 'servo' && comp.allowOverhang !== false)
    ) {
      continue;
    }

    const hw = comp.widthMm / 2;
    const hl = comp.lengthMm / 2;
    // Screen/canvas rotationDeg rotates clockwise in screen space => -rotationDeg in math XY
    const rad = (-comp.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const localCorners: Point2D[] = [
      { x: -hw, y: -hl },
      { x: hw, y: -hl },
      { x: hw, y: hl },
      { x: -hw, y: hl },
    ];

    let overhangs = false;
    for (const lc of localCorners) {
      const wx = comp.x + lc.x * cos - lc.y * sin;
      const wy = comp.y + lc.x * sin + lc.y * cos;
      if (!isPointInPolygon({ x: wx, y: wy }, vertices)) {
        overhangs = true;
        break;
      }
    }
    if (overhangs) {
      overhangIds.push(comp.id);
    }
  }

  return overhangIds;
}

export function createDefaultChassisSpec(): ChassisPlateSpec {
  return {
    preset: 'hex_reg',
    vertices: generateChassisVertices('hex_reg', { radiusMm: 65 }),
    holes: [],
    symmetryLockX: true,
    thicknessMm: 3.0,
    plateCount: 1,
    deckGapMm: 22,
    zBottomMm: 32,
    materialId: 'PETG',
    infillFactor: 0.55,
    standoffMassG: 0,
    params: { radiusMm: 65 },
  };
}

/**
 * Builds a CCW 4-point rectangle polygon in world mm. Rejects width or height < 2 mm.
 */
export function buildRectPoly(
  x1: number,
  y1: number,
  x2: number,
  y2: number
): Point2D[] {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  if (maxX - minX < 2 || maxY - minY < 2) return [];
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ];
}

/**
 * Builds a CCW ellipse/circle polygon in world mm. Rejects rx or ry < 2 mm.
 */
export function buildEllipsePoly(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  segments = 32
): Point2D[] {
  const arx = Math.abs(rx);
  const ary = Math.abs(ry);
  if (arx < 2 || ary < 2) return [];
  const count = Math.max(8, segments);
  const pts: Point2D[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i * 2 * Math.PI) / count;
    pts.push({
      x: Math.round((cx + arx * Math.cos(a)) * 100) / 100,
      y: Math.round((cy + ary * Math.sin(a)) * 100) / 100,
    });
  }
  return pts;
}

/**
 * Strips duplicate endpoints, micro-edges (< minDistMm), and collinear vertices (< collinearEpsDeg).
 */
export function simplifyPolygonRing(
  pts: Point2D[],
  minDistMm = 0.5,
  collinearEpsDeg = 0.5
): Point2D[] {
  if (pts.length < 3) return [...pts];

  // Strip closing duplicate if present
  let ring = [...pts];
  if (
    ring.length > 1 &&
    Math.hypot(ring[0].x - ring[ring.length - 1].x, ring[0].y - ring[ring.length - 1].y) <
      1e-4
  ) {
    ring.pop();
  }

  // Filter micro-edges
  const deduped: Point2D[] = [];
  for (const p of ring) {
    if (
      deduped.length === 0 ||
      Math.hypot(p.x - deduped[deduped.length - 1].x, p.y - deduped[deduped.length - 1].y) >=
        minDistMm
    ) {
      deduped.push(p);
    }
  }
  if (
    deduped.length > 2 &&
    Math.hypot(
      deduped[0].x - deduped[deduped.length - 1].x,
      deduped[0].y - deduped[deduped.length - 1].y
    ) < minDistMm
  ) {
    deduped.pop();
  }

  if (deduped.length <= 3) return deduped;

  // Remove redundant collinear vertices
  const sinThreshold = Math.sin((collinearEpsDeg * Math.PI) / 180);
  const cleaned: Point2D[] = [];
  const n = deduped.length;
  for (let i = 0; i < n; i++) {
    const prev = deduped[(i - 1 + n) % n];
    const curr = deduped[i];
    const next = deduped[(i + 1) % n];
    const ux = curr.x - prev.x;
    const uy = curr.y - prev.y;
    const vx = next.x - curr.x;
    const vy = next.y - curr.y;
    const lenU = Math.hypot(ux, uy);
    const lenV = Math.hypot(vx, vy);
    if (lenU < 1e-6 || lenV < 1e-6) continue;
    const crossSin = Math.abs(ux * vy - uy * vx) / (lenU * lenV);
    const dot = ux * vx + uy * vy;
    // Keep if angle is non-collinear (or a 180° reversal)
    if (crossSin > sinThreshold || dot < 0) {
      cleaned.push(curr);
    }
  }

  return cleaned.length >= 3 ? cleaned : deduped;
}

function toClosedRing(pts: Point2D[]): polygonClipping.Ring {
  if (pts.length === 0) return [];
  const ring: polygonClipping.Ring = pts.map((p) => [p.x, p.y]);
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-6) {
    ring.push([first[0], first[1]]);
  }
  return ring;
}

function fromClosedRing(ring: polygonClipping.Ring): Point2D[] {
  const pts = ring.map(([x, y]) => ({ x, y }));
  if (
    pts.length > 1 &&
    Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <
      1e-6
  ) {
    pts.pop();
  }
  return pts;
}

export type ChassisShapeOpResult =
  | { ok: true; vertices: Point2D[]; holes: Point2D[][] }
  | { ok: false; error: string };

/**
 * Applies a boolean shape operation (replace / add / cut) with optional X-mirroring
 * using polygon-clipping, returning a validated single connected outer loop + holes.
 */
export function applyChassisShapeOp(
  currentOuter: Point2D[],
  currentHoles: Point2D[][],
  rawShapePoly: Point2D[],
  mode: ChassisBoolMode,
  mirrorX: boolean
): ChassisShapeOpResult {
  if (rawShapePoly.length < 3) {
    return { ok: false, error: 'Shape must have at least 3 vertices' };
  }

  const shapeProps = computePolygonProps(rawShapePoly);
  if (shapeProps.areaMm2 < 1) {
    return { ok: false, error: 'Shape area is too small' };
  }

  const ccwShape = shapeProps.ccwVertices;
  const mirroredShape = mirrorX
    ? [...ccwShape].reverse().map((p) => ({ x: -p.x, y: p.y }))
    : null;

  const shapePoly: polygonClipping.Polygon = [toClosedRing(ccwShape)];
  const currentPoly: polygonClipping.Polygon = [
    toClosedRing(currentOuter),
    ...currentHoles.filter((h) => h.length >= 3).map(toClosedRing),
  ];

  let result: polygonClipping.MultiPolygon;

  if (mode === 'replace') {
    if (mirroredShape) {
      const mirrorPoly: polygonClipping.Polygon = [toClosedRing(mirroredShape)];
      result = pc.union(shapePoly, mirrorPoly);
    } else {
      result = [shapePoly];
    }
  } else if (mode === 'add') {
    let shapeGeom: polygonClipping.MultiPolygon = [shapePoly];
    if (mirroredShape) {
      const mirrorPoly: polygonClipping.Polygon = [toClosedRing(mirroredShape)];
      shapeGeom = pc.union(shapePoly, mirrorPoly);
    }
    result = pc.union(currentPoly, shapeGeom);
  } else {
    // mode === 'cut'
    result = pc.difference(currentPoly, shapePoly);
    if (mirroredShape && result.length > 0) {
      const mirrorPoly: polygonClipping.Polygon = [toClosedRing(mirroredShape)];
      result = pc.difference(result, mirrorPoly);
    }
  }

  if (result.length === 0) {
    return { ok: false, error: 'Operation removed entire baseplate' };
  }

  if (result.length > 1) {
    return {
      ok: false,
      error: 'Baseplate must stay one connected piece (cross X=0 or use +ADD/-CUT)',
    };
  }

  const rings = result[0];
  const outer = simplifyPolygonRing(fromClosedRing(rings[0]));
  if (outer.length < 3) {
    return { ok: false, error: 'Resulting baseplate is degenerate' };
  }

  const holes = rings
    .slice(1)
    .map((r) => simplifyPolygonRing(fromClosedRing(r)))
    .filter((h) => h.length >= 3);

  return { ok: true, vertices: outer, holes };
}
