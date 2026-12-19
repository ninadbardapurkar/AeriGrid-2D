import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { DroneComponent } from '../engine/types';
import { getPartSvgImage, subscribeSvgCache } from './svgCache';
import {
  chooseGridStep,
  renderElevationScene,
  resizeCanvasToDisplaySize,
  snapPx,
} from './renderPrimitives';

const LEFT_RULER_W = 32;
const GROUND_MARGIN_PX = 28;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 8.0;

type SideInteraction =
  | { mode: 'idle' }
  | {
      mode: 'pan';
      startClientX: number;
      startPanX: number;
    }
  | {
      mode: 'drag-z';
      componentId: string;
      offsetMmZ: number;
    };

function snapValue(val: number, snapMm: number): number {
  if (snapMm <= 0) return Math.round(val * 10) / 10;
  return Math.round(val / snapMm) * snapMm;
}

function xzToScreen(
  wx: number,
  wz: number,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number }
): { x: number; y: number } {
  const groundY = height - GROUND_MARGIN_PX;
  return {
    x: width / 2 + camera.panX + wx * camera.zoom,
    y: groundY - wz * camera.zoom,
  };
}

function screenToXZ(
  sx: number,
  sy: number,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number }
): { x: number; z: number } {
  const groundY = height - GROUND_MARGIN_PX;
  return {
    x: (sx - width / 2 - camera.panX) / camera.zoom,
    z: (groundY - sy) / camera.zoom,
  };
}

function hitTestComponentSide(
  comp: DroneComponent,
  sx: number,
  sy: number,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number },
  projection: 'SIDE_YZ' | 'FRONT_XZ'
): boolean {
  const hPos = projection === 'SIDE_YZ' ? comp.y : comp.x;
  const hDim = projection === 'SIDE_YZ' ? comp.lengthMm : comp.widthMm;
  const center = xzToScreen(hPos, comp.z, width, height, camera);
  const halfW = Math.max(10, (hDim * camera.zoom) / 2) + 4;
  const halfH = Math.max(10, (comp.heightMm * camera.zoom) / 2) + 4;
  return Math.abs(sx - center.x) <= halfW && Math.abs(sy - center.y) <= halfH;
}

