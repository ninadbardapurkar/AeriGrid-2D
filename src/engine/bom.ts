import {
  ARM_MATERIALS,
  DEFAULT_FRAME_COST_PER_KG_INR,
  mapLegacyMaterialToArmMaterial,
  PROPELLER_MATERIALS,
  resolveMaterialsMap,
} from './presets';
import {
  AnalysisSnapshot,
  MaterialId,
  PartCategory,
  ProjectState,
} from './types';

export interface BomLineItem {
  key: string;
  name: string;
  kind: PartCategory;
  componentIds: string[];
  quantity: number;
  unitMassG: number;
  totalMassG: number;
  unitPriceInr: number | null;
  lineTotalInr: number | null;
  vendorName: string;
  marketUrl: string | null;
}

export interface BomSummary {
  lines: BomLineItem[];
  totalPartsCount: number;
  frameMaterialId: MaterialId;
  frameMaterialLabel: string;
  frameMassG: number;
  frameCostPerKgInr: number;
  frameMaterialCostInr: number;
  componentsSubtotalInr: number;
  totalBuildCostInr: number;
  missingPriceCount: number;
  missingLinkCount: number;
  armMaterialLabel: string;
  propellerMaterialLabel: string;
  propellerCode: string;
  propellerDurabilityNote: string;
  detachedPropCount: number;
}

export function sanitizeMarketUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `₹${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(safe)}`;
}

export function resolveFrameMaterialCostSpec(project: ProjectState): {
  materialId: MaterialId;
  materialLabel: string;
  ratePerKgInr: number;
} {
  const materialId: MaterialId =
    project.chassis?.materialId ?? project.arms[0]?.material ?? 'CF_TUBE';
  const materials = resolveMaterialsMap(project.customMaterial);
  const materialLabel = materials[materialId]?.label ?? materialId;
  const defaultRate = DEFAULT_FRAME_COST_PER_KG_INR[materialId] ?? 1500;
  const ratePerKgInr =
    project.frameCostPerKgInr !== undefined &&
    Number.isFinite(project.frameCostPerKgInr) &&
    project.frameCostPerKgInr >= 0
      ? project.frameCostPerKgInr
      : defaultRate;

  return {
    materialId,
    materialLabel,
    ratePerKgInr,
  };
}

export function buildBomSummary(
  project: ProjectState,
  analysis: AnalysisSnapshot
): BomSummary {
  const groups = new Map<string, BomLineItem>();
  let missingPriceCount = 0;
  let missingLinkCount = 0;

  for (const comp of project.components) {
    const normalizedName = comp.name.trim().toLowerCase() || comp.category;
    const kind = comp.category;
    const validPrice =
      comp.unitPriceInr !== undefined &&
      comp.unitPriceInr !== null &&
      Number.isFinite(comp.unitPriceInr) &&
      comp.unitPriceInr >= 0
        ? comp.unitPriceInr
        : null;
    const marketUrl = sanitizeMarketUrl(comp.marketUrl);
    const vendorName = (comp.vendorName ?? '').trim();

    if (validPrice === null) {
      missingPriceCount += 1;
    }
    if (marketUrl === null) {
      missingLinkCount += 1;
    }

    const key = `${normalizedName}::${kind}::${validPrice ?? -1}::${marketUrl ?? ''}`;
    const existing = groups.get(key);

    if (existing) {
      existing.componentIds.push(comp.id);
      existing.quantity += 1;
      existing.totalMassG += comp.massG;
      if (validPrice !== null) {
        existing.lineTotalInr = validPrice * existing.quantity;
      }
      if (!existing.vendorName && vendorName) {
        existing.vendorName = vendorName;
      }
    } else {
      groups.set(key, {
        key,
        name: comp.name.trim() || comp.category.toUpperCase(),
        kind,
        componentIds: [comp.id],
        quantity: 1,
        unitMassG: comp.massG,
        totalMassG: comp.massG,
        unitPriceInr: validPrice,
        lineTotalInr: validPrice !== null ? validPrice : null,
        vendorName,
        marketUrl,
      });
    }
  }

  const lines = [...groups.values()];
  const componentsSubtotalInr = lines.reduce(
    (sum, line) => sum + (line.lineTotalInr ?? 0),
    0
  );

  const frameSpec = resolveFrameMaterialCostSpec(project);
  const armMatId =
    project.armMaterial ?? mapLegacyMaterialToArmMaterial(project.arms[0]?.material);
  const armMatSpec = ARM_MATERIALS[armMatId];
  const propMatSpec =
    PROPELLER_MATERIALS[project.propellerMaterial ?? 'glass_filled_nylon'];
  const motors = project.components.filter((c) => c.category === 'motor');
  const meanPropMm =
    motors.length > 0
      ? motors.reduce((s, m) => s + (m.propDiameterMm ?? 254), 0) / motors.length
      : 254;
  const propInRounded = Math.max(3, Math.round(meanPropMm / 25.4));
  const propellerCode = `${propInRounded}45`;
  const detachedPropCount = analysis.detachedPropMotorIds.length;
  const frameMassG = Number.isFinite(analysis.frameMassG)
    ? analysis.frameMassG
    : 0;
  const frameMaterialCostInr = Math.round(
    (frameMassG / 1000) * frameSpec.ratePerKgInr
  );

  const totalBuildCostInr = componentsSubtotalInr + frameMaterialCostInr;

  return {
    lines,
    totalPartsCount: project.components.length,
    frameMaterialId: frameSpec.materialId,
    frameMaterialLabel: frameSpec.materialLabel,
    frameMassG,
    frameCostPerKgInr: frameSpec.ratePerKgInr,
    frameMaterialCostInr,
    componentsSubtotalInr,
    totalBuildCostInr,
    missingPriceCount,
    missingLinkCount,
    armMaterialLabel: `${armMatSpec.label} (${armMatSpec.densityGPerCm3.toFixed(2)} g/cm³, ${armMatSpec.stiffnessRating})`,
    propellerMaterialLabel: propMatSpec.label,
    propellerCode,
    propellerDurabilityNote: `${propMatSpec.durabilityNote}; ${propMatSpec.flexNote}`,
    detachedPropCount,
  };
}

