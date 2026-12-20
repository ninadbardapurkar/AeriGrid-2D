import React, { useMemo, useState } from 'react';
import {
  ArduPilotFirmwareTarget,
  ArduPilotParamCategory,
  generateArduPilotTune,
  serializeArduPilotParamFile,
} from '../engine/ardupilot';
import { useProjectStore } from '../store/useProjectStore';
import { canAccessFeature } from '../engine/entitlements';
import { useAuthStore } from '../store/useAuthStore';

const CATEGORY_LABELS: Record<ArduPilotParamCategory, string> = {
  FRAME: 'FRAME',
  MOTORS_BATT: 'MOTORS & BATTERY',
  FILTERS_NOTCH: 'FILTERS & NOTCH',
  PID_ROLL_PITCH: 'PID ROLL & PITCH',
  PID_YAW: 'PID YAW',
  ALT_HOLD: 'ALTITUDE HOLD',
};

const CATEGORY_ORDER: ArduPilotParamCategory[] = [
  'FRAME',
  'MOTORS_BATT',
  'FILTERS_NOTCH',
  'PID_ROLL_PITCH',
  'PID_YAW',
  'ALT_HOLD',
];

export const ArduPilotPanel: React.FC = () => {
  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);

  const [firmware, setFirmware] =
    useState<ArduPilotFirmwareTarget>('copter-4.6');
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const tune = useMemo(
    () => generateArduPilotTune(project, analysis, firmware),
    [project, analysis, firmware]
  );

  const handleDownload = () => {
    const { user, isPro, openUpgradeModal } = useAuthStore.getState();
    const access = canAccessFeature(
      { isSignedIn: Boolean(user), isPro },
      'ardupilot_param'
    );
    if (!access.allowed) {
      openUpgradeModal('ardupilot_param');
      return;
    }
    const content = serializeArduPilotParamFile(tune, project.name);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug =
      project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'aerogrid';
    a.href = url;
    a.download = `${slug}-ardupilot.param`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    const content = serializeArduPilotParamFile(tune, project.name);
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Header + Firmware Toggle */}
      <div className="flex items-center justify-between gap-1.5 border-b border-black pb-1">
        <h2 className="font-display text-xs font-bold uppercase tracking-wider">
          ARDUPILOT INITIAL TUNE (.PARAM)
        </h2>
        <div className="flex shrink-0 border border-black divide-x divide-black font-mono">
          <button
            type="button"
            onClick={() => setFirmware('copter-4.6')}
            className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
              firmware === 'copter-4.6'
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black/10'
            }`}
          >
            4.5 / 4.6
          </button>
          <button
            type="button"
            onClick={() => setFirmware('copter-4.7')}
            className={`px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
              firmware === 'copter-4.7'
                ? 'bg-black text-white'
                : 'bg-white text-black hover:bg-black/10'
            }`}
          >
            4.7+
          </button>
        </div>
      </div>

      {/* Top Badge Strip */}
      <div className="grid grid-cols-2 gap-1 font-mono text-[9.5px] tabular-nums">
        <div className="border border-black bg-black px-1.5 py-1 font-bold text-white truncate">
          {tune.frame.shortBadge}
        </div>
        <div className="border border-black bg-white px-1.5 py-1 font-semibold text-right">
          HOVER: {tune.summary.hoverThrottle.toFixed(2)}
        </div>
        <div className="border border-black bg-white px-1.5 py-1 font-semibold">
          GYRO FLT: {tune.summary.gyroFilterHz} HZ
        </div>
        <div className="border border-black bg-white px-1.5 py-1 font-semibold text-right">
          NOTCH:{' '}
          {tune.summary.notchFreqHz !== null
            ? `${tune.summary.notchFreqHz} HZ`
            : 'OFF'}
        </div>
      </div>

      {/* Compact 3-Axis Initial PID Preview Matrix */}
      <div className="border border-black bg-white">
        <table className="w-full border-collapse font-mono text-[9.5px] tabular-nums">
          <thead>
            <tr className="border-b border-black bg-black/5 text-[8.5px] uppercase tracking-wider">
              <th className="py-1 px-1.5 text-left font-semibold">AXIS</th>
              <th className="py-1 px-1 text-right font-semibold">P</th>
              <th className="py-1 px-1 text-right font-semibold">I</th>
              <th className="py-1 px-1 text-right font-semibold">D</th>
              <th className="py-1 px-1.5 text-right font-semibold">FLTD/E</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/20">
            <tr>
              <td className="py-1 px-1.5 font-semibold">ROLL</td>
              <td className="py-1 px-1 text-right">
                {tune.summary.rollPitchP.toFixed(4)}
              </td>
              <td className="py-1 px-1 text-right">
                {tune.summary.rollPitchI.toFixed(4)}
              </td>
              <td className="py-1 px-1 text-right">
                {tune.summary.rollPitchD.toFixed(4)}
              </td>
              <td className="py-1 px-1.5 text-right">
                {tune.summary.rollPitchFltdHz} HZ
              </td>
            </tr>
            <tr>
              <td className="py-1 px-1.5 font-semibold">PITCH</td>
              <td className="py-1 px-1 text-right">
                {tune.summary.rollPitchP.toFixed(4)}
              </td>
              <td className="py-1 px-1 text-right">
                {tune.summary.rollPitchI.toFixed(4)}
              </td>
              <td className="py-1 px-1 text-right">
                {tune.summary.rollPitchD.toFixed(4)}
              </td>
              <td className="py-1 px-1.5 text-right">
                {tune.summary.rollPitchFltdHz} HZ
              </td>
            </tr>
            <tr>
              <td className="py-1 px-1.5 font-semibold">YAW</td>
              <td className="py-1 px-1 text-right">
                {tune.summary.yawP.toFixed(2)}
              </td>
              <td className="py-1 px-1 text-right">
                {tune.summary.yawI.toFixed(3)}
              </td>
              <td className="py-1 px-1 text-right">
                {tune.summary.yawD.toFixed(1)}
              </td>
              <td className="py-1 px-1.5 text-right">
                {tune.summary.yawFlteHz.toFixed(1)} HZ
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Expandable Full Parameter Preview */}
      <div className="border border-black bg-white">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full px-2 py-1 text-left font-mono text-[9.5px] font-semibold uppercase tracking-wider hover:bg-black/5 flex items-center justify-between"
        >
          <span>
            {expanded
              ? `[ HIDE ALL ${tune.params.length} PARAMS ▴ ]`
              : `[ SHOW ALL ${tune.params.length} PARAMS ▾ ]`}
          </span>
          <span className="text-black/60">{tune.summary.propDiameterIn}"</span>
        </button>

        {expanded && (
          <div className="max-h-56 overflow-y-auto cad-scroll border-t border-black divide-y divide-black">
            {CATEGORY_ORDER.map((cat) => {
              const items = tune.params.filter((p) => p.category === cat);
              if (items.length === 0) return null;
              return (
                <div key={cat}>
                  <div className="bg-black/5 px-2 py-0.5 font-mono text-[8.5px] font-bold uppercase tracking-wider border-b border-black/20">
                    {CATEGORY_LABELS[cat]}
                  </div>
                  <div className="divide-y divide-black/15">
                    {items.map((p) => (
                      <div
                        key={p.name}
                        className="flex items-center justify-between gap-2 px-2 py-1 font-mono text-[9.5px]"
                        title={p.note}
                      >
                        <span className="font-semibold truncate">{p.name}</span>
                        <span className="tabular-nums shrink-0">{p.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Warnings (if any) */}
      {tune.warnings.length > 0 && (
        <div className="border border-black bg-white px-2 py-1.5 space-y-0.5 font-mono text-[9px] leading-snug">
          {tune.warnings.map((w, idx) => (
            <div key={idx}>• {w}</div>
          ))}
        </div>
      )}

      {/* Safety Notice Strip */}
      <div className="alert-hatch border border-black px-2 py-1">
        <span className="bg-black px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white">
          INITIAL STARTING TUNE · BENCH CHECK PROPS OFF · RUN AUTOTUNE
        </span>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-1.5 font-mono">
        <button
          type="button"
          onClick={handleDownload}
          className="border border-black bg-black py-1.5 text-[9.5px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
        >
          [ DOWNLOAD .PARAM ]
        </button>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="border border-black bg-white py-1.5 text-[9.5px] font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white"
        >
          {copied ? '[ COPIED ✓ ]' : '[ COPY .PARAM ]'}
        </button>
      </div>
    </div>
  );
};
