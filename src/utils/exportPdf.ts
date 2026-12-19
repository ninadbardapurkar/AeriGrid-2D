import { jsPDF } from 'jspdf';
import { AnalysisSnapshot, DroneProject } from '../engine/types';
import { renderBlueprintCanvas } from './exportBlueprint';

/**
 * Exports a 2-page monochrome (#FFFFFF / #000000) A4 Landscape engineering PDF:
 * - Page 1: Composite Top-Down + Elevation + Title Block blueprint
 * - Page 2: Full Engineering Specification, Equilibrium, Bending Stress & BOM tables
 */
export async function exportProjectPdf(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  projection: 'SIDE_YZ' | 'FRONT_XZ' = 'SIDE_YZ'
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 297mm
  const pageH = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 10;

  // Page 1: Blueprint Sheet
  const canvas = await renderBlueprintCanvas(project, analysis, projection);
  if (canvas) {
    const imgData = canvas.toDataURL('image/png');
    const maxW = pageW - margin * 2;
    const maxH = pageH - margin * 2;
    const aspect = canvas.width / canvas.height;
    let drawW = maxW;
    let drawH = drawW / aspect;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * aspect;
    }
    const drawX = (pageW - drawW) / 2;
    const drawY = (pageH - drawH) / 2;
    doc.addImage(imgData, 'PNG', drawX, drawY, drawW, drawH);
  }

  // Page 2: Engineering Specification & BOM
  doc.addPage('a4', 'landscape');
  doc.setDrawColor(0, 0, 0);
  doc.setTextColor(0, 0, 0);
  doc.setLineWidth(0.4);
  doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);

  // Header bar
  doc.setFillColor(0, 0, 0);
  doc.rect(margin, margin, pageW - margin * 2, 11, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(
    `AEROGRID 2D // ENGINEERING SPECIFICATION — ${project.name.toUpperCase()}`,
    margin + 4,
    margin + 7
  );

  doc.setTextColor(0, 0, 0);
  let y = margin + 17;

  const drawSectionHeader = (title: string, x: number, curY: number, w: number): number => {
    doc.setFont('courier', 'bold');
    doc.setFontSize(8.5);
    doc.text(title, x, curY);
    doc.setLineWidth(0.3);
    doc.line(x, curY + 1.5, x + w, curY + 1.5);
    return curY + 5.5;
  };

  // Left Column: Telemetry + Chassis + Environment
  const col1X = margin + 4;
  const col1W = 128;
  const col2X = margin + 138;
  const col2W = pageW - margin * 2 - 142;

  let y1 = drawSectionHeader('1. TELEMETRY & ENVIRONMENT', col1X, y, col1W);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);

  const warnings: string[] = [];
  if (analysis.chassis.isSelfIntersecting) warnings.push('SELF-INTERSECT');
  if (analysis.chassis.overhangIds.length > 0) {
    warnings.push(`OVERHANG x${analysis.chassis.overhangIds.length}`);
  }
  if (analysis.propClips.length > 0) warnings.push(`PROP CLIP x${analysis.propClips.length}`);
  if (analysis.minSafetyFactor !== null && analysis.minSafetyFactor < 2.0) {
    warnings.push('LOW SF');
  }
  if (analysis.unstableHover) warnings.push('UNSTABLE HOVER');

  const summaryRows: Array<[string, string]> = [
    ['AUW / FRAME MASS', `${analysis.auwG.toFixed(1)} g / ${analysis.frameMassG.toFixed(1)} g`],
    [
      'COM (X, Y, Z)',
      `(${analysis.com.x.toFixed(1)}, ${analysis.com.y.toFixed(1)}, ${analysis.com.z.toFixed(1)}) mm`,
    ],
    ['COT (X, Y)', `(${analysis.cot.x.toFixed(1)}, ${analysis.cot.y.toFixed(1)}) mm`],
    ['COM-COT OFFSET', `${analysis.comCotOffsetMm.toFixed(2)} mm`],
    ['THRUST-TO-WEIGHT', `${analysis.twRatio.toFixed(2)} : 1`],
    ['HOVER THROTTLE', `${analysis.hoverThrottlePct.toFixed(1)} %`],
    [
      'MIN SAFETY FACTOR',
      analysis.minSafetyFactor !== null && Number.isFinite(analysis.minSafetyFactor)
        ? analysis.minSafetyFactor.toFixed(2)
        : 'N/A',
    ],
    [
      'ALT / SAG / BLOCK',
      `${project.environment.altitudeAslM} m / ${project.environment.voltageSagPct}% / ${project.environment.blockageDeratePct}%`,
    ],
    ['STATUS', warnings.length > 0 ? warnings.join(' | ') : 'NOMINAL'],
  ];

  for (const [k, v] of summaryRows) {
    doc.setFont('courier', 'bold');
    doc.text(k, col1X, y1);
    doc.setFont('courier', 'normal');
    doc.text(v, col1X + 46, y1);
    y1 += 4.3;
  }

  y1 += 3;
  y1 = drawSectionHeader('2. BASEPLATE / CHASSIS HUB', col1X, y1, col1W);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.8);
  const ch = project.chassis;
  if (ch) {
    const chRows: Array<[string, string]> = [
      ['PRESET / PLATES', `${ch.preset.toUpperCase()} · ${ch.plateCount} PLATE(S)`],
      [
        'AREA / PERIMETER',
        `${(analysis.chassis.areaMm2 / 100).toFixed(1)} cm2 / ${analysis.chassis.perimeterMm.toFixed(1)} mm`,
      ],
      ['HUB MASS / CUTOUTS', `${analysis.chassis.totalHubMassG.toFixed(1)} g / ${(ch.holes ?? []).length}`],
      [
        'MATERIAL / INFILL',
        `${ch.materialId} · ${Math.round(ch.infillFactor * 100)}% · ${ch.thicknessMm} mm`,
      ],
    ];
    for (const [k, v] of chRows) {
      doc.setFont('courier', 'bold');
      doc.text(k, col1X, y1);
      doc.setFont('courier', 'normal');
      doc.text(v, col1X + 46, y1);
      y1 += 4.3;
    }
  }

  y1 += 3;
  y1 = drawSectionHeader('3. STATIC HOVER EQUILIBRIUM', col1X, y1, col1W);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.text('MOTOR', col1X, y1);
  doc.text('HOVER (g)', col1X + 44, y1);
  doc.text('MAX EFF (g)', col1X + 74, y1);
  doc.text('DUTY (%)', col1X + 106, y1);
  y1 += 3.8;
  doc.setFont('courier', 'normal');
  for (const m of analysis.motorHoverStates) {
    doc.text(m.name.slice(0, 18), col1X, y1);
    doc.text(m.hoverThrustG.toFixed(0), col1X + 44, y1);
    doc.text(m.maxEffectiveThrustG.toFixed(0), col1X + 74, y1);
    doc.text(`${m.dutyPct.toFixed(1)}%`, col1X + 106, y1);
    y1 += 3.9;
  }

  // Right Column: Arm Bending + Component BOM
  let y2 = drawSectionHeader('4. CANTILEVER ARM BENDING (PURE BEAM)', col2X, y, col2W);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.text('ARM', col2X, y2);
  doc.text('L_EFF', col2X + 34, y2);
  doc.text('STRESS', col2X + 58, y2);
  doc.text('DEFL', col2X + 86, y2);
  doc.text('SF', col2X + 112, y2);
  y2 += 3.8;
  doc.setFont('courier', 'normal');
  for (const a of analysis.armAnalyses) {
    doc.text(a.name.slice(0, 14), col2X, y2);
    doc.text(`${a.unsupportedLengthMm.toFixed(1)}mm`, col2X + 34, y2);
    doc.text(`${a.bendingStressMPa.toFixed(1)}MPa`, col2X + 58, y2);
    doc.text(
      a.tipDeflectionMm !== null ? `${a.tipDeflectionMm.toFixed(2)}mm` : 'N/A',
      col2X + 86,
      y2
    );
    doc.text(
      a.safetyFactor !== null && Number.isFinite(a.safetyFactor)
        ? a.safetyFactor.toFixed(2)
        : 'N/A',
      col2X + 112,
      y2
    );
    y2 += 3.9;
  }

  y2 += 4;
  y2 = drawSectionHeader(
    `5. COMPONENT BILL OF MATERIALS (${project.components.length})`,
    col2X,
    y2,
    col2W
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.2);
  doc.text('PART', col2X, y2);
  doc.text('TYPE', col2X + 38, y2);
  doc.text('POSE (X,Y,Z)', col2X + 60, y2);
  doc.text('SIZE (mm)', col2X + 98, y2);
  doc.text('MASS', col2X + 126, y2);
  y2 += 3.8;
  doc.setFont('courier', 'normal');

  for (const c of project.components) {
    if (y2 > pageH - margin - 6) break;
    doc.text(c.name.slice(0, 16), col2X, y2);
    doc.text((c.customRole ?? c.category).toUpperCase().slice(0, 8), col2X + 38, y2);
    doc.text(`${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.z)}`, col2X + 60, y2);
    doc.text(`${c.widthMm}x${c.lengthMm}x${c.heightMm}`, col2X + 98, y2);
    doc.text(`${c.massG}g`, col2X + 126, y2);
    y2 += 3.8;
  }

  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'aerogrid-project';
  doc.save(`${slug}-spec.pdf`);
}
