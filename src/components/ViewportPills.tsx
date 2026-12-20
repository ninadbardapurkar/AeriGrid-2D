import React from 'react';
import { useProjectStore } from '../store/useProjectStore';

const SNAP_OPTIONS: Array<{ value: 0 | 1 | 5 | 10; label: string }> = [
  { value: 0, label: 'OFF' },
  { value: 1, label: '1mm' },
  { value: 5, label: '5mm' },
  { value: 10, label: '10mm' },
];

export interface ViewportPillsProps {
  onReturnDashboard?: () => void;
}

export const ViewportPills: React.FC<ViewportPillsProps> = ({
  onReturnDashboard,
}) => {
  const gridSnapMm = useProjectStore((s) => s.gridSnapMm);
  const setGridSnap = useProjectStore((s) => s.setGridSnap);
  const zoom = useProjectStore((s) => s.camera.zoom);
  const setCamera = useProjectStore((s) => s.setCamera);
  const resetCamera = useProjectStore((s) => s.resetCamera);
  const fitToFrame = useProjectStore((s) => s.fitToFrame);
  const sideViewOpen = useProjectStore((s) => s.sideViewOpen);
  const toggleSideView = useProjectStore((s) => s.toggleSideView);
  const showAnnotations = useProjectStore((s) => s.showAnnotations);
  const toggleAnnotations = useProjectStore((s) => s.toggleAnnotations);
  const addFreeAnnotation = useProjectStore((s) => s.addFreeAnnotation);

  const zoomPct = Math.round(zoom * 100);

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      onPointerDown={stopBubble}
      onMouseDown={stopBubble}
      onClick={stopBubble}
      className="pointer-events-auto absolute bottom-4 left-10 z-30 flex items-center gap-2 font-mono text-[11px] tabular-nums select-none"
      aria-label="Viewport Controls"
    >
      {onReturnDashboard && (
        <button
          type="button"
          onClick={onReturnDashboard}
          className="pointer-events-auto border border-black bg-white px-2.5 py-1 font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
          title="Return to AeroGrid 2D Dashboard"
        >
          [ ← DASHBOARD ]
        </button>
      )}

      {/* Snap selector pill */}
      <div className="pointer-events-auto flex items-center border border-black bg-white">
        <span className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider border-r border-black">
          SNAP
        </span>
        {SNAP_OPTIONS.map((opt) => {
          const active = gridSnapMm === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setGridSnap(opt.value)}
              className={`pointer-events-auto px-2 py-1 transition-none ${
                active
                  ? 'bg-black text-white font-semibold'
                  : 'bg-white text-black hover:bg-black/10'
              }`}
              title={
                opt.value === 0
                  ? 'Free placement (0.1 mm)'
                  : `Snap grid to ${opt.value} mm`
              }
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* 3-part Segmented Zoom pill: [- | X% | +] */}
      <div className="pointer-events-auto flex items-center border border-black bg-white divide-x divide-black">
        <button
          type="button"
          onClick={() => setCamera({ zoom: zoom * 0.85 })}
          className="pointer-events-auto px-2 py-1 font-bold text-black hover:bg-black hover:text-white transition-none"
          title="Zoom out (×0.85)"
          aria-label="Zoom out"
        >
          -
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="pointer-events-auto px-2.5 py-1 font-semibold text-black hover:bg-black hover:text-white transition-none"
          title="Reset zoom to 100% centered on (0,0)"
        >
          {zoomPct}%
        </button>
        <button
          type="button"
          onClick={() => setCamera({ zoom: zoom * 1.18 })}
          className="pointer-events-auto px-2 py-1 font-bold text-black hover:bg-black hover:text-white transition-none"
          title="Zoom in (×1.18)"
          aria-label="Zoom in"
        >
          +
        </button>
      </div>

      {/* Fit to frame pill */}
      <button
        type="button"
        onClick={fitToFrame}
        className="pointer-events-auto border border-black bg-white px-2.5 py-1 font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
        title="Fit all components, baseplate & prop sweeps to viewport (Shortcut: F)"
      >
        FIT
      </button>

      {/* Side View toggle pill */}
      <button
        type="button"
        onClick={() => toggleSideView()}
        className={`pointer-events-auto flex items-center gap-1.5 border border-black px-2.5 py-1 transition-none ${
          sideViewOpen
            ? 'bg-black text-white font-semibold'
            : 'bg-white text-black hover:bg-black/10'
        }`}
        title="Toggle Side View elevation drawer (Shortcut: V)"
      >
        <span className="uppercase tracking-wider">SIDE VIEW</span>
        <span>{sideViewOpen ? '▼' : '▲'}</span>
      </button>

      {/* Labels visibility toggle pill */}
      <button
        type="button"
        onClick={() => toggleAnnotations()}
        className={`pointer-events-auto border border-black px-2.5 py-1 font-semibold uppercase tracking-wider transition-none ${
          showAnnotations
            ? 'bg-black text-white'
            : 'bg-white text-black hover:bg-black/10'
        }`}
        title="Toggle CAD callout annotations"
      >
        LABELS
      </button>

      {/* Drop free callout button */}
      <button
        type="button"
        onClick={() => addFreeAnnotation({ x: 0, y: 0 })}
        className="pointer-events-auto border border-black bg-white px-2.5 py-1 font-semibold uppercase tracking-wider text-black hover:bg-black hover:text-white transition-none"
        title="Drop a free CAD callout arrow on the grid"
      >
        + CALLOUT
      </button>
    </div>
  );
};
