import React from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { VibrationPanel } from './VibrationPanel';
import { ArduPilotPanel } from './ArduPilotPanel';

export const SolverTab: React.FC = () => {
  const environment = useProjectStore((s) => s.project.environment);
  const analysis = useProjectStore((s) => s.analysis);
  const updateEnvironment = useProjectStore((s) => s.updateEnvironment);
  const selectPart = useProjectStore((s) => s.selectPart);

  return (
    <div className="p-3 space-y-4">
      {/* Environment & Derates — Compact 3-Column Row */}
      <div>
        <div className="mb-1.5 border-b border-black pb-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider">
            ENVIRONMENT &amp; DERATES
          </h2>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <label className="flex flex-col border border-black bg-white px-2 py-1">
            <span className="font-mono text-[9px] uppercase tracking-wider text-black/70">
              ALT ASL (m)
            </span>
            <input
              type="number"
              min={0}
              max={6000}
              step={50}
              value={environment.altitudeAslM}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) {
                  updateEnvironment({ altitudeAslM: Math.max(0, v) });
                }
              }}
              className="mt-0.5 w-full border-b border-black/40 bg-white py-0.5 text-right font-mono text-xs font-semibold tabular-nums text-black focus:border-black focus:outline-none"
            />
          </label>

          <label className="flex flex-col border border-black bg-white px-2 py-1">
            <span className="font-mono text-[9px] uppercase tracking-wider text-black/70">
              SAG (%)
            </span>
            <input
              type="number"
              min={0}
              max={50}
              step={1}
              value={environment.voltageSagPct}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) {
                  updateEnvironment({ voltageSagPct: Math.min(50, Math.max(0, v)) });
                }
              }}
              className="mt-0.5 w-full border-b border-black/40 bg-white py-0.5 text-right font-mono text-xs font-semibold tabular-nums text-black focus:border-black focus:outline-none"
            />
          </label>

          <label className="flex flex-col border border-black bg-white px-2 py-1">
            <span className="font-mono text-[9px] uppercase tracking-wider text-black/70">
              BLOCK (%)
            </span>
            <input
              type="number"
              min={0}
              max={50}
              step={1}
              value={environment.blockageDeratePct}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) {
                  updateEnvironment({ blockageDeratePct: Math.min(50, Math.max(0, v)) });
                }
              }}
              className="mt-0.5 w-full border-b border-black/40 bg-white py-0.5 text-right font-mono text-xs font-semibold tabular-nums text-black focus:border-black focus:outline-none"
            />
          </label>
        </div>
      </div>

      {/* Hover & Atmosphere Summary */}
      <div className="border border-black bg-white">
        <div className="flex items-center justify-between border-b border-black px-2.5 py-1.5">
          <span className="font-mono text-[10px] uppercase tracking-wider text-black/70">
            HOVER THROTTLE
          </span>
          <div className="flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums">
            {analysis.unstableHover && (
              <span className="bg-black px-1.5 py-0.5 text-[10px] text-white">
                UNSTABLE
              </span>
            )}
            <span>
              {Number.isFinite(analysis.hoverThrottlePct)
                ? `${analysis.hoverThrottlePct.toFixed(1)}%`
                : '—'}
            </span>
          </div>
        </div>
        <div className="grid grid-cols-3 divide-x divide-black font-mono text-[10px] tabular-nums">
          <div className="px-2 py-1.5">
            <div className="text-black/60">AIR ρ</div>
            <div className="font-semibold">
              {(analysis.airDensityRatio * 100).toFixed(1)}%
            </div>
          </div>
          <div className="px-2 py-1.5">
            <div className="text-black/60">EFF. FACTOR</div>
            <div className="font-semibold">
              {(analysis.effectiveDerateFactor * 100).toFixed(1)}%
            </div>
          </div>
          <div className="px-2 py-1.5">
            <div className="text-black/60">MAX THRUST</div>
            <div className="font-semibold">
              {analysis.totalEffectiveThrustG.toFixed(0)}g
            </div>
          </div>
        </div>
      </div>

      {/* Static Hover Equilibrium Table */}
      <div>
        <div className="mb-1.5 flex items-center justify-between border-b border-black pb-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider">
            STATIC HOVER EQUILIBRIUM
          </h2>
          <span className="font-mono text-[10px] text-black/60">
            {analysis.motorHoverStates.length} MOTORS
          </span>
        </div>
        <div className="border border-black">
          <div className="grid grid-cols-[1fr_72px_68px] border-b border-black bg-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
            <span>MOTOR</span>
            <span className="text-right">THRUST</span>
            <span className="text-right">DUTY</span>
          </div>
          {analysis.motorHoverStates.length === 0 ? (
            <div className="p-2 text-center font-mono text-[11px] text-black/60">
              NO MOTORS
            </div>
          ) : (
            <div className="divide-y divide-black">
              {analysis.motorHoverStates.map((m) => {
                const overloaded = m.dutyPct > 100;
                return (
                  <button
                    key={m.motorId}
                    type="button"
                    onClick={() => selectPart(m.motorId, 'component')}
                    className={`grid w-full grid-cols-[1fr_72px_68px] items-center px-2 py-1.5 text-left font-mono text-[11px] tabular-nums hover:bg-black/5 ${
                      overloaded ? 'alert-hatch' : 'bg-white'
                    }`}
                  >
                    <span className="truncate font-semibold bg-white/90 pr-1">
                      {m.name}
                    </span>
                    <span className="text-right bg-white/90">
                      {m.hoverThrustG.toFixed(0)}g
                    </span>
                    <span className="text-right">
                      <span
                        className={
                          overloaded
                            ? 'bg-black px-1 py-0.5 text-white font-semibold'
                            : 'bg-white/90'
                        }
                      >
                        {m.dutyPct.toFixed(1)}%
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Cantilever Arm Bending Stress */}
      <div>
        <div className="mb-1.5 flex items-center justify-between border-b border-black pb-1">
          <h2 className="font-display text-xs font-bold uppercase tracking-wider">
            CANTILEVER ARM BENDING
          </h2>
          <span className="font-mono text-[10px] text-black/60">
            {analysis.armAnalyses.length} ARMS
          </span>
        </div>
        <div className="border border-black">
          <div className="grid grid-cols-[1fr_64px_56px_74px] border-b border-black bg-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white">
            <span>ARM</span>
            <span className="text-right">STRESS</span>
            <span className="text-right">DEFL</span>
            <span className="text-right">SF</span>
          </div>
          {analysis.armAnalyses.length === 0 ? (
            <div className="p-2 text-center font-mono text-[11px] text-black/60">
              NO ARMS
            </div>
          ) : (
            <div className="divide-y divide-black">
              {analysis.armAnalyses.map((a) => {
                const noYield = a.safetyFactor === null;
                const lowSf = a.safetyFactor !== null && a.safetyFactor < 2.0;
                return (
                  <button
                    key={a.armId}
                    type="button"
                    onClick={() => selectPart(a.armId, 'arm')}
                    className={`grid w-full grid-cols-[1fr_64px_56px_74px] items-center px-2 py-1.5 text-left font-mono text-[11px] tabular-nums hover:bg-black/5 ${
                      lowSf ? 'alert-hatch' : 'bg-white'
                    }`}
                  >
                    <span className="truncate font-semibold bg-white/90 pr-1">
                      {a.name}
                    </span>
                    <span className="text-right bg-white/90">
                      {a.bendingStressMPa.toFixed(1)}
                    </span>
                    <span className="text-right bg-white/90">
                      {a.tipDeflectionMm !== null ? a.tipDeflectionMm.toFixed(2) : '—'}
                    </span>
                    <span className="text-right">
                      <span
                        className={
                          lowSf
                            ? 'bg-black px-1 py-0.5 text-white font-semibold'
                            : noYield
                              ? 'bg-white/90 text-[9px] text-black/70'
                              : 'bg-white/90'
                        }
                      >
                        {noYield
                          ? 'N/A (NO YIELD)'
                          : Number.isFinite(a.safetyFactor)
                            ? a.safetyFactor!.toFixed(1)
                            : '—'}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <p className="mt-1.5 font-mono text-[9px] uppercase tracking-wider text-black opacity-70">
          PURE BEAM BENDING · EXCLUDES BOLT/CLAMP SHEAR &amp; LAYER DELAMINATION
        </p>
      </div>

      {/* Cantilever Arm Vibrational Resonance Analysis */}
      <VibrationPanel />

      {/* ArduPilot .param & Initial PID Generator */}
      <ArduPilotPanel />
    </div>
  );
};
