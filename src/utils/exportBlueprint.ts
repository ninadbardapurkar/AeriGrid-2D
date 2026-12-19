import {
  drawComSymbol,
  drawCotSymbol,
  drawInvertedPill,
  renderElevationScene,
  renderTopDownScene,
} from '../canvas/renderPrimitives';
import { getPartSvgImage, loadPartSvgs } from '../canvas/svgCache';
import { AnalysisSnapshot, DroneProject } from '../engine/types';

const WIDTH = 2400;
const HEIGHT = 1600;
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const SANS_FONT = '"Space Grotesk", "Instrument Sans", system-ui, sans-serif';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function computeTopDownExportCamera(
  project: DroneProject,
  panelW: number,
  panelH: number
): { zoom: number; panX: number; panY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of project.components) {
    minX = Math.min(minX, c.x - c.widthMm / 2);
    maxX = Math.max(maxX, c.x + c.widthMm / 2);
    minY = Math.min(minY, c.y - c.lengthMm / 2);
    maxY = Math.max(maxY, c.y + c.lengthMm / 2);
    if (c.category === 'motor' && c.propDiameterMm && c.propDiameterMm > 0) {
      const r = c.propDiameterMm / 2;
      minX = Math.min(minX, c.x - r);
      maxX = Math.max(maxX, c.x + r);
      minY = Math.min(minY, c.y - r);
      maxY = Math.max(maxY, c.y + r);
    }
  }
  for (const a of project.arms) {
    minX = Math.min(minX, a.startX, a.endX);
    maxX = Math.max(maxX, a.startX, a.endX);
    minY = Math.min(minY, a.startY, a.endY);
    maxY = Math.max(maxY, a.startY, a.endY);
  }
  for (const v of project.chassis?.vertices ?? []) {
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }

  if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
    minX = -150;
    maxX = 150;
    minY = -150;
    maxY = 150;
  }

  const boxW = Math.max(60, maxX - minX);
  const boxH = Math.max(60, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const zoom = Math.max(
    0.4,
    Math.min(6, Math.min(panelW / (boxW * 1.2), panelH / (boxH * 1.2)))
  );
  return {
    zoom,
    panX: -cx * zoom,
    panY: cy * zoom,
  };
}

function computeElevationExportCamera(
  project: DroneProject,
  projection: 'SIDE_YZ' | 'FRONT_XZ',
  panelW: number,
  panelH: number
): { zoom: number; panX: number } {
  const isSideYZ = projection === 'SIDE_YZ';
  let minH = Infinity;
  let maxH = -Infinity;
  let maxZ = 80;

  for (const c of project.components) {
    const hp = isSideYZ ? c.y : c.x;
    const hd = (isSideYZ ? c.lengthMm : c.widthMm) / 2;
    minH = Math.min(minH, hp - hd);
    maxH = Math.max(maxH, hp + hd);
    maxZ = Math.max(maxZ, c.z + c.heightMm / 2 + 25);
    if (c.category === 'motor' && c.propDiameterMm && c.propDiameterMm > 0) {
      minH = Math.min(minH, hp - c.propDiameterMm / 2);
      maxH = Math.max(maxH, hp + c.propDiameterMm / 2);
    }
  }
  for (const v of project.chassis?.vertices ?? []) {
    const hp = isSideYZ ? v.y : v.x;
    minH = Math.min(minH, hp);
    maxH = Math.max(maxH, hp);
  }

  if (!Number.isFinite(minH) || !Number.isFinite(maxH)) {
    minH = -150;
    maxH = 150;
  }

  const spanH = Math.max(80, maxH - minH);
  const centerH = (minH + maxH) / 2;
  const usableH = Math.max(100, panelH - 80);
  const zoom = Math.max(
    0.4,
    Math.min(5, Math.min(panelW / (spanH * 1.2), usableH / (maxZ * 1.25)))
  );
  return { zoom, panX: -centerH * zoom };
}

function drawAeroGridEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sizePx: number,
  inverted = true
): void {
  const ink = inverted ? '#FFFFFF' : '#000000';
  const bg = inverted ? '#000000' : '#FFFFFF';
  const scale = sizePx / 328;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Outer hexagon
  const outerPts: Array<[number, number]> = [
    [0, -148],
    [128.2, -74],
    [128.2, 74],
    [0, 148],
    [-128.2, 74],
    [-128.2, -74],
  ];
  ctx.strokeStyle = ink;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  outerPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.stroke();

  // Edge alignment ticks
  const ticks: Array<[number, number, number, number]> = [
    [64.1, -111, 60.1, -104.1],
    [128.2, 0, 120.2, 0],
    [64.1, 111, 60.1, 104.1],
    [-64.1, 111, -60.1, 104.1],
    [-128.2, 0, -120.2, 0],
    [-64.1, -111, -60.1, -104.1],
  ];
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of ticks) {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();

  // 3 Y3 arms + motors + perpendicular tapered 2-blade props
  const angles = [-150, -30, 90];
  for (const deg of angles) {
    ctx.save();
    ctx.rotate((deg * Math.PI) / 180);

    // Tapered arm
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.moveTo(36, -10);
    ctx.lineTo(92, -6);
    ctx.lineTo(92, 6);
    ctx.lineTo(36, 10);
    ctx.closePath();
    ctx.fill();

    // Motor + prop at (100, 0)
    ctx.translate(100, 0);
    ctx.beginPath();
    ctx.moveTo(-4, -11);
    ctx.lineTo(-6, -32);
    ctx.lineTo(-2, -44);
    ctx.lineTo(2, -44);
    ctx.lineTo(6, -32);
    ctx.lineTo(4, -11);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-4, 11);
    ctx.lineTo(-6, 32);
    ctx.lineTo(-2, 44);
    ctx.lineTo(2, 44);
    ctx.lineTo(6, 32);
    ctx.lineTo(4, 11);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bg;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // Inner hexagonal hub
  const innerPts: Array<[number, number]> = [
    [0, -44],
    [38.1, -22],
    [38.1, 22],
    [0, 44],
    [-38.1, 22],
    [-38.1, -22],
  ];
  ctx.fillStyle = bg;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 12;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  innerPts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Precision COM crosshair
  ctx.lineWidth = 5;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.lineTo(0, -14);
  ctx.moveTo(0, 14);
  ctx.lineTo(0, 23);
  ctx.moveTo(-23, 0);
  ctx.lineTo(-14, 0);
  ctx.moveTo(14, 0);
  ctx.lineTo(23, 0);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawTitleBlock(
  ctx: CanvasRenderingContext2D,
  project: DroneProject,
  analysis: AnalysisSnapshot,
  rect: Rect
): void {
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  const headerH = 68;
  ctx.fillStyle = '#000000';
  ctx.fillRect(rect.x, rect.y, rect.w, headerH);
  drawAeroGridEmblem(ctx, rect.x + 36, rect.y + headerH / 2, 44, true);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 22px ${SANS_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('AEROGRID 2D // ENGINEERING BLUEPRINT', rect.x + 70, rect.y + 24);
  ctx.font = `500 14px ${MONO_FONT}`;
  ctx.fillText(
    `${project.name.toUpperCase()}  ·  PRESET: ${project.presetId.toUpperCase()}`,
    rect.x + 70,
    rect.y + 50
  );

  const cells: Array<{ label: string; value: string }> = [
    { label: 'AUW (g)', value: `${analysis.auwG.toFixed(1)} g` },
    { label: 'COM-COT', value: `${analysis.comCotOffsetMm.toFixed(2)} mm` },
    { label: 'T:W RATIO', value: `${analysis.twRatio.toFixed(2)} : 1` },
    {
      label: 'MIN SF',
      value:
        analysis.minSafetyFactor !== null && Number.isFinite(analysis.minSafetyFactor)
          ? analysis.minSafetyFactor.toFixed(2)
          : 'N/A',
    },
    { label: 'ALTITUDE ASL', value: `${project.environment.altitudeAslM.toFixed(0)} m` },
    {
      label: 'HOVER THROTTLE',
      value: Number.isFinite(analysis.hoverThrottlePct)
        ? `${analysis.hoverThrottlePct.toFixed(1)} %`
        : '—',
    },
  ];

  const gridY = rect.y + headerH;
  const footH = 64;
  const gridH = rect.h - headerH - footH;
  const cols = 2;
  const rows = 3;
  const cellW = rect.w / cols;
  const cellH = gridH / rows;

  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.5;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const cx = rect.x + c * cellW;
      const cy = gridY + r * cellH;
      ctx.strokeRect(cx, cy, cellW, cellH);

      const item = cells[idx];
      ctx.fillStyle = '#000000';
      ctx.font = `600 12px ${MONO_FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(item.label, cx + 16, cy + 14);

      ctx.font = `700 26px ${MONO_FONT}`;
      ctx.textBaseline = 'bottom';
      ctx.fillText(item.value, cx + 16, cy + cellH - 14);
    }
  }

  // Footer legend + status pill
  const footY = rect.y + rect.h - footH;
  ctx.strokeRect(rect.x, footY, rect.w, footH);
  drawComSymbol(ctx, rect.x + 30, footY + footH / 2);
  ctx.fillStyle = '#000000';
  ctx.font = `600 14px ${MONO_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('COM', rect.x + 52, footY + footH / 2);

  drawCotSymbol(ctx, rect.x + 122, footY + footH / 2);
  ctx.fillText('COT', rect.x + 142, footY + footH / 2);

  const warnings: string[] = [];
  if (analysis.chassis.isSelfIntersecting) warnings.push('SELF-INTERSECT');
  if (analysis.chassis.overhangIds.length > 0) {
    warnings.push(`OVERHANG ×${analysis.chassis.overhangIds.length}`);
  }
  if (analysis.propClips.length > 0) {
    warnings.push(`PROP CLIP ×${analysis.propClips.length}`);
  }
  if (analysis.minSafetyFactor !== null && analysis.minSafetyFactor < 2.0) {
    warnings.push('LOW SF');
  }
  if (analysis.unstableHover) warnings.push('UNSTABLE');

  const statusText = warnings.length > 0 ? warnings.join(' / ') : 'NOMINAL';
  drawInvertedPill(ctx, statusText, rect.x + rect.w - 130, footY + footH / 2, true);
  ctx.restore();
}

export async function renderBlueprintCanvas(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  projection: 'SIDE_YZ' | 'FRONT_XZ' = 'SIDE_YZ',
  showAnnotations = true
): Promise<HTMLCanvasElement | null> {
  await loadPartSvgs();
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const margin = 40;
  const innerMargin = 48;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.strokeRect(margin, margin, WIDTH - margin * 2, HEIGHT - margin * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(
    innerMargin,
    innerMargin,
    WIDTH - innerMargin * 2,
    HEIGHT - innerMargin * 2
  );

  const contentX = innerMargin;
  const contentY = innerMargin;
  const contentW = WIDTH - innerMargin * 2;
  const contentH = HEIGHT - innerMargin * 2;

  const rightColW = 672;
  const mainW = contentW - rightColW;
  const sideViewH = 1012;
  const titleBlockH = contentH - sideViewH;
  const headerH = 38;

  // Panel dividers
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentX + mainW, contentY);
  ctx.lineTo(contentX + mainW, contentY + contentH);
  ctx.moveTo(contentX + mainW, contentY + sideViewH);
  ctx.lineTo(contentX + contentW, contentY + sideViewH);
  ctx.stroke();

  // VIEW A // TOP-DOWN PLAN (XY)
  ctx.fillStyle = '#000000';
  ctx.fillRect(contentX, contentY, mainW, headerH);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 16px ${MONO_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('VIEW A // TOP-DOWN PLAN (XY)', contentX + 16, contentY + headerH / 2);

  const topPanelW = mainW;
  const topPanelH = contentH - headerH;
  const topCam = computeTopDownExportCamera(project, topPanelW, topPanelH);
  ctx.save();
  ctx.translate(contentX, contentY + headerH);
  ctx.beginPath();
  ctx.rect(0, 0, topPanelW, topPanelH);
  ctx.clip();
  renderTopDownScene(ctx, project, analysis, {
    width: topPanelW,
    height: topPanelH,
    camera: topCam,
    gridSnapMm: 5,
    showAnnotations,
    isExport: true,
    getSvg: getPartSvgImage,
  });
  ctx.restore();

  // VIEW B // SIDE ELEVATION (YZ) or FRONT ELEVATION (XZ)
  const viewBTitle =
    projection === 'SIDE_YZ'
      ? 'VIEW B // SIDE ELEVATION (YZ)'
      : 'VIEW B // FRONT ELEVATION (XZ)';
  const elevX = contentX + mainW;
  ctx.fillStyle = '#000000';
  ctx.fillRect(elevX, contentY, rightColW, headerH);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 16px ${MONO_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(viewBTitle, elevX + 16, contentY + headerH / 2);

  const elevPanelH = sideViewH - headerH;
  const elevCam = computeElevationExportCamera(project, projection, rightColW, elevPanelH);
  ctx.save();
  ctx.translate(elevX, contentY + headerH);
  ctx.beginPath();
  ctx.rect(0, 0, rightColW, elevPanelH);
  ctx.clip();
  renderElevationScene(ctx, project, analysis, {
    width: rightColW,
    height: elevPanelH,
    groundY: elevPanelH - 48,
    camera: elevCam,
    projection,
    gridSnapMm: 5,
    isExport: true,
    getSvg: getPartSvgImage,
  });
  ctx.restore();

  drawTitleBlock(ctx, project, analysis, {
    x: elevX,
    y: contentY + sideViewH,
    w: rightColW,
    h: titleBlockH,
  });

  return canvas;
}

export async function exportBlueprintPng(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  projection: 'SIDE_YZ' | 'FRONT_XZ' = 'SIDE_YZ',
  showAnnotations = true
): Promise<void> {
  const canvas = await renderBlueprintCanvas(
    project,
    analysis,
    projection,
    showAnnotations
  );
  if (!canvas) return;

  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'aerogrid-project';
  const filename = `${slug}-blueprint.png`;

  const triggerDownload = (url: string, revoke: boolean) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (revoke) {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  };

  if (typeof canvas.toBlob === 'function') {
    canvas.toBlob((blob) => {
      if (blob) {
        triggerDownload(URL.createObjectURL(blob), true);
      } else {
        triggerDownload(canvas.toDataURL('image/png'), false);
      }
    }, 'image/png');
  } else {
    triggerDownload(canvas.toDataURL('image/png'), false);
  }
}
