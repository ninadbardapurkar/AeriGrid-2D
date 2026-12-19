import React from 'react';
import { useProjectStore } from '../store/useProjectStore';

export const StressLegend: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const selectedId = useProjectStore((s) => s.selectedId);
  const selectedKind = useProjectStore((s) => s.selectedKind);

  if (!selectedId) return null;

  let targetArmId: string | null = null;
  if (selectedKind === 'arm') {
    targetArmId = selectedId;
  } else if (selectedKind === 'component') {
    const comp = project.components.find((c) => c.id === selectedId);
    if (comp?.category === 'motor') {
      targetArmId =
        project.arms.find((a) => a.motorId === comp.id)?.id ?? null;
    }
  }

  if (!targetArmId) return null;

  const armAnalysis = analysis.armAnalyses.find((a) => a.armId === targetArmId);
  if (!armAnalysis) return null;

  const hasYield = armAnalysis.safetyFactor !== null;

  return (
    <div
      aria-label="Arm Stress Legend"
      className="pointer-events-none absolute bottom-4 right-4 z-30 border border-black bg-white px-2.5 py-2 font-mono text-[10px] tabular-nums text-black select-none"
    >
      <div className="font-semibold uppercase tracking-wider">
        {hasYield
          ? `${armAnalysis.name} · ROOT σ: ${armAnalysis.bendingStressMPa.toFixed(1)} MPa · SF: ${armAnalysis.safetyFactor!.toFixed(2)}`
          : `${armAnalysis.name} · CUSTOM MATERIAL · NO YIELD SPEC`}
      </div>
      {hasYield && (
        <div className="mt-1.5">
          <div
            className="h-2 w-full border border-black"
            style={{
              background:
                'linear-gradient(90deg, #F0F0F0 0%, #BEBEBE 29.4%, #595959 58.8%, #000000 100%)',
            }}
          />
          <div className="mt-0.5 flex items-center justify-between text-[9px] uppercase tracking-wider text-black/70">
            <span>LOW</span>
            <span>YIELD (100%)</span>
          </div>
        </div>
      )}
    </div>
  );
};
