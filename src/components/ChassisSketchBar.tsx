import React, { useEffect } from 'react';
import { ChassisBoolMode, ChassisDrawTool } from '../engine/types';
import { useProjectStore } from '../store/useProjectStore';

const TOOLS: Array<{ id: ChassisDrawTool; label: string }> = [
  { id: 'edit', label: 'VERTICES' },
  { id: 'rect', label: 'RECT' },
  { id: 'circle', label: 'CIRCLE' },
  { id: 'poly', label: 'POLY' },
];

const BOOL_MODES: Array<{ id: ChassisBoolMode; label: string }> = [
  { id: 'replace', label: 'REPLACE' },
  { id: 'add', label: '+ ADD' },
  { id: 'cut', label: '- CUT' },
];

export const ChassisSketchBar: React.FC = () => {
  const selectedKind = useProjectStore((s) => s.selectedKind);
  const chassisTool = useProjectStore((s) => s.chassisTool);
  const chassisBoolMode = useProjectStore((s) => s.chassisBoolMode);
  const symmetryLockX = useProjectStore(
    (s) => s.project.chassis?.symmetryLockX ?? true
  );
  const chassisOpError = useProjectStore((s) => s.chassisOpError);
  const holesCount = useProjectStore((s) => s.project.chassis?.holes?.length ?? 0);
  const verticesCount = useProjectStore(
    (s) => s.project.chassis?.vertices?.length ?? 0
  );

  const setChassisTool = useProjectStore((s) => s.setChassisTool);
  const setChassisBoolMode = useProjectStore((s) => s.setChassisBoolMode);
  const updateChassis = useProjectStore((s) => s.updateChassis);
  const clearChassisOpError = useProjectStore((s) => s.clearChassisOpError);
  const clearChassisHoles = useProjectStore((s) => s.clearChassisHoles);

  useEffect(() => {
    if (!chassisOpError) return;
    const timer = setTimeout(() => {
      clearChassisOpError();
    }, 4000);
    return () => clearTimeout(timer);
  }, [chassisOpError, clearChassisOpError]);

  if (
    selectedKind !== 'chassis' &&
    chassisTool === 'edit' &&
    verticesCount > 0
  ) {
    return null;
  }

  return (
    <div
      className="absolute top-10 left-12 z-20 flex flex-col items-start gap-1.5 select-none"
      aria-label="Chassis Sketch Tools"
    >
      <div className="flex flex-wrap items-center gap-1.5 border border-black bg-white p-1 font-mono text-[10px]">
        {/* Tool Segmented Group */}
        <div className="flex items-center border border-black divide-x divide-black">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setChassisTool(t.id)}
              className={`px-2 py-1 font-semibold uppercase tracking-wider transition-none ${
                chassisTool === t.id
                  ? 'bg-black text-white'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Boolean Mode Group */}
        {chassisTool !== 'edit' && (
          <div className="flex items-center border border-black divide-x divide-black">
            {BOOL_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setChassisBoolMode(m.id)}
                className={`px-2 py-1 font-semibold uppercase tracking-wider transition-none ${
                  chassisBoolMode === m.id
                    ? 'bg-black text-white'
                    : 'bg-white text-black hover:bg-black/10'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}

        {/* Mirror X Toggle (shared with chassis.symmetryLockX) */}
        <button
          type="button"
          onClick={() => updateChassis({ symmetryLockX: !symmetryLockX })}
          className={`border border-black px-2 py-1 font-semibold uppercase tracking-wider transition-none ${
            symmetryLockX
              ? 'bg-black text-white'
              : 'bg-white text-black hover:bg-black/10'
          }`}
          title="Mirror vertices and drawn shapes across X = 0"
        >
          MIRROR X
        </button>

        {/* Clear Cutouts */}
        {holesCount > 0 && (
          <button
            type="button"
            onClick={clearChassisHoles}
            className="border border-black bg-white px-2 py-1 font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
            title="Remove all internal cutout holes"
          >
            CLEAR CUTS ({holesCount})
          </button>
        )}
      </div>

      {chassisOpError && (
        <div
          role="status"
          className="border border-black bg-black px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-white"
        >
          {chassisOpError}
        </div>
      )}
    </div>
  );
};
