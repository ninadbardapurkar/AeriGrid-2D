import React from 'react';
import { useProjectStore } from '../store/useProjectStore';

export const TelemetryMatrix: React.FC = () => {
  const analysis = useProjectStore((s) => s.analysis);

  const minSfText =
    analysis.minSafetyFactor !== null && Number.isFinite(analysis.minSafetyFactor)
      ? analysis.minSafetyFactor.toFixed(2)
      : 'N/A';

  const sfLow =
    analysis.minSafetyFactor !== null && analysis.minSafetyFactor < 2.0;
  const twLow = analysis.twRatio < 1.5 || analysis.unstableHover;
  const offsetHigh = analysis.comCotOffsetMm > 10;

  return (
    <section
      aria-label="Primary Telemetry"
      className="grid grid-cols-2 border-b border-black bg-white shrink-0"
    >
      {/* Cell 1: AUW (g) */}
      <div className="border-r border-b border-black px-3 py-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-black/70">
          <span>AUW (g)</span>
          <span>FRAME {analysis.frameMassG.toFixed(0)}g</span>
        </div>
        <div className="mt-0.5 font-mono text-lg font-semibold leading-tight tabular-nums text-black">
          {analysis.auwG.toFixed(0)}
        </div>
      </div>

      {/* Cell 2: COM-COT (mm) */}
      <div className="border-b border-black px-3 py-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-black/70">
          <span>COM-COT (mm)</span>
          {offsetHigh && (
            <span className="bg-black text-white px-1 py-0 text-[9px] font-semibold">
              OFFSET
            </span>
          )}
        </div>
        <div className="mt-0.5 font-mono text-lg font-semibold leading-tight tabular-nums text-black">
          {analysis.comCotOffsetMm.toFixed(1)}
        </div>
      </div>

      {/* Cell 3: T:W RATIO */}
      <div className="border-r border-black px-3 py-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-black/70">
          <span>T:W RATIO</span>
          {twLow && (
            <span className="bg-black text-white px-1 py-0 text-[9px] font-semibold">
              LOW
            </span>
          )}
        </div>
        <div className="mt-0.5 font-mono text-lg font-semibold leading-tight tabular-nums text-black">
          {analysis.twRatio.toFixed(2)}:1
        </div>
      </div>

      {/* Cell 4: MIN SF */}
      <div className="border-b border-black px-3 py-2">
        <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-black/70">
          <span>MIN SF</span>
          {sfLow && (
            <span className="bg-black text-white px-1 py-0 text-[9px] font-semibold">
              &lt;2.0
            </span>
          )}
        </div>
        <div className="mt-0.5 font-mono text-lg font-semibold leading-tight tabular-nums text-black">
          {minSfText}
        </div>
      </div>

      {/* Cell 5: FLIGHT TIME & PACK VOLTAGE */}
      <div className="border-r border-black px-3 py-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-wider text-black/70">
          <span>EST FLIGHT</span>
          <span>
            {analysis.electronics.batteryCellCount}S ·{' '}
            {analysis.electronics.saggedVoltageV.toFixed(1)}V
          </span>
        </div>
        <div className="mt-0.5 font-mono text-sm font-semibold leading-tight tabular-nums text-black">
          {analysis.electronics.estimatedFlightTimeMin.toFixed(1)} min
        </div>
      </div>

      {/* Cell 6: POWER & PRE-FLIGHT PROP STATUS */}
      <div className="px-3 py-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-mono uppercase tracking-wider text-black/70">
          <span>PACK DRAW</span>
          {analysis.detachedPropMotorIds.length > 0 && (
            <span className="bg-black text-white px-1 py-0 text-[8.5px] font-semibold">
              {analysis.detachedPropMotorIds.length} PROP DETACHED
            </span>
          )}
        </div>
        <div className="mt-0.5 font-mono text-sm font-semibold leading-tight tabular-nums text-black">
          {analysis.electronics.totalPowerWatts.toFixed(0)}W ·{' '}
          {analysis.electronics.totalCurrentAmps.toFixed(1)}A
        </div>
      </div>
    </section>
  );
};
