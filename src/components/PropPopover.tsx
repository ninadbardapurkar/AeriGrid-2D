import React from 'react';
import { SpinDirection } from '../engine/types';
import { useProjectStore } from '../store/useProjectStore';

const INCH_PRESETS = [5, 7, 8, 9, 10, 11, 12];

export const PropPopover: React.FC = () => {
  const activePropMotorId = useProjectStore((s) => s.activePropMotorId);
  const components = useProjectStore((s) => s.project.components);
  const camera = useProjectStore((s) => s.camera);
  const viewportSize = useProjectStore((s) => s.viewportSize);
  const setActivePropMotorId = useProjectStore((s) => s.setActivePropMotorId);
  const setMotorPropDiameter = useProjectStore((s) => s.setMotorPropDiameter);
  const updateMotorPropConfig = useProjectStore((s) => s.updateMotorPropConfig);

  if (!activePropMotorId) return null;
  const motor = components.find(
    (c) => c.id === activePropMotorId && c.category === 'motor'
  );
  if (!motor) return null;

  const motors = components.filter((c) => c.category === 'motor');
  const motorIdx = motors.findIndex((m) => m.id === motor.id) + 1;
  const diamMm = motor.propDiameterMm ?? 254;
  const diamIn = Math.round((diamMm / 25.4) * 10) / 10;
  const blades = motor.propBlades === 3 ? 3 : 2;
  const spin = motor.spinDirection ?? 'CW';

  // Anchor near motor in screen coords, clamped inside viewport
  const sx = viewportSize.width / 2 + camera.panX + motor.x * camera.zoom;
  const sy = viewportSize.height / 2 + camera.panY - motor.y * camera.zoom;
  const popW = 248;
  const popH = 264;
  const left = Math.max(
    48,
    Math.min(viewportSize.width - popW - 12, Math.round(sx + 20))
  );
  const top = Math.max(
    32,
    Math.min(viewportSize.height - popH - 52, Math.round(sy - 40))
  );

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      onPointerDown={stopBubble}
      onMouseDown={stopBubble}
      onClick={stopBubble}
      style={{ left, top, width: popW }}
      className="pointer-events-auto absolute z-30 border border-black bg-white p-2.5 font-mono text-[10px] text-black select-none"
      aria-label="Propeller Controls"
    >
      {/* Header */}
      <div className="mb-2 flex items-center justify-between border-b border-black pb-1.5">
        <span className="font-bold uppercase tracking-wider">
          M{motorIdx} PROPELLER
        </span>
        <button
          type="button"
          onClick={() => setActivePropMotorId(null)}
          className="border border-black px-1.5 py-0.5 font-bold hover:bg-black hover:text-white transition-none"
          aria-label="Close Propeller Popover"
        >
          ×
        </button>
      </div>

      {/* Quick Inch Presets */}
      <div className="mb-2">
        <div className="mb-1 text-[9px] uppercase tracking-wider text-black/70">
          QUICK INCH PRESETS
        </div>
        <div className="grid grid-cols-7 border border-black divide-x divide-black">
          {INCH_PRESETS.map((inch) => {
            const targetMm = Math.round(inch * 25.4 * 10) / 10;
            const active = Math.abs(diamMm - targetMm) < 2;
            return (
              <button
                key={inch}
                type="button"
                onClick={() => setMotorPropDiameter(motor.id, targetMm, false)}
                className={`py-1 font-semibold tabular-nums transition-none ${
                  active
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                {inch}&quot;
              </button>
            );
          })}
        </div>
      </div>

      {/* Synced Dual Numeric Inputs: Ø (IN) <-> Ø (MM) */}
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        <label className="block">
          <span className="mb-0.5 block text-[9px] uppercase tracking-wider text-black/70">
            Ø (IN)
          </span>
          <input
            type="number"
            min={3}
            max={20}
            step={0.5}
            value={diamIn}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                setMotorPropDiameter(motor.id, v * 25.4, false);
              }
            }}
            className="w-full border border-black bg-white px-1.5 py-1 text-right text-xs font-semibold tabular-nums focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="mb-0.5 block text-[9px] uppercase tracking-wider text-black/70">
            Ø (MM)
          </span>
          <input
            type="number"
            min={76.2}
            max={508}
            step={1}
            value={Math.round(diamMm * 10) / 10}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                setMotorPropDiameter(motor.id, v, false);
              }
            }}
            className="w-full border border-black bg-white px-1.5 py-1 text-right text-xs font-semibold tabular-nums focus:outline-none"
          />
        </label>
      </div>

      {/* Blade Count & Spin Direction */}
      <div className="mb-2 grid grid-cols-2 gap-1.5">
        <div className="grid grid-cols-2 border border-black divide-x divide-black">
          {([2, 3] as Array<2 | 3>).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => updateMotorPropConfig(motor.id, { propBlades: b })}
              className={`py-1 font-semibold transition-none ${
                blades === b
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
            >
              {b}B
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 border border-black divide-x divide-black">
          {(['CW', 'CCW'] as SpinDirection[]).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() =>
                updateMotorPropConfig(motor.id, { spinDirection: dir })
              }
              className={`py-1 font-semibold transition-none ${
                spin === dir
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
            >
              {dir}
            </button>
          ))}
        </div>
      </div>

      {/* Max Thrust */}
      <div className="mb-2">
        <label className="flex items-center justify-between border border-black px-2 py-1">
          <span className="text-[9px] uppercase tracking-wider text-black/70">
            MAX THRUST (G)
          </span>
          <input
            type="number"
            min={10}
            step={10}
            value={motor.peakThrustG ?? 800}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) {
                updateMotorPropConfig(motor.id, { peakThrustG: Math.max(10, v) });
              }
            }}
            className="w-16 border-b border-black/40 bg-white text-right text-xs font-semibold tabular-nums focus:border-black focus:outline-none"
          />
        </label>
        <div className="mt-0.5 text-[8px] uppercase tracking-wider text-black/60">
          UPDATE THRUST FOR NEW PROP SIZE
        </div>
      </div>

      {/* Apply to all motors */}
      <button
        type="button"
        onClick={() => setMotorPropDiameter(motor.id, diamMm, true)}
        className="w-full border border-black bg-black py-1.5 text-[9px] font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black transition-none"
      >
        APPLY DIAMETER TO ALL MOTORS
      </button>
    </div>
  );
};
