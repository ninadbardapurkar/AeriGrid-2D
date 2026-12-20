import React, { useMemo, useState } from 'react';
import {
  buildBomSummary,
  exportBomCsv,
  exportBomMarkdown,
  formatInr,
} from '../engine/bom';
import { useProjectStore } from '../store/useProjectStore';
import { canAccessFeature } from '../engine/entitlements';
import { useAuthStore } from '../store/useAuthStore';

export const BomDrawer: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const bomDrawerOpen = useProjectStore((s) => s.bomDrawerOpen);
  const setBomDrawerOpen = useProjectStore((s) => s.setBomDrawerOpen);
  const selectPart = useProjectStore((s) => s.selectPart);
  const setFrameCostPerKgInr = useProjectStore((s) => s.setFrameCostPerKgInr);

  const [copiedMd, setCopiedMd] = useState(false);

  const summary = useMemo(
    () => buildBomSummary(project, analysis),
    [project, analysis]
  );

  if (!bomDrawerOpen) return null;

  const stopPointer = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const handleExportCsv = () => {
    const { user, isPro, openUpgradeModal } = useAuthStore.getState();
    const access = canAccessFeature(
      { isSignedIn: Boolean(user), isPro },
      'bom_csv'
    );
    if (!access.allowed) {
      openUpgradeModal('bom_csv');
      return;
    }
    const csv = exportBomCsv(summary, project.name);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug =
      project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'aerogrid';
    a.href = url;
    a.download = `${slug}-bom.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    const md = exportBomMarkdown(summary, project.name);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts; ignore silently
    }
  };

  return (
    <section
      aria-label="Bill of Materials Drawer"
      onPointerDown={stopPointer}
      onPointerMove={stopPointer}
      onPointerUp={stopPointer}
      onMouseDown={stopPointer}
      onClick={stopPointer}
      onWheel={stopPointer}
      className="absolute inset-0 z-40 flex flex-col bg-white text-black border border-black font-mono"
    >
      {/* Drawer Header */}
      <div className="shrink-0 flex items-center justify-between border-b border-black bg-black text-white px-2.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-bold uppercase tracking-wider">
            BILL OF MATERIALS
          </span>
          <span className="border border-white px-1 py-0 text-[9px] uppercase tracking-wider">
            {summary.totalPartsCount} PARTS
          </span>
        </div>
        <button
          type="button"
          onClick={() => setBomDrawerOpen(false)}
          className="border border-white bg-black px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white hover:bg-white hover:text-black"
        >
          [ × CLOSE ]
        </button>
      </div>

      {/* Top KPI Bar */}
      <div className="shrink-0 border-b border-black bg-white px-2.5 py-2 space-y-1">
        <div className="grid grid-cols-2 border border-black divide-x divide-black">
          <div className="p-2">
            <div className="text-[9px] uppercase tracking-wider text-black/60">
              EST. BUILD TOTAL (₹)
            </div>
            <div className="text-base font-bold tabular-nums leading-tight">
              {formatInr(summary.totalBuildCostInr)}
            </div>
          </div>
          <div className="p-2">
            <div className="text-[9px] uppercase tracking-wider text-black/60">
              PARTS COUNT
            </div>
            <div className="text-base font-bold tabular-nums leading-tight">
              {summary.totalPartsCount}
              {summary.missingPriceCount > 0 && (
                <span className="ml-1.5 text-[9.5px] font-semibold text-black/70">
                  ({summary.missingPriceCount} UNPRICED)
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-[9px] uppercase tracking-wider text-black/60">
          ESTIMATED MARKET PRICES · EDITABLE PER PART
        </div>
      </div>

      {/* Scrollable BOM Table */}
      <div className="flex-1 min-h-0 overflow-y-auto cad-scroll">
        <table className="w-full border-collapse text-[10px] tabular-nums">
          <thead className="sticky top-0 bg-white border-b border-black z-10">
            <tr className="bg-black/5 text-[9px] uppercase tracking-wider">
              <th className="py-1.5 px-2 text-left font-semibold">ITEM</th>
              <th className="py-1.5 px-1 text-right font-semibold">QTY</th>
              <th className="py-1.5 px-1 text-right font-semibold">MASS</th>
              <th className="py-1.5 px-1.5 text-right font-semibold">
                UNIT / TOTAL
              </th>
              <th className="py-1.5 px-2 text-right font-semibold">SRC</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/20">
            {summary.lines.map((line) => (
              <tr key={line.key} className="hover:bg-black/5">
                <td className="py-1.5 px-2 align-top">
                  <button
                    type="button"
                    onClick={() => {
                      if (line.componentIds[0]) {
                        selectPart(line.componentIds[0], 'component');
                        setBomDrawerOpen(false);
                      }
                    }}
                    className="text-left font-semibold hover:underline leading-tight"
                    title="Select part on canvas & inspect"
                  >
                    {line.name}
                  </button>
                  <div className="text-[8.5px] uppercase tracking-wider text-black/60">
                    {line.kind}
                    {line.vendorName ? ` · ${line.vendorName}` : ''}
                  </div>
                </td>
                <td className="py-1.5 px-1 text-right align-top font-semibold">
                  {line.quantity}
                </td>
                <td className="py-1.5 px-1 text-right align-top text-black/80">
                  {line.totalMassG.toFixed(0)}g
                </td>
                <td className="py-1.5 px-1.5 text-right align-top">
                  <div className="font-semibold">
                    {line.lineTotalInr !== null
                      ? formatInr(line.lineTotalInr)
                      : 'N/A'}
                  </div>
                  {line.quantity > 1 && line.unitPriceInr !== null && (
                    <div className="text-[8.5px] text-black/60">
                      @{formatInr(line.unitPriceInr)}
                    </div>
                  )}
                </td>
                <td className="py-1.5 px-2 text-right align-top whitespace-nowrap">
                  {line.marketUrl ? (
                    <a
                      href={line.marketUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block border border-black bg-white px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
                    >
                      [ BUY ↗ ]
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (line.componentIds[0]) {
                          selectPart(line.componentIds[0], 'component');
                          setBomDrawerOpen(false);
                        }
                      }}
                      className="inline-block border border-black/50 bg-white px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-black/80 hover:border-black hover:bg-black hover:text-white"
                    >
                      [ + ADD LINK ]
                    </button>
                  )}
                </td>
              </tr>
            ))}

            {/* Dedicated Frame Material Row */}
            <tr className="border-t border-black bg-black/5">
              <td className="py-2 px-2 align-top">
                <div className="font-bold uppercase leading-tight">
                  FRAME RAW MATERIAL
                </div>
                <div className="text-[8.5px] uppercase tracking-wider text-black/70">
                  {summary.frameMaterialLabel} · FRAME{' '}
                  {summary.frameMassG.toFixed(0)}g
                </div>
              </td>
              <td className="py-2 px-1 text-right align-top font-semibold">
                1
              </td>
              <td className="py-2 px-1 text-right align-top text-black/80">
                {summary.frameMassG.toFixed(0)}g
              </td>
              <td className="py-2 px-1.5 text-right align-top">
                <div className="font-bold">
                  {formatInr(summary.frameMaterialCostInr)}
                </div>
              </td>
              <td className="py-2 px-2 text-right align-top">
                <label className="inline-flex items-center gap-0.5">
                  <input
                    type="number"
                    min={0}
                    step={50}
                    aria-label="Frame Cost Per Kg INR"
                    value={Math.round(summary.frameCostPerKgInr)}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      if (!Number.isNaN(parsed)) {
                        setFrameCostPerKgInr(Math.max(0, parsed));
                      }
                    }}
                    className="w-12 border border-black bg-white px-1 py-0.5 text-right text-[9.5px] tabular-nums focus:outline-none"
                  />
                  <span className="text-[8.5px] text-black/70">₹/KG</span>
                </label>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Footer Actions */}
      <footer className="shrink-0 border-t border-black bg-white px-2.5 py-2">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="border border-black bg-black py-1.5 text-[9.5px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
          >
            [ EXPORT BOM CSV ]
          </button>
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="border border-black bg-white py-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
          >
            {copiedMd ? '[ COPIED MARKDOWN ]' : '[ COPY BOM MARKDOWN ]'}
          </button>
        </div>
      </footer>
    </section>
  );
};