function escapeCsvCell(raw: string | number): string {
  let str = typeof raw === 'number' ? String(raw) : raw;
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBomCsv(summary: BomSummary, projectName: string): string {
  const headers = [
    'Item',
    'Category',
    'Qty',
    'Unit Mass (g)',
    'Total Mass (g)',
    'Est. Unit (INR)',
    'Line Total (INR)',
    'Vendor',
    'Market Link',
  ];

  const rows: Array<Array<string | number>> = [headers];

  for (const line of summary.lines) {
    rows.push([
      line.name,
      line.kind.toUpperCase(),
      line.quantity,
      Number(line.unitMassG.toFixed(1)),
      Number(line.totalMassG.toFixed(1)),
      line.unitPriceInr !== null ? Math.round(line.unitPriceInr) : 'N/A',
      line.lineTotalInr !== null ? Math.round(line.lineTotalInr) : 'N/A',
      line.vendorName || '—',
      line.marketUrl ?? '',
    ]);
  }

  rows.push([
    `FRAME RAW MATERIAL (${summary.frameMaterialLabel})`,
    'FRAME',
    1,
    Number(summary.frameMassG.toFixed(1)),
    Number(summary.frameMassG.toFixed(1)),
    `${Math.round(summary.frameCostPerKgInr)}/kg`,
    summary.frameMaterialCostInr,
    'Raw Stock',
    '',
  ]);

  const totalMassG =
    summary.lines.reduce((s, l) => s + l.totalMassG, 0) + summary.frameMassG;

  rows.push([
    `TOTAL (${projectName})`,
    'ALL',
    summary.totalPartsCount,
    '—',
    Number(totalMassG.toFixed(1)),
    '—',
    summary.totalBuildCostInr,
    '—',
    '—',
  ]);

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportBomMarkdown(
  summary: BomSummary,
  projectName: string
): string {
  const lines: string[] = [
    `# ${projectName} — Bill of Materials`,
    '',
    '| Item | Qty | Mass (g) | Est. Total (INR) | Vendor / Link |',
    '| --- | ---: | ---: | ---: | --- |',
  ];

  for (const item of summary.lines) {
    const price =
      item.lineTotalInr !== null ? formatInr(item.lineTotalInr) : 'N/A';
    const vendor = item.vendorName || 'Link';
    const source = item.marketUrl ? `[${vendor}](${item.marketUrl})` : vendor || '—';
    lines.push(
      `| ${item.name} | ${item.quantity} | ${item.totalMassG.toFixed(0)}g | ${price} | ${source} |`
    );
  }

  lines.push(
    `| FRAME RAW MATERIAL (${summary.frameMaterialLabel}) | 1 | ${summary.frameMassG.toFixed(0)}g | ${formatInr(summary.frameMaterialCostInr)} | ${formatInr(summary.frameCostPerKgInr)}/kg |`
  );
  lines.push('');
  lines.push(
    `**EST. BUILD TOTAL:** ${formatInr(summary.totalBuildCostInr)} (${summary.totalPartsCount} parts)`
  );

  return lines.join('\n');
}
