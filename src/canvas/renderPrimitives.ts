import {
  computeLeaderGeometry,
  resolveAnnotationAnchorMm,
} from '../engine/annotations';
import { stressUtilizationToHex } from '../engine/physics';
import {
  getEffectivePropAngleRad,
  getPropTipPositionsMm,
} from '../engine/propeller';
import {
  AnalysisSnapshot,
  ChassisDrawTool,
  DroneComponent,
  DroneProject,
  FrameArm,
  PartCategory,
} from '../engine/types';

let cachedSiteMonoFont: string | null = null;

/**
 * Dynamically extracts the active website monospace font family from CSS
 * so canvas callouts, inline <textarea> editors, and PNG exports match 1:1.
 */
export function getSiteMonoFontFamily(): string {
  if (cachedSiteMonoFont) return cachedSiteMonoFont;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  }
  const rootVar = getComputedStyle(document.documentElement)
    .getPropertyValue('--font-mono')
    .trim();
  if (rootVar) {
    cachedSiteMonoFont = rootVar;
    return cachedSiteMonoFont;
  }
  const probe = document.createElement('span');
  probe.className = 'font-mono';
  probe.style.position = 'absolute';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const computed = getComputedStyle(probe).fontFamily;
  document.body.removeChild(probe);
  cachedSiteMonoFont =
    computed || '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  return cachedSiteMonoFont;
}

const MONO_FONT = '600 10px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

/**
 * Snaps a coordinate to half-pixel boundary for crisp 1px strokes on canvas.
 */
export function snapPx(v: number): number {
  return Math.round(v) + 0.5;
}

/**
 * Resizes the canvas backing store to match its CSS display size * devicePixelRatio,
 * and applies the DPR scale transform to the 2D context.
 */
export function resizeCanvasToDisplaySize(
  canvas: HTMLCanvasElement,
  ctx?: CanvasRenderingContext2D | null
): { width: number; height: number; dpr: number } {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  const targetWidth = Math.round(width * dpr);
  const targetHeight = Math.round(height * dpr);

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
  }

  const context = ctx ?? canvas.getContext('2d');
  if (context) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  return { width, height, dpr };
}

/**
 * Creates a seamless 45-degree diagonal #000000 hatch pattern (1px stroke, 6px spacing).
 */
export function createStressHatchPattern(
  ctx: CanvasRenderingContext2D
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  const size = 6;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.strokeStyle = '#000000';
  tctx.lineWidth = 1;
  tctx.beginPath();
  // Seamless 45-deg lines: x + y = 0, size, 2*size
  tctx.moveTo(-1, 1);
  tctx.lineTo(1, -1);
  tctx.moveTo(-1, size + 1);
  tctx.lineTo(size + 1, -1);
  tctx.moveTo(size - 1, size + 1);
  tctx.lineTo(size + 1, size - 1);
  tctx.stroke();

  return ctx.createPattern(tile, 'repeat');
}

/**
 * Creates a seamless 45-degree / -45-degree cross-hatch pattern (1px stroke, 5px spacing).
 */
export function createClipHatchPattern(
  ctx: CanvasRenderingContext2D
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  const size = 5;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.strokeStyle = '#000000';
  tctx.lineWidth = 1;
  tctx.beginPath();
  // 45-deg lines: x + y = 0, size, 2*size
  tctx.moveTo(-1, 1);
  tctx.lineTo(1, -1);
  tctx.moveTo(-1, size + 1);
  tctx.lineTo(size + 1, -1);
  tctx.moveTo(size - 1, size + 1);
  tctx.lineTo(size + 1, size - 1);
  // -45-deg lines: x - y = -size, 0, size
  tctx.moveTo(-1, size - 1);
  tctx.lineTo(1, size + 1);
  tctx.moveTo(-1, -1);
  tctx.lineTo(size + 1, size + 1);
  tctx.moveTo(size - 1, -1);
  tctx.lineTo(size + 1, 1);
  tctx.stroke();

  return ctx.createPattern(tile, 'repeat');
}

/**
 * Draws an aerospace quartered black/white Center of Mass (COM) symbol centered at (px, py).
 */
export function drawComSymbol(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number
): void {
  const r = 8;
  ctx.save();
  ctx.translate(px, py);

  // White circle base
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Quartered black sectors (top-right and bottom-left)
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, -Math.PI / 2, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, Math.PI / 2, Math.PI);
  ctx.closePath();
  ctx.fill();

  // Crisp outer ring and crosshair
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r - 3, 0);
  ctx.lineTo(r + 3, 0);
  ctx.moveTo(0, -r - 3);
  ctx.lineTo(0, r + 3);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a hollow crosshair diamond Center of Thrust (COT) symbol centered at (px, py).
 */
export function drawCotSymbol(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number
): void {
  const r = 8;
  ctx.save();
  ctx.translate(px, py);

  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r, 0);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r - 3, 0);
  ctx.lineTo(r + 3, 0);
  ctx.moveTo(0, -r - 3);
  ctx.lineTo(0, r + 3);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws a solid #000000 pill with #FFFFFF JetBrains Mono text.
 * By default (x, y) is the center of the pill.
 */
export function drawInvertedPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  centered = true
): void {
  ctx.save();
  ctx.font = MONO_FONT;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const metrics = ctx.measureText(text);
  const padX = 5;
  const height = 16;
  const width = Math.ceil(metrics.width) + padX * 2;

  const rx = centered ? Math.round(x - width / 2) : Math.round(x);
  const ry = centered ? Math.round(y - height / 2) : Math.round(y);

  ctx.fillStyle = '#000000';
  ctx.fillRect(rx, ry, width, height);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, rx + padX, ry + height / 2 + 0.5);
  ctx.restore();
}

/**
 * Draws only the dashed vector line between COM and COT (Layer 5).
 */
