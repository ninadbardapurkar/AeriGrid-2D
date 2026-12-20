import { describe, expect, it } from 'vitest';
import { buildBomSummary, exportBomCsv, sanitizeMarketUrl } from './bom';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';

describe('bom engine', () => {
  it('Test 1 (sanitizeMarketUrl): accepts http(s) URLs and rejects unsafe or malformed strings', () => {
    expect(sanitizeMarketUrl('https://robu.in/?s=A2212+1000KV')).toBe(
      'https://robu.in/?s=A2212+1000KV'
    );
    expect(sanitizeMarketUrl('  http://flyrobo.in/item/123  ')).toBe(
      'http://flyrobo.in/item/123'
    );
    expect(sanitizeMarketUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeMarketUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeMarketUrl('')).toBeNull();
    expect(sanitizeMarketUrl('   ')).toBeNull();
    expect(sanitizeMarketUrl('not a valid url')).toBeNull();
  });

  it('Test 2 (Grouping & Totals): groups 3 identical A2212 1000KV motors into qty 3, lineTotalInr 1380, and sums components + frameMaterialCostInr', () => {
    const project = createPresetProject('edhitha-y3-120');
    project.components = [
      {
        id: 'm1',
        name: 'A2212 1000KV',
        category: 'motor',
        x: -100,
        y: 80,
        z: 70,
        rotationDeg: 0,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 26,
        massG: 62,
        peakThrustG: 800,
        propDiameterMm: 254,
        spinDirection: 'CW',
        unitPriceInr: 460,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=A2212+1000KV',
      },
      {
        id: 'm2',
        name: 'A2212 1000KV',
        category: 'motor',
        x: 100,
        y: 80,
        z: 70,
        rotationDeg: 0,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 26,
        massG: 62,
        peakThrustG: 800,
        propDiameterMm: 254,
        spinDirection: 'CCW',
        unitPriceInr: 460,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=A2212+1000KV',
      },
      {
        id: 'm3',
        name: 'A2212 1000KV',
        category: 'motor',
        x: 0,
        y: -140,
        z: 70,
        rotationDeg: 180,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 26,
        massG: 62,
        peakThrustG: 800,
        propDiameterMm: 254,
        spinDirection: 'CCW',
        unitPriceInr: 460,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=A2212+1000KV',
      },
      {
        id: 'fc-only',
        name: 'Pixhawk 2.4.8',
        category: 'fc',
        x: 0,
        y: 0,
        z: 70,
        rotationDeg: 0,
        widthMm: 50,
        lengthMm: 81.5,
        heightMm: 15.5,
        massG: 38,
        unitPriceInr: 5500,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=Pixhawk+2.4.8',
      },
    ];

    const analysis = analyzeProject(project);
    const summary = buildBomSummary(project, analysis);

    const motorLine = summary.lines.find((l) => l.name === 'A2212 1000KV');
    expect(motorLine).toBeDefined();
    expect(motorLine!.quantity).toBe(3);
    expect(motorLine!.lineTotalInr).toBe(1380);
    expect(summary.componentsSubtotalInr).toBe(1380 + 5500);
    expect(summary.totalBuildCostInr).toBe(
      summary.componentsSubtotalInr + summary.frameMaterialCostInr
    );
  });

  it('Test 3 (Missing Prices): null unitPriceInr increments missingPriceCount without producing NaN', () => {
    const project = createPresetProject('edhitha-y3-120');
    project.components.push({
      id: 'custom-unpriced',
      name: 'Custom Lidar Bracket',
      category: 'custom',
      x: 0,
      y: 0,
      z: 40,
      rotationDeg: 0,
      widthMm: 20,
      lengthMm: 20,
      heightMm: 10,
      massG: 15,
      unitPriceInr: null,
    });

    const analysis = analyzeProject(project);
    const summary = buildBomSummary(project, analysis);

    expect(summary.missingPriceCount).toBe(1);
    expect(Number.isNaN(summary.totalBuildCostInr)).toBe(false);
    expect(Number.isFinite(summary.totalBuildCostInr)).toBe(true);
    const customLine = summary.lines.find(
      (l) => l.name === 'Custom Lidar Bracket'
    );
    expect(customLine?.lineTotalInr).toBeNull();
  });

  it('Test 4 (exportBomCsv): outputs valid headers, escapes commas/quotes, and neutralizes formula injection', () => {
    const project = createPresetProject('edhitha-y3-120');
    project.components = [
      {
        id: 'evil-part',
        name: "=CMD|'/C calc'!A0",
        category: 'custom',
        x: 0,
        y: 0,
        z: 40,
        rotationDeg: 0,
        widthMm: 20,
        lengthMm: 20,
        heightMm: 10,
        massG: 12,
        unitPriceInr: 250,
        vendorName: 'Test, "Special" Vendor',
        marketUrl: 'https://robu.in/',
      },
    ];

    const analysis = analyzeProject(project);
    const summary = buildBomSummary(project, analysis);
    const csv = exportBomCsv(summary, 'Test, "Drone"');

    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      'Item,Category,Qty,Unit Mass (g),Total Mass (g),Est. Unit (INR),Line Total (INR),Vendor,Market Link'
    );
    expect(lines[1]).toContain("'=CMD|'/C calc'!A0");
    expect(lines[1]).toContain('"Test, ""Special"" Vendor"');
    expect(lines[lines.length - 1]).toContain('"TOTAL (Test, ""Drone"")"');
  });
});