export const SideViewCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<SideInteraction>({ mode: 'idle' });
  const [spacePressed, setSpacePressed] = useState(false);
  const [cursorMode, setCursorMode] = useState<'default' | 'ns-resize' | 'grab' | 'grabbing'>('default');
  const [, setSvgTick] = useState(0);

  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const selectedId = useProjectStore((s) => s.selectedId);
  const selectedKind = useProjectStore((s) => s.selectedKind);
  const gridSnapMm = useProjectStore((s) => s.gridSnapMm);
  const camera = useProjectStore((s) => s.camera);
  const sideViewProjection = useProjectStore((s) => s.sideViewProjection);
  const setSideViewProjection = useProjectStore((s) => s.setSideViewProjection);
  const selectPart = useProjectStore((s) => s.selectPart);
  const setCamera = useProjectStore((s) => s.setCamera);
  const updateComponent = useProjectStore((s) => s.updateComponent);
  const commitSnapshot = useProjectStore((s) => s.commitSnapshot);

  useEffect(() => {
    return subscribeSvgCache(() => setSvgTick((t) => t + 1));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = resizeCanvasToDisplaySize(canvas, ctx);
    const groundY = height - GROUND_MARGIN_PX;

    // 1. Pure #FFFFFF surface
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.beginPath();
    ctx.rect(LEFT_RULER_W, 0, width - LEFT_RULER_W, height);
    ctx.clip();

    const { minorMm, majorMm } = chooseGridStep(camera.zoom, gridSnapMm);
    const maxZ = Math.ceil((groundY / camera.zoom) / minorMm) * minorMm;

    renderElevationScene(ctx, project, analysis, {
      leftPx: LEFT_RULER_W,
      topPx: 0,
      width,
      height,
      groundY,
      camera,
      projection: sideViewProjection,
      gridSnapMm,
      selectedId,
      selectedKind,
      isExport: false,
      getSvg: getPartSvgImage,
    });

    ctx.restore(); // End viewport clip

    // 8. Left Z-elevation ruler
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LEFT_RULER_W, height);

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(snapPx(LEFT_RULER_W - 1), 0);
    ctx.lineTo(snapPx(LEFT_RULER_W - 1), height);
    ctx.stroke();

    ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    for (let z = 0; z <= maxZ; z += minorMm) {
      const sy = xzToScreen(0, z, width, height, camera).y;
      if (sy < 4 || sy > height - 4) continue;
      const isMajor = Math.abs(z % majorMm) < 1e-6;
      const tickW = isMajor ? 8 : 4;
      ctx.beginPath();
      ctx.moveTo(LEFT_RULER_W - 1, snapPx(sy));
      ctx.lineTo(LEFT_RULER_W - 1 - tickW, snapPx(sy));
      ctx.stroke();
      if (isMajor) {
        ctx.fillText(`${Math.round(z)}`, LEFT_RULER_W - 10, Math.round(sy));
      }
    }
  }, [project, analysis, selectedId, selectedKind, camera, sideViewProjection, gridSnapMm]);

  useEffect(() => {
    const id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [draw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      requestAnimationFrame(draw);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [draw]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const width = canvas.clientWidth;
      if (width <= 0) return;

      const { camera: curCam, setCamera: updateCam } = useProjectStore.getState();
      const zoomFactor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, curCam.zoom * zoomFactor));
      if (newZoom === curCam.zoom) return;

      const worldX = (sx - width / 2 - curCam.panX) / curCam.zoom;
      const newPanX = sx - width / 2 - worldX * newZoom;
      updateCam({ zoom: newZoom, panX: newPanX });
    };

    container.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleNativeWheel);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      interactionRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startPanX: camera.panX,
      };
      setCursorMode('grabbing');
      return;
    }

    if (e.button !== 0) return;

    for (let i = project.components.length - 1; i >= 0; i--) {
      const comp = project.components[i];
      if (hitTestComponentSide(comp, sx, sy, width, height, camera, sideViewProjection)) {
        selectPart(comp.id, 'component');
        if (!comp.locked) {
          commitSnapshot();
          const worldPt = screenToXZ(sx, sy, width, height, camera);
          interactionRef.current = {
            mode: 'drag-z',
            componentId: comp.id,
            offsetMmZ: comp.z - worldPt.z,
          };
          setCursorMode('ns-resize');
        }
        return;
      }
    }

    selectPart(null, null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const state = interactionRef.current;

    if (state.mode === 'pan') {
      const dx = e.clientX - state.startClientX;
      setCamera({ panX: state.startPanX + dx });
      return;
    }

    if (state.mode === 'drag-z') {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const activeSnap = useProjectStore.getState().gridSnapMm;
      const worldPt = screenToXZ(sx, sy, canvas.clientWidth, canvas.clientHeight, camera);
      const nextZ = Math.max(0, snapValue(worldPt.z + state.offsetMmZ, activeSnap));
      updateComponent(state.componentId, { z: nextZ }, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    interactionRef.current = { mode: 'idle' };
    setCursorMode(spacePressed ? 'grab' : 'default');
  };

  const effectiveCursor =
    cursorMode !== 'default' ? cursorMode : spacePressed ? 'grab' : 'default';

  return (
    <div
      ref={containerRef}
      style={{ touchAction: 'none' }}
      className="relative w-full h-full bg-white touch-none"
    >
      <div
        className="absolute top-2 left-10 z-10 flex items-center border border-black bg-white font-mono text-[10px] select-none"
        aria-label="Elevation Projection"
      >
        <button
          type="button"
          onClick={() => setSideViewProjection('FRONT_XZ')}
          className={`px-2 py-0.5 uppercase tracking-wider transition-none ${
            sideViewProjection === 'FRONT_XZ'
              ? 'bg-black text-white font-semibold'
              : 'bg-white text-black hover:bg-black/10'
          }`}
        >
          FRONT X-Z
        </button>
        <button
          type="button"
          onClick={() => setSideViewProjection('SIDE_YZ')}
          className={`border-l border-black px-2 py-0.5 uppercase tracking-wider transition-none ${
            sideViewProjection === 'SIDE_YZ'
              ? 'bg-black text-white font-semibold'
              : 'bg-white text-black hover:bg-black/10'
          }`}
        >
          SIDE Y-Z
        </button>
      </div>
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: effectiveCursor, touchAction: 'none' }}
        className="block w-full h-full select-none touch-none bg-white"
      />
    </div>
  );
};
