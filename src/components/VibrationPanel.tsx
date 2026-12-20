import React from 'react';
import { VibrationStatus } from '../engine/types';
import { useProjectStore } from '../store/useProjectStore';

function formatStatusLabel(status: VibrationStatus): string {
  if (status === 'UNSPECIFIED') return 'NO E';
  return status;
}

export const VibrationPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const setBatteryCellsS = useProjectStore((s) => s.setBatteryCellsS);
  const updateMotorVibrationConfig = useProjectStore(
    (s) => s.updateMotorVibrationConfig
  );
  const selectPart = useProjectStore((s) => s.selectPart);

  const motors = project.components.filter((c) => c.category === 'motor');
  const primaryMotor = motors[0] ?? null;
  const cellsS = project.environment.batteryCellsS ?? 3;
  const vib = analysis.vibration;

  // Compute spectrum domain [0 .. maxDomainHz]
  const allFreqs: number[] = [320];
  for (const arm of vib.arms) {
    if (arm.naturalFreqHz !== null) allFreqs.push(arm.naturalFreqHz);
    if (arm.onePMaxHz !== null) allFreqs.push(arm.onePMaxHz);
    if (arm.bpfMaxHz !== null) allFreqs.push(arm.bpfMaxHz * 1.15);
  }
  const maxFreq = Math.max(...allFreqs);
  const domainMaxHz = Math.ceil((maxFreq * 1.15) / 50) * 50;

  // Reference excitation bands (from first motor arm if available)
  const refArm = vib.arms[0] ?? null;
  const onePHover = refArm?.onePHoverHz ?? null;
  const onePMax = refArm?.onePMaxHz ?? null;
  const bpfHover = refArm?.bpfHoverHz ?? null;
  const bpfMax = refArm?.bpfMaxHz ?? null;

  const svgW = 320;
  const svgH = 92;
  const padL = 14;
  const padR = 14;
  const plotW = svgW - padL - padR;
  const axisY = 68;
  const xAtHz = (hz: number) =>
    padL + (Math.max(0, Math.min(domainMaxHz, hz)) / domainMaxHz) * plotW;

  const tickStep = domainMaxHz <= 400 ? 100 : 150;
  const ticks: number[] = [];
  for (let t = 0; t <= domainMaxHz; t += tickStep) {
    ticks.push(t);
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between border-b border-black pb-1">
        <h2 className="font-display text-xs font-bold uppercase tracking-wider">
          VIBRATION &amp; RESONANCE
        </h2>
        <span
          className={`px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider ${
            vib.worstStatus === 'RESONANCE'
              ? 'bg-black text-white'
              : vib.worstStatus === 'CAUTION'
                ? 'border border-black bg-white text-black'
                : 'border border-black/40 bg-white text-black/80'
          }`}
        >
          {vib.worstStatus}
        </span>
      </div>

      {/* Compact Control Row: Battery S, Motor KV, Tach Override */}
      <div className="space-y-1.5 font-mono">
        <div className="flex items-center gap-1.5">
          <span className="text-[9.5px] uppercase tracking-wider text-black/70 shrink-0">
            BATTERY
          </span>
          <div className="flex border border-black divide-x divide-black">
            {[3, 4, 6].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setBatteryCellsS(s)}
                className={`px-2 py-0.5 text-[10px] font-semibold ${
                  cellsS === s
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                {s}S
              </button>
            ))}
          </div>
          <input
            type="number"
            min={1}
            max={24}
            step={1}
            aria-label="Battery Cells S"
            value={cellsS}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (!Number.isNaN(v)) setBatteryCellsS(v);
            }}
            className="w-12 border border-black bg-white px-1.5 py-0.5 text-right text-[10.5px] tabular-nums focus:outline-none"
          />
          <span className="text-[9.5px] text-black/60">S</span>
        </div>

        {primaryMotor && (
          <div className="grid grid-cols-[1fr_auto_1fr] gap-1.5 items-end">
            <label className="block">
              <span className="block text-[9px] uppercase tracking-wider text-black/65">
                MOTOR KV
              </span>
              <input
                type="number"
                min={100}
                max={10000}
                step={50}
                aria-label="Motor KV"
                value={primaryMotor.kv ?? 1000}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v) && v > 0) {
                    updateMotorVibrationConfig(primaryMotor.id, { kv: v }, true);
                  }
                }}
                className="w-full border border-black bg-white px-1.5 py-0.5 text-right text-[10.5px] tabular-nums focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                updateMotorVibrationConfig(
                  primaryMotor.id,
                  { kv: primaryMotor.kv ?? 1000 },
                  true
                )
              }
              className="border border-black bg-white px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider hover:bg-black hover:text-white"
              title="Sync KV across all motors"
            >
              APPLY ALL
            </button>

            <label className="block">
              <span className="block text-[9px] uppercase tracking-wider text-black/65">
                TACH RPM (OPT)
              </span>
              <input
                type="number"
                min={0}
                step={100}
                placeholder="AUTO"
                aria-label="Tachometer RPM Override"
                value={
                  primaryMotor.hoverRpmOverride !== undefined &&
                  primaryMotor.hoverRpmOverride !== null
                    ? primaryMotor.hoverRpmOverride
                    : ''
                }
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    for (const m of motors) {
                      updateMotorVibrationConfig(m.id, {
                        hoverRpmOverride: null,
                      });
                    }
                    return;
                  }
                  const v = parseFloat(raw);
                  if (!Number.isNaN(v)) {
                    for (const m of motors) {
                      updateMotorVibrationConfig(m.id, {
                        hoverRpmOverride: v > 0 ? v : null,
                      });
                    }
                  }
                }}
                className="w-full border border-black bg-white px-1.5 py-0.5 text-right text-[10.5px] tabular-nums placeholder:text-black/40 focus:outline-none"
              />
            </label>
          </div>
        )}
      </div>

      {/* Monochrome Frequency Spectrum SVG */}
      <div className="border border-black bg-white p-1.5">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block font-mono select-none"
          role="img"
          aria-label="Cantilever Natural Frequency vs Motor Excitation Spectrum"
        >
          <defs>
            <pattern
              id="vib-danger-hatch"
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="#000000"
                strokeWidth="1"
                strokeOpacity="0.45"
              />
            </pattern>
          </defs>

          {/* 1P Hover ±15% Danger Zone */}
          {onePHover !== null && (
            <g>
              <rect
                x={xAtHz(onePHover * 0.85)}
                y={18}
                width={Math.max(
                  2,
                  xAtHz(onePHover * 1.15) - xAtHz(onePHover * 0.85)
                )}
                height={axisY - 18}
                fill="url(#vib-danger-hatch)"
                stroke="#000000"
                strokeWidth="0.6"
                strokeDasharray="2 2"
              />
              <text
                x={xAtHz(onePHover)}
                y={13}
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="700"
                fill="#000000"
              >
                1P±15%
              </text>
            </g>
          )}

          {/* BPF Hover ±15% Danger Zone */}
          {bpfHover !== null && (
            <g>
              <rect
                x={xAtHz(bpfHover * 0.85)}
                y={18}
                width={Math.max(
                  2,
                  xAtHz(bpfHover * 1.15) - xAtHz(bpfHover * 0.85)
                )}
                height={axisY - 18}
                fill="url(#vib-danger-hatch)"
                stroke="#000000"
                strokeWidth="0.6"
                strokeDasharray="2 2"
              />
              <text
                x={xAtHz(bpfHover)}
                y={13}
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="700"
                fill="#000000"
              >
                BPF±15%
              </text>
            </g>
          )}

          {/* 1P Hover-to-Max Sweep Range Bracket */}
          {onePHover !== null && onePMax !== null && (
            <g>
              <line
                x1={xAtHz(onePHover)}
                y1={axisY - 8}
                x2={xAtHz(onePMax)}
                y2={axisY - 8}
                stroke="#000000"
                strokeWidth="1"
              />
              <line
                x1={xAtHz(onePHover)}
                y1={axisY - 11}
                x2={xAtHz(onePHover)}
                y2={axisY - 5}
                stroke="#000000"
                strokeWidth="1"
              />
              <line
                x1={xAtHz(onePMax)}
                y1={axisY - 11}
                x2={xAtHz(onePMax)}
                y2={axisY - 5}
                stroke="#000000"
                strokeWidth="1"
              />
            </g>
          )}

          {/* BPF Hover-to-Max Sweep Range Bracket */}
          {bpfHover !== null && bpfMax !== null && (
            <g>
              <line
                x1={xAtHz(bpfHover)}
                y1={axisY - 16}
                x2={xAtHz(bpfMax)}
                y2={axisY - 16}
                stroke="#000000"
                strokeWidth="1"
              />
              <line
                x1={xAtHz(bpfHover)}
                y1={axisY - 19}
                x2={xAtHz(bpfHover)}
                y2={axisY - 13}
                stroke="#000000"
                strokeWidth="1"
              />
              <line
                x1={xAtHz(bpfMax)}
                y1={axisY - 19}
                x2={xAtHz(bpfMax)}
                y2={axisY - 13}
                stroke="#000000"
                strokeWidth="1"
              />
            </g>
          )}

          {/* Arm Natural Frequency Vertical Markers */}
          {vib.arms.map((arm, idx) => {
            if (arm.naturalFreqHz === null) return null;
            const x = xAtHz(arm.naturalFreqHz);
            const isRes = arm.status === 'RESONANCE';
            const label = `M${idx + 1}`;
            // Stagger label Y slightly if multiple arms overlap
            const labelY = 27 + (idx % 2) * 9;
            return (
              <g key={arm.armId}>
                <line
                  x1={x}
                  y1={20}
                  x2={x}
                  y2={axisY}
                  stroke="#000000"
                  strokeWidth={isRes ? '2' : '1.25'}
                />
                <rect
                  x={x - 9}
                  y={labelY - 7}
                  width={18}
                  height={9}
                  fill={isRes ? '#000000' : '#FFFFFF'}
                  stroke="#000000"
                  strokeWidth="0.8"
                />
                <text
                  x={x}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="7"
                  fontWeight="700"
                  fill={isRes ? '#FFFFFF' : '#000000'}
                >
                  {label}
                </text>
              </g>
            );
          })}

          {/* Baseline Axis & Ticks */}
          <line
            x1={padL}
            y1={axisY}
            x2={svgW - padR}
            y2={axisY}
            stroke="#000000"
            strokeWidth="1"
          />
          {ticks.map((t) => {
            const tx = xAtHz(t);
            return (
              <g key={t}>
                <line
                  x1={tx}
                  y1={axisY}
                  x2={tx}
                  y2={axisY + 4}
                  stroke="#000000"
                  strokeWidth="1"
                />
                <text
                  x={tx}
                  y={axisY + 13}
                  textAnchor="middle"
                  fontSize="7.5"
                  fill="#000000"
                >
                  {t}
                </text>
              </g>
            );
          })}
          <text
            x={svgW - padR}
            y={axisY + 21}
            textAnchor="end"
            fontSize="7"
            fill="#000000"
            opacity="0.65"
          >
            HZ
          </text>
        </svg>
      </div>

      {/* Per-Arm Compact CAD Table */}
      <div className="border border-black bg-white">
        <table className="w-full border-collapse font-mono text-[9.5px] tabular-nums">
          <thead>
            <tr className="border-b border-black bg-black/5 text-[8.5px] uppercase tracking-wider">
              <th className="py-1 px-1.5 text-left font-semibold">ARM</th>
              <th className="py-1 px-1 text-right font-semibold">f_n (HZ)</th>
              <th className="py-1 px-1 text-right font-semibold">1P / BPF</th>
              <th className="py-1 px-1 text-right font-semibold">SEP %</th>
              <th className="py-1 px-1.5 text-right font-semibold">STATUS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/20">
            {vib.arms.map((arm, idx) => (
              <tr
                key={arm.armId}
                onClick={() => selectPart(arm.armId, 'arm')}
                className="cursor-pointer hover:bg-black/5"
              >
                <td className="py-1 px-1.5 font-semibold">
                  M{idx + 1} · {arm.name}
                </td>
                <td className="py-1 px-1 text-right">
                  {arm.naturalFreqHz !== null
                    ? arm.naturalFreqHz.toFixed(1)
                    : 'N/A'}
                </td>
                <td className="py-1 px-1 text-right text-black/80">
                  {arm.onePHoverHz !== null && arm.bpfHoverHz !== null
                    ? `${arm.onePHoverHz.toFixed(0)}/${arm.bpfHoverHz.toFixed(0)}`
                    : '—'}
                </td>
                <td className="py-1 px-1 text-right">
                  {arm.minHoverSepPct !== null
                    ? `${arm.minHoverSepPct.toFixed(0)}%`
                    : '—'}
                </td>
                <td className="py-1 px-1.5 text-right">
                  <span
                    className={`inline-block px-1 py-0 text-[8.5px] font-bold ${
                      arm.status === 'RESONANCE'
                        ? 'bg-black text-white'
                        : arm.status === 'CAUTION'
                          ? 'border border-black text-black'
                          : 'text-black/80'
                    }`}
                  >
                    {formatStatusLabel(arm.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer Telemetry & Footnote */}
      <div className="space-y-1 font-mono text-[9.5px]">
        <div className="border border-black bg-black/5 px-2 py-1 font-semibold tabular-nums">
          ARDUPILOT NOTCH REF (INS_HNTCH_FREQ):{' '}
          {vib.recommendedNotchHz !== null ? `${vib.recommendedNotchHz} HZ` : 'N/A'}
        </div>
        <div className="text-[8.5px] uppercase tracking-wider text-black/60 leading-snug">
          1ST CANTILEVER BENDING MODE (RAYLEIGH-RITZ) · EXCLUDES TORSION &amp; HUB FLEX
        </div>
      </div>
    </div>
  );
};