export function drawComCotVector(
  ctx: CanvasRenderingContext2D,
  comPx: number,
  comPy: number,
  cotPx: number,
  cotPy: number,
  offsetMm: number
): void {
  const distPx = Math.hypot(cotPx - comPx, cotPy - comPy);
  if (distPx < 1 && offsetMm < 0.05) {
    return;
  }

  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(comPx, comPy);
  ctx.lineTo(cotPx, cotPy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Draws the Δ X.X mm COM-COT callout pill at least 38px away from the midpoint
 * (defaulting to the lower-right 45° quadrant when offset < 15 mm) with a crisp
 * 1px black leader line and a 2px dot at the vector midpoint (Layer 6).
 */
export function drawComCotCallout(
  ctx: CanvasRenderingContext2D,
  comPx: number,
  comPy: number,
  cotPx: number,
  cotPy: number,
  offsetMm: number
): void {
  const dx = cotPx - comPx;
  const dy = cotPy - comPy;
  const distPx = Math.hypot(dx, dy);

  if (distPx < 1 && offsetMm < 0.05) {
    return;
  }

  const midX = (comPx + cotPx) / 2;
  const midY = (comPy + cotPy) / 2;

  let nx: number;
  let ny: number;
  if (offsetMm < 15 || distPx < 24) {
    // Lower-right 45° quadrant so small offsets never cover FC or COM symbol
    nx = Math.SQRT1_2;
    ny = Math.SQRT1_2;
  } else {
    nx = -dy / distPx;
    ny = dx / distPx;
    if (ny > 0.1) {
      nx = -nx;
      ny = -ny;
    }
  }

  const offsetPx = 42;
  const pillX = midX + nx * offsetPx;
  const pillY = midY + ny * offsetPx;

  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(midX, midY);
  ctx.lineTo(pillX, pillY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(midX, midY, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  drawInvertedPill(ctx, `Δ ${offsetMm.toFixed(1)} mm`, pillX, pillY, true);
}

/**
 * Draws a procedural 1:1 mm custom component in Top-Down view with role-specific CAD glyph.
 * Assumes ctx is already translated to component center and rotated by comp.rotationDeg.
 */
export function drawCustomComponentTop(
  ctx: CanvasRenderingContext2D,
  comp: DroneComponent,
  wPx: number,
  hPx: number,
  isSelected: boolean
): void {
  const hw = wPx / 2;
  const hl = hPx / 2;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-hw, -hl, wPx, hPx);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = isSelected ? 2.5 : 1.5;
  ctx.strokeRect(-hw, -hl, wPx, hPx);

  // Forward direction tick on +Y edge (-hl in screen coordinates)
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-Math.min(4, hw * 0.35), -hl);
  ctx.lineTo(0, -hl - 3.5);
  ctx.lineTo(Math.min(4, hw * 0.35), -hl);
  ctx.stroke();

  const role = comp.customRole ?? 'payload';
  const minDim = Math.min(wPx, hPx);
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.fillStyle = '#000000';
  ctx.lineWidth = 1;

  if (role === 'power') {
    // + / - terminal ticks on right side edge
    const tx = hw - 3;
    const tyTop = -hl * 0.45;
    const tyBot = hl * 0.45;
    ctx.beginPath();
    ctx.moveTo(tx - 2.5, tyTop);
    ctx.lineTo(tx + 2.5, tyTop);
    ctx.moveTo(tx, tyTop - 2.5);
    ctx.lineTo(tx, tyTop + 2.5);
    ctx.moveTo(tx - 2.5, tyBot);
    ctx.lineTo(tx + 2.5, tyBot);
    ctx.stroke();
  } else if (role === 'compute') {
    // 4 tiny corner mounting circles + inner dashed IC box
    const pad = Math.min(4, minDim * 0.18);
    const r = 1.5;
    for (const [cx, cy] of [
      [-hw + pad, -hl + pad],
      [hw - pad, -hl + pad],
      [hw - pad, hl - pad],
      [-hw + pad, hl - pad],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (wPx > 14 && hPx > 14) {
      ctx.setLineDash([2, 2]);
      ctx.strokeRect(-hw * 0.45, -hl * 0.45, wPx * 0.45, hPx * 0.45);
      ctx.setLineDash([]);
    }
  } else if (role === 'rf_gps') {
    // Concentric signal dot + minimal wave arcs
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fill();
    const r1 = Math.max(4, minDim * 0.22);
    const r2 = Math.max(7, minDim * 0.36);
    ctx.beginPath();
    ctx.arc(0, 0, r1, -Math.PI * 0.75, -Math.PI * 0.25);
    ctx.stroke();
    if (minDim >= 18) {
      ctx.beginPath();
      ctx.arc(0, 0, r2, -Math.PI * 0.8, -Math.PI * 0.2);
      ctx.stroke();
    }
  } else if (role === 'sensor') {
    // Forward lens trapezoid notch on +Y edge (-hl)
    const lw = Math.min(8, hw * 0.6);
    const lh = Math.min(5, hl * 0.35);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(-lw * 0.7, -hl);
    ctx.lineTo(-lw, -hl - lh);
    ctx.lineTo(lw, -hl - lh);
    ctx.lineTo(lw * 0.7, -hl);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (role === 'actuator') {
    // Offset circular pivot hub
    const pr = Math.max(3, Math.min(7, minDim * 0.25));
    const py = -hl * 0.35;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, py, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // payload: hairline diagonal corner-to-corner cross
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.moveTo(-hw + 2, -hl + 2);
    ctx.lineTo(hw - 2, hl - 2);
    ctx.moveTo(hw - 2, -hl + 2);
    ctx.lineTo(-hw + 2, hl - 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a procedural 1:1 mm custom component in Side/Front elevation view.
 */
export function drawCustomComponentSide(
  ctx: CanvasRenderingContext2D,
  comp: DroneComponent,
  centerX: number,
  centerY: number,
  wPx: number,
  hPx: number,
  isSelected: boolean
): void {
  const hw = wPx / 2;
  const hh = hPx / 2;
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(centerX - hw, centerY - hh, wPx, hPx);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = isSelected ? 2.5 : 1.5;
  ctx.strokeRect(centerX - hw, centerY - hh, wPx, hPx);

  if (comp.customRole === 'payload') {
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(centerX - hw + 2, centerY - hh + 2);
    ctx.lineTo(centerX + hw - 2, centerY + hh - 2);
    ctx.moveTo(centerX + hw - 2, centerY - hh + 2);
    ctx.lineTo(centerX - hw + 2, centerY + hh - 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Smart label for custom components (Layer 6):
 * Renders inside if wPx >= 44 && hPx >= 18; otherwise draws a 1px leader line
 * to a white-backed bordered tag so tiny parts remain legible.
 */
export function drawCustomComponentLabel(
  ctx: CanvasRenderingContext2D,
  label: string,
  centerX: number,
  centerY: number,
  wPx: number,
  hPx: number
): void {
  const shortLabel = label.toUpperCase().slice(0, 12);
  ctx.save();
  ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';

  if (wPx >= 44 && hPx >= 18) {
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortLabel, centerX, centerY);
    ctx.restore();
    return;
  }

  const metrics = ctx.measureText(shortLabel);
  const padX = 4;
  const tagH = 14;
  const tagW = Math.ceil(metrics.width) + padX * 2;
  const lx = centerX + wPx / 2 + 10;
  const ly = centerY - hPx / 2 - 12;

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(centerX + wPx / 4, centerY - hPx / 4);
  ctx.lineTo(lx, ly);
  ctx.stroke();

  const rx = Math.round(lx);
  const ry = Math.round(ly - tagH / 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(rx, ry, tagW, tagH);
  ctx.strokeRect(rx + 0.5, ry + 0.5, tagW - 1, tagH - 1);

  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortLabel, rx + padX, ry + tagH / 2 + 0.5);
  ctx.restore();
}

const GRID_STEPS_MM = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

export function chooseGridStep(
  zoom: number,
  gridSnapMm: 0 | 1 | 5 | 10 = 5
): { minorMm: number; majorMm: number; fineMm: number | null } {
  if (gridSnapMm === 10) {
    const showMinor = 10 * zoom >= 6;
    return {
      minorMm: showMinor ? 10 : 50,
      majorMm: showMinor ? 50 : 250,
      fineMm: null,
    };
  }
  if (gridSnapMm === 5) {
    return {
      minorMm: 5 * zoom >= 6 ? 5 : 10 * zoom >= 6 ? 10 : 50,
      majorMm: 50,
      fineMm: null,
    };
  }
  if (gridSnapMm === 1) {
    return {
      minorMm: 5 * zoom >= 6 ? 5 : 10,
      majorMm: 50,
      fineMm: 1 * zoom >= 5 ? 1 : null,
    };
  }
  const targetMinPx = 14;
  let minorMm = GRID_STEPS_MM[GRID_STEPS_MM.length - 1];
  for (const step of GRID_STEPS_MM) {
    if (step * zoom >= targetMinPx) {
      minorMm = step;
      break;
    }
  }
  return { minorMm, majorMm: minorMm * 5, fineMm: null };
}

function getArmWidthMm(arm: FrameArm): number {
  return arm.crossSection.kind === 'RECT'
    ? arm.crossSection.widthMm
    : arm.crossSection.odMm;
}

function getArmHeightMm(arm: FrameArm): number {
  return arm.crossSection.kind === 'RECT'
    ? arm.crossSection.heightMm
    : arm.crossSection.odMm;
}

export interface TopDownSceneOptions {
  leftPx?: number;
  topPx?: number;
  width: number;
  height: number;
  camera: { zoom: number; panX: number; panY: number };
  gridSnapMm?: 0 | 1 | 5 | 10;
  selectedId?: string | null;
  selectedKind?: 'component' | 'arm' | 'chassis' | 'annotation' | null;
  chassisTool?: ChassisDrawTool;
  showAnnotations?: boolean;
  editingAnnotationId?: string | null;
  activePropMotorId?: string | null;
  resizingPropDiamMm?: number | null;
  isExport?: boolean;
  getSvg?: (category: PartCategory, view: 'top' | 'side') => HTMLImageElement | null;
}

export function measureAnnotationBoxPx(
  ctx: CanvasRenderingContext2D,
  text: string,
  isExport = false
): {
  lines: string[];
  boxW: number;
  boxH: number;
  fontSize: number;
  lineHeight: number;
  padX: number;
  padY: number;
} {
  const fontSize = isExport ? 15 : 10;
  const lineHeight = Math.round(fontSize * 1.3);
  const padX = isExport ? 9 : 6;
  const padY = isExport ? 6 : 4;
  const fontFamily = getSiteMonoFontFamily();
  ctx.font = `600 ${fontSize}px ${fontFamily}`;

  const rawLines = (text || ' ').split('\n');
  const lines = rawLines.length > 0 ? rawLines : [' '];
  let maxW = 24;
  for (const line of lines) {
    const m = ctx.measureText(line.toUpperCase());
    if (m.width > maxW) maxW = m.width;
  }
  const boxW = Math.ceil(maxW) + padX * 2;
  const boxH = lines.length * lineHeight + padY * 2;
  return { lines, boxW, boxH, fontSize, lineHeight, padX, padY };
}

/**
 * Shared 6-layer Top-Down (XY) CAD scene renderer used by both TopDownCanvas and exportBlueprintPng.
 */
export function renderTopDownScene(
  ctx: CanvasRenderingContext2D,
  project: DroneProject,
  analysis: AnalysisSnapshot,
  options: TopDownSceneOptions
): void {
  const {
    leftPx = 0,
    topPx = 0,
    width,
    height,
    camera,
    gridSnapMm = 5,
    selectedId = null,
    selectedKind = null,
    chassisTool = 'edit',
    showAnnotations = true,
    editingAnnotationId = null,
    activePropMotorId = null,
    resizingPropDiamMm = null,
    isExport = false,
    getSvg,
  } = options;

  const w2s = (wx: number, wy: number) => ({
    x: width / 2 + camera.panX + wx * camera.zoom,
    y: height / 2 + camera.panY - wy * camera.zoom,
  });

  const stressPattern = createStressHatchPattern(ctx);
  const clipPattern = createClipHatchPattern(ctx);

  // Layer 1: Millimeter grid & origin axes
  const { minorMm, majorMm, fineMm } = chooseGridStep(camera.zoom, gridSnapMm);
  const minWorldX = (leftPx - width / 2 - camera.panX) / camera.zoom;
  const maxWorldX = (width - width / 2 - camera.panX) / camera.zoom;
  const maxWorldY = -(topPx - height / 2 - camera.panY) / camera.zoom;
  const minWorldY = -(height - height / 2 - camera.panY) / camera.zoom;

  const minX = Math.floor(Math.min(minWorldX, maxWorldX) / minorMm) * minorMm;
  const maxX = Math.ceil(Math.max(minWorldX, maxWorldX) / minorMm) * minorMm;
  const minY = Math.floor(Math.min(minWorldY, maxWorldY) / minorMm) * minorMm;
  const maxY = Math.ceil(Math.max(minWorldY, maxWorldY) / minorMm) * minorMm;

  if (fineMm !== null) {
    ctx.strokeStyle = 'rgba(0,0,0,0.04)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const startFineX = Math.floor(minX / fineMm) * fineMm;
    for (let x = startFineX; x <= maxX; x += fineMm) {
      if (Math.abs(x % minorMm) < 1e-6) continue;
      const sx = snapPx(w2s(x, 0).x);
      ctx.moveTo(sx, topPx);
      ctx.lineTo(sx, height);
    }
    const startFineY = Math.floor(minY / fineMm) * fineMm;
    for (let y = startFineY; y <= maxY; y += fineMm) {
      if (Math.abs(y % minorMm) < 1e-6) continue;
      const sy = snapPx(w2s(0, y).y);
      ctx.moveTo(leftPx, sy);
      ctx.lineTo(width, sy);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = minX; x <= maxX; x += minorMm) {
    if (Math.abs(x % majorMm) < 1e-6) continue;
    const sx = snapPx(w2s(x, 0).x);
    ctx.moveTo(sx, topPx);
    ctx.lineTo(sx, height);
  }
  for (let y = minY; y <= maxY; y += minorMm) {
    if (Math.abs(y % majorMm) < 1e-6) continue;
    const sy = snapPx(w2s(0, y).y);
    ctx.moveTo(leftPx, sy);
    ctx.lineTo(width, sy);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0,0,0,0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const startMajorX = Math.floor(minX / majorMm) * majorMm;
  for (let x = startMajorX; x <= maxX; x += majorMm) {
    if (x === 0) continue;
    const sx = snapPx(w2s(x, 0).x);
    ctx.moveTo(sx, topPx);
    ctx.lineTo(sx, height);
  }
  const startMajorY = Math.floor(minY / majorMm) * majorMm;
  for (let y = startMajorY; y <= maxY; y += majorMm) {
    if (y === 0) continue;
    const sy = snapPx(w2s(0, y).y);
    ctx.moveTo(leftPx, sy);
    ctx.lineTo(width, sy);
  }
  ctx.stroke();

  const origin = w2s(0, 0);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(leftPx, Math.round(origin.y) + 0.5);
  ctx.lineTo(width, Math.round(origin.y) + 0.5);
  ctx.moveTo(Math.round(origin.x) + 0.5, topPx);
  ctx.lineTo(Math.round(origin.x) + 0.5, height);
  ctx.stroke();

  // Layer 1.5: Baseplate / Hub polygon with evenodd holes
  const chassis = project.chassis;
  if (chassis && chassis.vertices.length >= 3) {
    const verts = chassis.vertices;
    const holes = chassis.holes ?? [];
    const isChassisSelected = !isExport && selectedKind === 'chassis';
    const screenVerts = verts.map((v) => w2s(v.x, v.y));
    const screenHoles = holes
      .filter((h) => h.length >= 3)
      .map((h) => h.map((v) => w2s(v.x, v.y)));

    const path = new Path2D();
    path.moveTo(screenVerts[0].x, screenVerts[0].y);
    for (let i = 1; i < screenVerts.length; i++) {
      path.lineTo(screenVerts[i].x, screenVerts[i].y);
    }
    path.closePath();

    for (const sh of screenHoles) {
      path.moveTo(sh[0].x, sh[0].y);
      for (let i = 1; i < sh.length; i++) {
        path.lineTo(sh[i].x, sh[i].y);
      }
      path.closePath();
    }

    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(path, 'evenodd');

    if (analysis.chassis.isSelfIntersecting && stressPattern) {
      ctx.fillStyle = stressPattern;
      ctx.fill(path, 'evenodd');
    }

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = isChassisSelected ? 2.5 : 2;
    ctx.stroke(path);

    if (chassis.plateCount === 2) {
      const cx =
        screenVerts.reduce((acc, p) => acc + p.x, 0) / screenVerts.length;
      const cy =
        screenVerts.reduce((acc, p) => acc + p.y, 0) / screenVerts.length;
      ctx.beginPath();
      for (let i = 0; i < screenVerts.length; i++) {
        const p = screenVerts[i];
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        const scale = dist > 4 ? (dist - 3.5) / dist : 0.85;
        const ix = cx + dx * scale;
        const iy = cy + dy * scale;
        if (i === 0) ctx.moveTo(ix, iy);
        else ctx.lineTo(ix, iy);
      }
      ctx.closePath();
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (isChassisSelected && chassisTool === 'edit') {
      for (const p of screenVerts) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x - 4, p.y - 4, 8, 8);
      }
    }
    ctx.restore();
  }

  // Layer 2: Frame arms + click-to-reveal monochrome stress gradient + hubExitPoint ticks
  const selectedMotorArmId =
    !isExport && selectedKind === 'component' && selectedId
      ? (() => {
          const comp = project.components.find((c) => c.id === selectedId);
          if (comp?.category !== 'motor') return null;
          return project.arms.find((a) => a.motorId === comp.id)?.id ?? null;
        })()
      : null;

  const sfBadges: Array<{ text: string; x: number; y: number }> = [];
  for (const arm of project.arms) {
    const p1 = w2s(arm.startX, arm.startY);
    const p2 = w2s(arm.endX, arm.endY);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const lenPx = Math.hypot(dx, dy);
    if (lenPx < 0.5) continue;

    const angle = Math.atan2(dy, dx);
    const armWidthPx = Math.max(4, getArmWidthMm(arm) * camera.zoom);
    const armAnalysis = analysis.armAnalyses.find((a) => a.armId === arm.id);
    const isSelected = !isExport && selectedId === arm.id && selectedKind === 'arm';
    const isStressRevealed =
      isSelected || (!isExport && selectedMotorArmId === arm.id);

    ctx.save();
    ctx.translate(p1.x, p1.y);
    ctx.rotate(angle);

    if (isStressRevealed && armAnalysis && armAnalysis.safetyFactor !== null) {
      let exitDistPx = 0;
      if (chassis && chassis.vertices.length >= 3) {
        const exitPx = w2s(armAnalysis.hubExitPoint.x, armAnalysis.hubExitPoint.y);
        exitDistPx = Math.max(
          0,
          Math.min(lenPx - 1, Math.hypot(exitPx.x - p1.x, exitPx.y - p1.y))
        );
      }
      const uRoot =
        armAnalysis.safetyFactor > 0
          ? Math.min(1, 1 / armAnalysis.safetyFactor)
          : 1;
      const grad = ctx.createLinearGradient(exitDistPx, 0, lenPx, 0);
      const stops = [0, 0.25, 0.5, 0.75, 1];
      for (const t of stops) {
        grad.addColorStop(t, stressUtilizationToHex(uRoot * (1 - t)));
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, -armWidthPx / 2, lenPx, armWidthPx);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, -armWidthPx / 2, lenPx, armWidthPx);
    }

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, -armWidthPx / 2, lenPx, armWidthPx);

    if (isSelected) {
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.strokeRect(-3, -armWidthPx / 2 - 3, lenPx + 6, armWidthPx + 6);
      ctx.setLineDash([]);
    }
    ctx.restore();

    if (isStressRevealed && armAnalysis) {
      const badgeText =
        armAnalysis.safetyFactor !== null
          ? `SF ${armAnalysis.safetyFactor.toFixed(2)} · σ ${armAnalysis.bendingStressMPa.toFixed(1)} MPa`
          : `σ ${armAnalysis.bendingStressMPa.toFixed(1)} MPa · NO YIELD`;
      sfBadges.push({
        text: badgeText,
        x: (p1.x + p2.x) / 2,
        y: (p1.y + p2.y) / 2,
      });
    }

    if (armAnalysis && chassis && chassis.vertices.length >= 3) {
      const exitPx = w2s(armAnalysis.hubExitPoint.x, armAnalysis.hubExitPoint.y);
      const nx = (-dy / lenPx) * 6;
      const ny = (dx / lenPx) * 6;
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(exitPx.x - nx, exitPx.y - ny);
      ctx.lineTo(exitPx.x + nx, exitPx.y + ny);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Layer 3: Prop-sweep circles + clip cross-hatch
  for (const comp of project.components) {
    if (
      comp.category === 'motor' &&
      comp.propellerAttached !== false &&
      comp.propDiameterMm &&
      comp.propDiameterMm > 0
    ) {
      const c = w2s(comp.x, comp.y);
      const rPx = (comp.propDiameterMm / 2) * camera.zoom;
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, rPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  const clipBadges: Array<{ text: string; x: number; y: number }> = [];
  for (const clip of analysis.propClips) {
    const aPx = w2s(clip.ax, clip.ay);
    const bPx = w2s(clip.bx, clip.by);
    const rAPx = clip.radiusA * camera.zoom;
    const rBPx = clip.radiusB * camera.zoom;

    if (clipPattern) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(aPx.x, aPx.y, rAPx, 0, Math.PI * 2);
      ctx.clip();

      ctx.beginPath();
      ctx.arc(bPx.x, bPx.y, rBPx, 0, Math.PI * 2);
      ctx.fillStyle = clipPattern;
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(bPx.x, bPx.y, rBPx, 0, Math.PI * 2);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(aPx.x, aPx.y, rAPx, 0, Math.PI * 2);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    const midPx = w2s(clip.midX, clip.midY);
    clipBadges.push({
      text: `CLIP ${clip.overlapMm.toFixed(1)}mm`,
      x: midPx.x,
      y: midPx.y,
    });
  }

  // Layer 4: Components (procedural for 'custom', SVGs or fallback rectangles otherwise)
  const motorTags: Array<{ text: string; x: number; y: number }> = [];
  const customLabels: Array<{
    text: string;
    x: number;
    y: number;
    wPx: number;
    hPx: number;
  }> = [];
  let motorIdx = 0;

  for (const comp of project.components) {
    const center = w2s(comp.x, comp.y);
    const wPx = Math.max(6, comp.widthMm * camera.zoom);
    const hPx = Math.max(6, comp.lengthMm * camera.zoom);
    const isSelected = !isExport && selectedId === comp.id && selectedKind === 'component';
    const isOverhanging = analysis.chassis.overhangIds.includes(comp.id);
    const isCustom = comp.category === 'custom';
    const svgImg = isCustom ? null : getSvg?.(comp.category, 'top') ?? null;

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate((comp.rotationDeg * Math.PI) / 180);

    if (isOverhanging && clipPattern) {
      ctx.fillStyle = clipPattern;
      ctx.fillRect(-wPx / 2 - 5, -hPx / 2 - 5, wPx + 10, hPx + 10);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.strokeRect(-wPx / 2 - 5, -hPx / 2 - 5, wPx + 10, hPx + 10);
    }

    if (isCustom) {
      drawCustomComponentTop(ctx, comp, wPx, hPx, isSelected);
    } else if (svgImg) {
      ctx.drawImage(svgImg, -wPx / 2, -hPx / 2, wPx, hPx);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-wPx / 2, -hPx / 2, wPx, hPx);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-wPx / 2, -hPx / 2, wPx, hPx);

      ctx.beginPath();
      ctx.moveTo(0, -hPx / 2);
      ctx.lineTo(0, -hPx / 2 + Math.min(6, hPx * 0.3));
      ctx.stroke();
    }

    if (isSelected) {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(-wPx / 2 - 4, -hPx / 2 - 4, wPx + 8, hPx + 8);
      ctx.setLineDash([]);

      if (!comp.locked) {
        const handleDist = Math.max(12, hPx) / 2 + 18;
        ctx.beginPath();
        ctx.moveTo(0, -hPx / 2 - 4);
        ctx.lineTo(0, -handleDist);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, -handleDist, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();

    if (isCustom) {
      customLabels.push({
        text: comp.name,
        x: center.x,
        y: center.y,
        wPx,
        hPx,
      });
    }

    if (comp.category === 'motor') {
      motorIdx += 1;
      const radialDist = Math.hypot(comp.x, comp.y);
      const offsetPx = Math.max(wPx, hPx) / 2 + 14;
      let ux = 0;
      let uy = 1;
      if (radialDist > 1e-3) {
        ux = comp.x / radialDist;
        uy = -comp.y / radialDist;
      }
      motorTags.push({
        text: `M${motorIdx}`,
        x: center.x + ux * offsetPx,
        y: center.y + uy * offsetPx,
      });
    }
  }

  // Layer 4.5: Procedural 1:1 mm CAD Propeller Blades, Spinner Nut & Tip Resize Handles
  for (const comp of project.components) {
    if (comp.category !== 'motor') {
      continue;
    }
    const center = w2s(comp.x, comp.y);
    if (comp.propellerAttached === false) {
      // Draw exposed motor shaft / adapter hub without blades
      const shaftMm = comp.shaftDiameterMm ?? 5.0;
      const shaftR = Math.max(2, (shaftMm / 2) * camera.zoom);
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.max(10, 12 * camera.zoom), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(center.x, center.y, shaftR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (!comp.propDiameterMm || comp.propDiameterMm <= 0) {
      continue;
    }
    const rMm = comp.propDiameterMm / 2;
    const rPx = rMm * camera.zoom;
    const blades = comp.propBlades === 3 ? 3 : 2;
    const baseAngle = getEffectivePropAngleRad(comp, project.arms);
    const spinSign = comp.spinDirection === 'CCW' ? -1 : 1; // CW vs CCW sweep asymmetry
    const isPropSel = !isExport && activePropMotorId === comp.id;

    // Draw each tapered CAD airfoil blade
    for (let b = 0; b < blades; b++) {
      const worldAngle = baseAngle + (b * 2 * Math.PI) / blades;
      // In screen coordinates (+Y down), screenAngle = -worldAngle
      const screenAngle = -worldAngle;
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(screenAngle);

      const hubR = Math.max(3, 5 * camera.zoom);
      const maxHalfW = Math.max(3.5, rPx * 0.13);
      const tipR = Math.max(2, rPx * 0.038);

      // Leading/trailing asymmetry flipped by spinSign
      const leadOffset = maxHalfW * 0.95 * spinSign;
      const trailOffset = -maxHalfW * 1.05 * spinSign;

      ctx.beginPath();
      ctx.moveTo(hubR * 0.8, leadOffset * 0.35);
      ctx.bezierCurveTo(
        rPx * 0.32,
        leadOffset * 1.15,
        rPx * 0.72,
        leadOffset * 0.95,
        rPx - tipR,
        tipR * spinSign
      );
      ctx.arc(rPx - tipR, 0, tipR, (Math.PI / 2) * spinSign, (-Math.PI / 2) * spinSign, spinSign > 0);
      ctx.bezierCurveTo(
        rPx * 0.72,
        trailOffset * 0.75,
        rPx * 0.32,
        trailOffset * 1.05,
        hubR * 0.8,
        trailOffset * 0.35
      );
      ctx.closePath();

      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = isPropSel ? 2 : 1.25;
      ctx.stroke();

      // Subtle 0.6px pitch centerline ridge
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(hubR, 0);
      ctx.lineTo(rPx - tipR * 1.2, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Concentric spinner nut at shaft center (R = 5 mm)
    const nutR = Math.max(3, 5 * camera.zoom);
    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, nutR, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = isPropSel ? 2 : 1.25;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(center.x, center.y, Math.max(1.5, nutR * 0.38), 0, Math.PI * 2);
    ctx.fillStyle = '#000000';
    ctx.fill();
    ctx.restore();

    // Directional curved arrow tick (CW / CCW) just inside outer dashed sweep circle
    if (rPx >= 20) {
      const arcR = Math.max(12, rPx - 8);
      const startA = -Math.PI * 0.38;
      const sweepSpan = 0.35;
      const endA = comp.spinDirection === 'CCW' ? startA - sweepSpan : startA + sweepSpan;
      const anticlockwise = comp.spinDirection === 'CCW';

      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(center.x, center.y, arcR, startA, endA, anticlockwise);
      ctx.stroke();

      const ax = center.x + arcR * Math.cos(endA);
      const ay = center.y + arcR * Math.sin(endA);
      const tangentA = endA + (anticlockwise ? -Math.PI / 2 : Math.PI / 2);
      const head = 5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(
        ax - head * Math.cos(tangentA - 0.45),
        ay - head * Math.sin(tangentA - 0.45)
      );
      ctx.lineTo(
        ax - head * Math.cos(tangentA + 0.45),
        ay - head * Math.sin(tangentA + 0.45)
      );
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Blade-tip 7x7 px resize handles when this propeller is selected
    if (isPropSel) {
      const tips = getPropTipPositionsMm(comp, project.arms);
      ctx.save();
      for (const tip of tips) {
        const tp = w2s(tip.x, tip.y);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(tp.x - 3.5, tp.y - 3.5, 7, 7);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tp.x - 3.5, tp.y - 3.5, 7, 7);
      }
      if (resizingPropDiamMm !== null) {
        const inches = (resizingPropDiamMm / 25.4).toFixed(1);
        drawInvertedPill(
          ctx,
          `Ø ${resizingPropDiamMm.toFixed(1)} mm · ${inches}"`,
          center.x,
          center.y - rPx - 14,
          true
        );
      }
      ctx.restore();
    }
  }

  // Layer 5: COM/COT markers + dashed offset line
  const comPx = w2s(analysis.com.x, analysis.com.y);
  const cotPx = w2s(analysis.cot.x, analysis.cot.y);
  drawComCotVector(ctx, comPx.x, comPx.y, cotPx.x, cotPx.y, analysis.comCotOffsetMm);
  drawCotSymbol(ctx, cotPx.x, cotPx.y);
  drawComSymbol(ctx, comPx.x, comPx.y);

  // Layer 6: ALL text callout pills rendered LAST on top
  for (const cl of customLabels) {
    drawCustomComponentLabel(ctx, cl.text, cl.x, cl.y, cl.wPx, cl.hPx);
  }
  for (const tag of motorTags) {
    drawInvertedPill(ctx, tag.text, tag.x, tag.y, true);
  }
  for (const badge of sfBadges) {
    drawInvertedPill(ctx, badge.text, badge.x, badge.y, true);
  }
  for (const badge of clipBadges) {
    drawInvertedPill(ctx, badge.text, badge.x, badge.y, true);
  }
  drawComCotCallout(ctx, comPx.x, comPx.y, cotPx.x, cotPx.y, analysis.comCotOffsetMm);

  // Layer 7: Interactive CAD Callout Annotations (purely visual documentation)
  if (showAnnotations) {
    const annotations = project.annotations ?? [];
    const fontFamily = getSiteMonoFontFamily();
    for (const ann of annotations) {
      const anchorMm = resolveAnnotationAnchorMm(ann, project.components);
      const metrics = measureAnnotationBoxPx(ctx, ann.text, isExport);
      const boxWidthMm = metrics.boxW / camera.zoom;
      const boxHeightMm = metrics.boxH / camera.zoom;
      const leader = computeLeaderGeometry(
        anchorMm,
        ann.boxPosMm,
        boxWidthMm,
        boxHeightMm
      );

      const exitPx = w2s(leader.boxExitMm.x, leader.boxExitMm.y);
      const elbowPx = w2s(leader.elbowMm.x, leader.elbowMm.y);
      const tipPx = w2s(leader.tipMm.x, leader.tipMm.y);
      const boxCenterPx = w2s(ann.boxPosMm.x, ann.boxPosMm.y);
      const isAnnSelected = !isExport && selectedKind === 'annotation' && selectedId === ann.id;
      const isEditing = !isExport && editingAnnotationId === ann.id;

      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = isExport ? 1.75 : 1.25;
      ctx.beginPath();
      ctx.moveTo(exitPx.x, exitPx.y);
      ctx.lineTo(elbowPx.x, elbowPx.y);
      ctx.lineTo(tipPx.x, tipPx.y);
      ctx.stroke();

      if (ann.arrowStyle === 'dot') {
        ctx.beginPath();
        ctx.arc(tipPx.x, tipPx.y, isExport ? 4 : 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const screenAngle = Math.atan2(tipPx.y - elbowPx.y, tipPx.x - elbowPx.x);
        const headLen = isExport ? 11 : 8;
        const headSpread = 0.42;
        ctx.beginPath();
        ctx.moveTo(tipPx.x, tipPx.y);
        ctx.lineTo(
          tipPx.x - headLen * Math.cos(screenAngle - headSpread),
          tipPx.y - headLen * Math.sin(screenAngle - headSpread)
        );
        ctx.lineTo(
          tipPx.x - headLen * Math.cos(screenAngle + headSpread),
          tipPx.y - headLen * Math.sin(screenAngle + headSpread)
        );
        ctx.closePath();
        ctx.fill();
      }

      if (!isEditing) {
        const rx = Math.round(boxCenterPx.x - metrics.boxW / 2);
        const ry = Math.round(boxCenterPx.y - metrics.boxH / 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(rx, ry, metrics.boxW, metrics.boxH);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = isAnnSelected ? 2 : isExport ? 1.5 : 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, metrics.boxW - 1, metrics.boxH - 1);

        if (isAnnSelected) {
          const tick = 3;
          ctx.fillStyle = '#000000';
          ctx.fillRect(rx - 1, ry - 1, tick, tick);
          ctx.fillRect(rx + metrics.boxW - 2, ry - 1, tick, tick);
          ctx.fillRect(rx - 1, ry + metrics.boxH - 2, tick, tick);
          ctx.fillRect(rx + metrics.boxW - 2, ry + metrics.boxH - 2, tick, tick);
        }

        ctx.fillStyle = '#000000';
        ctx.font = `600 ${metrics.fontSize}px ${fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        metrics.lines.forEach((line, idx) => {
          const ly = ry + metrics.padY + idx * metrics.lineHeight + metrics.lineHeight / 2;
          ctx.fillText(line.toUpperCase(), rx + metrics.padX, ly);
        });
      }

      if (isAnnSelected) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(tipPx.x - 4, tipPx.y - 4, 8, 8);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tipPx.x - 4, tipPx.y - 4, 8, 8);
      }
      ctx.restore();
    }
  }
}

export interface ElevationSceneOptions {
  leftPx?: number;
  topPx?: number;
  width: number;
  height: number;
  groundY: number;
  camera: { zoom: number; panX: number };
  projection: 'SIDE_YZ' | 'FRONT_XZ';
  gridSnapMm?: 0 | 1 | 5 | 10;
  selectedId?: string | null;
  selectedKind?: 'component' | 'arm' | 'chassis' | 'annotation' | null;
  isExport?: boolean;
  getSvg?: (category: PartCategory, view: 'top' | 'side') => HTMLImageElement | null;
}

/**
 * Shared Elevation (SIDE Y-Z or FRONT X-Z) renderer used by SideViewCanvas and exportBlueprintPng.
 */
export function renderElevationScene(
  ctx: CanvasRenderingContext2D,
  project: DroneProject,
  analysis: AnalysisSnapshot,
  options: ElevationSceneOptions
): void {
  const {
    leftPx = 0,
    topPx = 0,
    width,
    height,
    groundY,
    camera,
    projection,
    gridSnapMm = 5,
    selectedId = null,
    selectedKind = null,
    isExport = false,
    getSvg,
  } = options;

  const isSideYZ = projection === 'SIDE_YZ';
  const xz2s = (wx: number, wz: number) => ({
    x: leftPx + (width - leftPx) / 2 + camera.panX + wx * camera.zoom,
    y: groundY - wz * camera.zoom,
  });

  // 1. Millimeter grid
  const { minorMm, majorMm } = chooseGridStep(camera.zoom, gridSnapMm);
  const minXWorld = (leftPx - (leftPx + (width - leftPx) / 2 + camera.panX)) / camera.zoom;
  const maxXWorld = (width - (leftPx + (width - leftPx) / 2 + camera.panX)) / camera.zoom;
  const maxZWorld = (groundY - topPx) / camera.zoom;

  const minX = Math.floor(minXWorld / minorMm) * minorMm;
  const maxX = Math.ceil(maxXWorld / minorMm) * minorMm;
  const maxZ = Math.ceil(maxZWorld / minorMm) * minorMm;

  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = minX; x <= maxX; x += minorMm) {
    if (Math.abs(x % majorMm) < 1e-6) continue;
    const sx = snapPx(xz2s(x, 0).x);
    ctx.moveTo(sx, topPx);
    ctx.lineTo(sx, groundY);
  }
  for (let z = minorMm; z <= maxZ; z += minorMm) {
    if (Math.abs(z % majorMm) < 1e-6) continue;
    const sy = snapPx(xz2s(0, z).y);
    ctx.moveTo(leftPx, sy);
    ctx.lineTo(width, sy);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0,0,0,0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const startMajorX = Math.floor(minX / majorMm) * majorMm;
  for (let x = startMajorX; x <= maxX; x += majorMm) {
    if (x === 0) continue;
    const sx = snapPx(xz2s(x, 0).x);
    ctx.moveTo(sx, topPx);
    ctx.lineTo(sx, groundY);
  }
  for (let z = majorMm; z <= maxZ; z += majorMm) {
    const sy = snapPx(xz2s(0, z).y);
    ctx.moveTo(leftPx, sy);
    ctx.lineTo(width, sy);
  }
  ctx.stroke();

  // Origin axis
  const originX = snapPx(xz2s(0, 0).x);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(originX, topPx);
  ctx.lineTo(originX, groundY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Ground datum (Z = 0)
  const snappedGroundY = snapPx(groundY);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(leftPx, snappedGroundY);
  ctx.lineTo(width, snappedGroundY);
  ctx.stroke();

  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = leftPx; gx < width; gx += 10) {
    ctx.moveTo(gx, groundY + 1);
    ctx.lineTo(gx - 6, groundY + 7);
  }
  ctx.stroke();

  ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('GROUND DATUM Z = 0 mm', leftPx + 8, groundY + 10);

  ctx.textAlign = 'right';
  ctx.fillText(isSideYZ ? 'AXIS: Y (mm)' : 'AXIS: X (mm)', width - 10, groundY + 10);

  // Baseplate / Hub cross-section
  const chassis = project.chassis;
  if (chassis && chassis.vertices.length >= 3) {
    let minH = Infinity;
    let maxH = -Infinity;
    for (const v of chassis.vertices) {
      const hv = isSideYZ ? v.y : v.x;
      if (hv < minH) minH = hv;
      if (hv > maxH) maxH = hv;
    }
    const leftPt = xz2s(minH, chassis.zBottomMm + chassis.thicknessMm);
    const rightPt = xz2s(maxH, chassis.zBottomMm);
    const plateW = Math.max(4, rightPt.x - leftPt.x);
    const plateH = Math.max(3, chassis.thicknessMm * camera.zoom);
    const isChassisSel = !isExport && selectedKind === 'chassis';

    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(leftPt.x, leftPt.y, plateW, plateH);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = isChassisSel ? 2.5 : 1.5;
    ctx.strokeRect(leftPt.x, leftPt.y, plateW, plateH);

    if (chassis.plateCount === 2) {
      const topZ = chassis.zBottomMm + chassis.thicknessMm + chassis.deckGapMm;
      const topLeftPt = xz2s(minH, topZ + chassis.thicknessMm);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(topLeftPt.x, topLeftPt.y, plateW, plateH);
      ctx.strokeRect(topLeftPt.x, topLeftPt.y, plateW, plateH);

      const standoffXs = [leftPt.x + 4, leftPt.x + plateW / 2, leftPt.x + plateW - 4];
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (const sx of standoffXs) {
        ctx.moveTo(sx, topLeftPt.y + plateH);
        ctx.lineTo(sx, leftPt.y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Frame arms
  for (const arm of project.arms) {
    const h1 = isSideYZ ? arm.startY : arm.startX;
    const h2 = isSideYZ ? arm.endY : arm.endX;
    const x1 = xz2s(h1, arm.z).x;
    const x2 = xz2s(h2, arm.z).x;
    const zPx = xz2s(0, arm.z).y;
    const leftX = Math.min(x1, x2);
    const spanPx = Math.max(4, Math.abs(x2 - x1));
    const hPx = Math.max(4, getArmHeightMm(arm) * camera.zoom);

    const isSelected = !isExport && selectedId === arm.id && selectedKind === 'arm';

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(leftX, zPx - hPx / 2, spanPx, hPx);

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.strokeRect(leftX, zPx - hPx / 2, spanPx, hPx);
  }

  // Prop rotor-plane lines
  for (const comp of project.components) {
    if (
      comp.category === 'motor' &&
      comp.propellerAttached !== false &&
      comp.propDiameterMm &&
      comp.propDiameterMm > 0
    ) {
      const hPos = isSideYZ ? comp.y : comp.x;
      const rotorZ = comp.z + comp.heightMm / 2;
      const leftPt = xz2s(hPos - comp.propDiameterMm / 2, rotorZ);
      const rightPt = xz2s(hPos + comp.propDiameterMm / 2, rotorZ);
      const yPx = snapPx(leftPt.y);

      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(leftPt.x, yPx);
      ctx.lineTo(rightPt.x, yPx);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(leftPt.x, yPx - 4);
      ctx.lineTo(leftPt.x, yPx + 4);
      ctx.moveTo(rightPt.x, yPx - 4);
      ctx.lineTo(rightPt.x, yPx + 4);
      ctx.stroke();

      // Center hub nut cap on rotor plane
      const hubScreenX = xz2s(hPos, rotorZ).x;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(hubScreenX - 4, yPx - 2.5, 8, 5);
      ctx.strokeRect(hubScreenX - 4, yPx - 2.5, 8, 5);
      ctx.restore();
    }
  }

  // Components
  for (const comp of project.components) {
    const hPos = isSideYZ ? comp.y : comp.x;
    const hDim = isSideYZ ? comp.lengthMm : comp.widthMm;
    const center = xz2s(hPos, comp.z);
    const wPx = Math.max(6, hDim * camera.zoom);
    const hPx = Math.max(6, comp.heightMm * camera.zoom);
    const isSelected = !isExport && selectedId === comp.id && selectedKind === 'component';
    const isCustom = comp.category === 'custom';
    const svgImg = isCustom ? null : getSvg?.(comp.category, 'side') ?? null;

    if (isCustom) {
      drawCustomComponentSide(ctx, comp, center.x, center.y, wPx, hPx, isSelected);
    } else if (svgImg) {
      ctx.drawImage(svgImg, center.x - wPx / 2, center.y - hPx / 2, wPx, hPx);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(center.x - wPx / 2, center.y - hPx / 2, wPx, hPx);
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(center.x - wPx / 2, center.y - hPx / 2, wPx, hPx);
    }

    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(center.x - wPx / 2 - 4, center.y - hPx / 2 - 4, wPx + 8, hPx + 8);
      ctx.restore();
    }
  }

  // Vertical COM height marker
  const comH = isSideYZ ? analysis.com.y : analysis.com.x;
  const comPt = xz2s(comH, analysis.com.z);
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.25;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(comPt.x, groundY);
  ctx.lineTo(comPt.x, comPt.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  drawComSymbol(ctx, comPt.x, comPt.y);
  drawInvertedPill(
    ctx,
    `COM Z ${analysis.com.z.toFixed(1)}mm`,
    comPt.x,
    Math.max(topPx + 14, comPt.y - 18),
    true
  );

  void height;
}
