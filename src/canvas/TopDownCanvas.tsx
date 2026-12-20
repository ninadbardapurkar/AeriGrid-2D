import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useProjectStore } from '../store/useProjectStore';
import {
  buildEllipsePoly,
  buildRectPoly,
  isPointInPolygon,
} from '../engine/chassis';
import { resolveAnnotationAnchorMm } from '../engine/annotations';
import {
  getPropTipPositionsMm,
  hitTestPropellerMm,
} from '../engine/propeller';
import { DroneComponent, FrameArm, Point2D } from '../engine/types';
import { getPartSvgImage, subscribeSvgCache } from './svgCache';
import {
  chooseGridStep,
  getSiteMonoFontFamily,
  measureAnnotationBoxPx,
  renderTopDownScene,
  resizeCanvasToDisplaySize,
  snapPx,
} from './renderPrimitives';

const TOP_RULER_H = 24;
const LEFT_RULER_W = 40;
const MIN_ZOOM = 0.15;
const MAX_ZOOM = 8.0;

type InteractionState =
  | { mode: 'idle' }
  | {
      mode: 'pan';
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      mode: 'drag-component';
      componentId: string;
      offsetMmX: number;
      offsetMmY: number;
    }
  | {
      mode: 'rotate-component';
      componentId: string;
      centerX: number;
      centerY: number;
    }
  | {
      mode: 'drag-vertex';
      vertexIndex: number;
    }
  | {
      mode: 'drag-annotation-box';
      annotationId: string;
      offsetMmX: number;
      offsetMmY: number;
    }
  | {
      mode: 'drag-annotation-tip';
      annotationId: string;
    }
  | {
      mode: 'resize-prop';
      motorId: string;
    };

type SketchState =
  | { kind: 'idle' }
  | { kind: 'rect'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'circle'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'poly'; points: Point2D[]; cursorPt: Point2D | null };

function snapValue(val: number, snapMm: number): number {
  if (snapMm <= 0) return Math.round(val * 10) / 10;
  return Math.round(val / snapMm) * snapMm;
}

function worldToScreen(
  wx: number,
  wy: number,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number }
): { x: number; y: number } {
  return {
    x: width / 2 + camera.panX + wx * camera.zoom,
    y: height / 2 + camera.panY - wy * camera.zoom,
  };
}

function screenToWorld(
  sx: number,
  sy: number,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number }
): { x: number; y: number } {
  return {
    x: (sx - width / 2 - camera.panX) / camera.zoom,
    y: -(sy - height / 2 - camera.panY) / camera.zoom,
  };
}

function distToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return (px - ax) ** 2 + (py - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

function getRotationHandleScreenPos(
  comp: DroneComponent,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number }
): { x: number; y: number } {
  const center = worldToScreen(comp.x, comp.y, width, height, camera);
  const hPx = Math.max(12, comp.lengthMm * camera.zoom);
  const handleDist = hPx / 2 + 18;
  const rad = (comp.rotationDeg * Math.PI) / 180;
  return {
    x: center.x + handleDist * Math.sin(rad),
    y: center.y - handleDist * Math.cos(rad),
  };
}

function hitTestComponent(
  comp: DroneComponent,
  sx: number,
  sy: number,
  width: number,
  height: number,
  camera: { zoom: number; panX: number; panY: number }
): boolean {
  const center = worldToScreen(comp.x, comp.y, width, height, camera);
  const dx = sx - center.x;
  const dy = sy - center.y;
  const rad = (-comp.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;

  const halfW = Math.max(10, (comp.widthMm * camera.zoom) / 2) + 4;
  const halfH = Math.max(10, (comp.lengthMm * camera.zoom) / 2) + 4;
  return Math.abs(lx) <= halfW && Math.abs(ly) <= halfH;
}

function getArmWidthMm(arm: FrameArm): number {
  return arm.crossSection.kind === 'RECT'
    ? arm.crossSection.widthMm
    : arm.crossSection.odMm;
}

export const TopDownCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const interactionRef = useRef<InteractionState>({ mode: 'idle' });
  const sketchRef = useRef<SketchState>({ kind: 'idle' });
  const hoverSnappedPtRef = useRef<Point2D | null>(null);
  const [sketchTick, setSketchTick] = useState(0);
  const [spacePressed, setSpacePressed] = useState(false);
  const [cursorMode, setCursorMode] = useState<'default' | 'grab' | 'grabbing' | 'crosshair'>('default');
  const [, setSvgTick] = useState(0);
  const [editingAnn, setEditingAnn] = useState<{
    id: string;
    value: string;
    initialValue: string;
  } | null>(null);
  const [resizingPropDiamMm, setResizingPropDiamMm] = useState<number | null>(null);

  const project = useProjectStore((s) => s.project);
  const analysis = useProjectStore((s) => s.analysis);
  const selectedId = useProjectStore((s) => s.selectedId);
  const selectedKind = useProjectStore((s) => s.selectedKind);
  const gridSnapMm = useProjectStore((s) => s.gridSnapMm);
  const camera = useProjectStore((s) => s.camera);
  const fitRequestVersion = useProjectStore((s) => s.fitRequestVersion);
  const sideViewOpen = useProjectStore((s) => s.sideViewOpen);
  const chassisTool = useProjectStore((s) => s.chassisTool);
  const chassisMirrorX = project.chassis?.symmetryLockX ?? true;
  const showAnnotations = useProjectStore((s) => s.showAnnotations);
  const activePropMotorId = useProjectStore((s) => s.activePropMotorId);
  const selectPart = useProjectStore((s) => s.selectPart);
  const setCamera = useProjectStore((s) => s.setCamera);
  const setCursorWorld = useProjectStore((s) => s.setCursorWorld);
  const setViewportSize = useProjectStore((s) => s.setViewportSize);
  const fitToFrame = useProjectStore((s) => s.fitToFrame);
  const updateComponent = useProjectStore((s) => s.updateComponent);
  const updateChassisVertex = useProjectStore((s) => s.updateChassisVertex);
  const insertChassisVertex = useProjectStore((s) => s.insertChassisVertex);
  const removeChassisVertex = useProjectStore((s) => s.removeChassisVertex);
  const setChassisTool = useProjectStore((s) => s.setChassisTool);
  const applyChassisShape = useProjectStore((s) => s.applyChassisShape);
  const updateAnnotation = useProjectStore((s) => s.updateAnnotation);
  const deleteAnnotation = useProjectStore((s) => s.deleteAnnotation);
  const setActivePropMotorId = useProjectStore((s) => s.setActivePropMotorId);
  const setMotorPropDiameter = useProjectStore((s) => s.setMotorPropDiameter);
  const commitSnapshot = useProjectStore((s) => s.commitSnapshot);
  const hasInitialFitRef = useRef(false);

  // Re-render when SVGs finish preloading
  useEffect(() => {
    return subscribeSvgCache(() => setSvgTick((t) => t + 1));
  }, []);

  // Track Spacebar for panning + Sketching keyboard shortcuts (Enter/Backspace/Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        setSpacePressed(true);
        return;
      }

      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedKind === 'annotation' &&
        selectedId &&
        !editingAnn
      ) {
        e.preventDefault();
        deleteAnnotation(selectedId);
        return;
      }

      if (e.key === 'Escape' && activePropMotorId) {
        e.preventDefault();
        setActivePropMotorId(null);
        return;
      }

      if (chassisTool !== 'edit') {
        const sk = sketchRef.current;
        if (e.key === 'Escape') {
          e.preventDefault();
          if (sk.kind !== 'idle') {
            sketchRef.current = { kind: 'idle' };
            setSketchTick((t) => t + 1);
          } else {
            setChassisTool('edit');
          }
        } else if (e.key === 'Backspace' && sk.kind === 'poly') {
          e.preventDefault();
          if (sk.points.length <= 1) {
            sketchRef.current = { kind: 'idle' };
          } else {
            sketchRef.current = {
              ...sk,
              points: sk.points.slice(0, -1),
            };
          }
          setSketchTick((t) => t + 1);
        } else if (e.key === 'Enter' && sk.kind === 'poly') {
          e.preventDefault();
          if (sk.points.length >= 3) {
            applyChassisShape(sk.points);
          }
          sketchRef.current = { kind: 'idle' };
          setSketchTick((t) => t + 1);
        }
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
  }, [
    selectedKind,
    selectedId,
    editingAnn,
    chassisTool,
    setChassisTool,
    applyChassisShape,
    deleteAnnotation,
    activePropMotorId,
    setActivePropMotorId,
  ]);

  // Clear active draft if tool changes
  useEffect(() => {
    sketchRef.current = { kind: 'idle' };
    setSketchTick((t) => t + 1);
  }, [chassisTool, selectedKind]);

  // Main render pass
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = resizeCanvasToDisplaySize(canvas, ctx);

    // 1. Pure #FFFFFF drafting surface
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Clip viewport to area inside rulers
    ctx.save();
    ctx.beginPath();
    ctx.rect(LEFT_RULER_W, TOP_RULER_H, width - LEFT_RULER_W, height - TOP_RULER_H);
    ctx.clip();

    const { minorMm, majorMm } = chooseGridStep(camera.zoom, gridSnapMm);
    const topLeftWorld = screenToWorld(LEFT_RULER_W, TOP_RULER_H, width, height, camera);
    const bottomRightWorld = screenToWorld(width, height, width, height, camera);
    const minX = Math.floor(Math.min(topLeftWorld.x, bottomRightWorld.x) / minorMm) * minorMm;
    const maxX = Math.ceil(Math.max(topLeftWorld.x, bottomRightWorld.x) / minorMm) * minorMm;
    const minY = Math.floor(Math.min(topLeftWorld.y, bottomRightWorld.y) / minorMm) * minorMm;
    const maxY = Math.ceil(Math.max(topLeftWorld.y, bottomRightWorld.y) / minorMm) * minorMm;

    renderTopDownScene(ctx, project, analysis, {
      leftPx: LEFT_RULER_W,
      topPx: TOP_RULER_H,
      width,
      height,
      camera,
      gridSnapMm,
      selectedId,
      selectedKind,
      chassisTool,
      showAnnotations,
      editingAnnotationId: editingAnn?.id ?? null,
      activePropMotorId,
      resizingPropDiamMm,
      isExport: false,
      getSvg: getPartSvgImage,
    });
    // Layer 6.5: Interactive Chassis Sketch Preview + Mirrored Ghost + Dimension Badge
    const sk = sketchRef.current;
    if (chassisTool !== 'edit' && sk.kind !== 'idle') {
      const drawPolyPreview = (pts: Point2D[], dashed: boolean) => {
        if (pts.length < 2) return;
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = dashed ? 1.25 : 1.75;
        ctx.setLineDash(dashed ? [4, 4] : [6, 3]);
        ctx.beginPath();
        const s0 = worldToScreen(pts[0].x, pts[0].y, width, height, camera);
        ctx.moveTo(s0.x, s0.y);
        for (let i = 1; i < pts.length; i++) {
          const si = worldToScreen(pts[i].x, pts[i].y, width, height, camera);
          ctx.lineTo(si.x, si.y);
        }
        if (sk.kind !== 'poly') ctx.closePath();
        ctx.stroke();
        ctx.restore();
      };

      let previewPts: Point2D[] = [];
      let dimText = '';
      let badgeAnchorWorld: Point2D = { x: 0, y: 0 };

      if (sk.kind === 'rect') {
        previewPts = buildRectPoly(sk.x1, sk.y1, sk.x2, sk.y2);
        const wMm = Math.abs(sk.x2 - sk.x1);
        const hMm = Math.abs(sk.y2 - sk.y1);
        dimText = `${wMm.toFixed(0)} × ${hMm.toFixed(0)} mm`;
        badgeAnchorWorld = { x: (sk.x1 + sk.x2) / 2, y: Math.max(sk.y1, sk.y2) };
      } else if (sk.kind === 'circle') {
        previewPts = buildEllipsePoly(sk.cx, sk.cy, sk.rx, sk.ry, 32);
        const isCircle = Math.abs(sk.rx - sk.ry) < 0.5;
        dimText = isCircle
          ? `Ø ${(sk.rx * 2).toFixed(0)} mm`
          : `${(sk.rx * 2).toFixed(0)} × ${(sk.ry * 2).toFixed(0)} mm`;
        badgeAnchorWorld = { x: sk.cx, y: sk.cy + sk.ry };
      } else if (sk.kind === 'poly') {
        previewPts = sk.cursorPt ? [...sk.points, sk.cursorPt] : [...sk.points];
        if (sk.points.length > 0) {
          const last = sk.cursorPt ?? sk.points[sk.points.length - 1];
          dimText = `${sk.points.length} PTS`;
          badgeAnchorWorld = last;
        }
      }

      if (previewPts.length >= 2) {
        drawPolyPreview(previewPts, false);
        if (chassisMirrorX) {
          drawPolyPreview(
            previewPts.map((p) => ({ x: -p.x, y: p.y })),
            true
          );
        }
      }

      if (sk.kind === 'poly') {
        for (let i = 0; i < sk.points.length; i++) {
          const sp = worldToScreen(sk.points[i].x, sk.points[i].y, width, height, camera);
          ctx.save();
          ctx.fillStyle = i === 0 ? '#000000' : '#FFFFFF';
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1.5;
          ctx.fillRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
          ctx.strokeRect(sp.x - 3.5, sp.y - 3.5, 7, 7);
          ctx.restore();
        }
      }

      if (dimText) {
        const bp = worldToScreen(
          badgeAnchorWorld.x,
          badgeAnchorWorld.y,
          width,
          height,
          camera
        );
        ctx.save();
        ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
        const tw = Math.ceil(ctx.measureText(dimText).width) + 10;
        const bx = Math.round(bp.x - tw / 2);
        const by = Math.round(bp.y - 24);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(bx, by, tw, 16);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 15);
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dimText, bx + tw / 2, by + 8.5);
        ctx.restore();
      }
    }

    // Layer 6.6: Snap-intersection 5px crosshair dot while dragging or sketching
    const isActivelyDraggingOrSketching =
      interactionRef.current.mode === 'drag-component' ||
      interactionRef.current.mode === 'drag-vertex' ||
      chassisTool !== 'edit';
    if (isActivelyDraggingOrSketching && hoverSnappedPtRef.current) {
      const sp = worldToScreen(
        hoverSnappedPtRef.current.x,
        hoverSnappedPtRef.current.y,
        width,
        height,
        camera
      );
      ctx.save();
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sp.x - 5, sp.y);
      ctx.lineTo(sp.x + 5, sp.y);
      ctx.moveTo(sp.x, sp.y - 5);
      ctx.lineTo(sp.x, sp.y + 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // End viewport clip

    // 9. Top & Left Dynamic Coordinate Rulers
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, TOP_RULER_H);
    ctx.fillRect(0, 0, LEFT_RULER_W, height);

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, snapPx(TOP_RULER_H - 1));
    ctx.lineTo(width, snapPx(TOP_RULER_H - 1));
    ctx.moveTo(snapPx(LEFT_RULER_W - 1), 0);
    ctx.lineTo(snapPx(LEFT_RULER_W - 1), height);
    ctx.stroke();

    ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#000000';

    // Top ruler ticks (X axis)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (let x = minX; x <= maxX; x += minorMm) {
      const sx = worldToScreen(x, 0, width, height, camera).x;
      if (sx < LEFT_RULER_W || sx > width) continue;
      const isMajor = Math.abs(x % majorMm) < 1e-6;
      const tickH = isMajor ? 8 : 4;
      ctx.beginPath();
      ctx.moveTo(snapPx(sx), TOP_RULER_H - 1);
      ctx.lineTo(snapPx(sx), TOP_RULER_H - 1 - tickH);
      ctx.stroke();
      if (isMajor) {
        ctx.fillText(`${Math.round(x)}`, Math.round(sx) + 3, 3);
      }
    }

    // Left ruler ticks (Y axis)
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let y = minY; y <= maxY; y += minorMm) {
      const sy = worldToScreen(0, y, width, height, camera).y;
      if (sy < TOP_RULER_H || sy > height) continue;
      const isMajor = Math.abs(y % majorMm) < 1e-6;
      const tickW = isMajor ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(LEFT_RULER_W - 1, snapPx(sy));
      ctx.lineTo(LEFT_RULER_W - 1 - tickW, snapPx(sy));
      ctx.stroke();
      if (isMajor) {
        ctx.fillText(`${Math.round(y)}`, LEFT_RULER_W - 7, Math.round(sy));
      }
    }

    // Corner datum box
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LEFT_RULER_W - 1, TOP_RULER_H - 1);
    ctx.fillStyle = '#000000';
    ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MM', LEFT_RULER_W / 2, TOP_RULER_H / 2);
  }, [
    project,
    analysis,
    selectedId,
    selectedKind,
    camera,
    gridSnapMm,
    chassisTool,
    showAnnotations,
    editingAnn,
    activePropMotorId,
    resizingPropDiamMm,
    sketchTick,
  ]);

  useEffect(() => {
    const id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, [draw]);

  // ResizeObserver for crisp DPR updates & initial auto-fit
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
        setViewportSize(canvas.clientWidth, canvas.clientHeight);
        if (!hasInitialFitRef.current) {
          hasInitialFitRef.current = true;
          fitToFrame();
        }
      }
      requestAnimationFrame(draw);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [draw, setViewportSize, fitToFrame]);

  // Auto-fit whenever preset changes or Side-View drawer toggles
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0) {
        setViewportSize(canvas.clientWidth, canvas.clientHeight);
      }
      fitToFrame();
    });
    return () => cancelAnimationFrame(id);
  }, [project.id, project.presetId, sideViewOpen, setViewportSize, fitToFrame]);

  // Sync live canvas dimensions whenever FIT or F is triggered
  const lastFitVersionRef = useRef(fitRequestVersion);
  useEffect(() => {
    if (fitRequestVersion <= lastFitVersionRef.current) return;
    lastFitVersionRef.current = fitRequestVersion;
    const canvas = canvasRef.current;
    const { viewportSize } = useProjectStore.getState();
    if (
      canvas &&
      canvas.clientWidth > 0 &&
      canvas.clientHeight > 0 &&
      (canvas.clientWidth !== viewportSize.width ||
        canvas.clientHeight !== viewportSize.height)
    ) {
      setViewportSize(canvas.clientWidth, canvas.clientHeight);
      lastFitVersionRef.current = fitRequestVersion + 1;
      fitToFrame();
    }
  }, [fitRequestVersion, setViewportSize, fitToFrame]);

  // Native non-passive wheel listener on canvas container to lock zoom to graph canvas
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
      const sy = e.clientY - rect.top;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width <= 0 || height <= 0) return;

      const { camera: curCam, setCamera: updateCam } = useProjectStore.getState();
      const zoomFactor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, curCam.zoom * zoomFactor));
      if (newZoom === curCam.zoom) return;

      const worldUnderCursor = screenToWorld(sx, sy, width, height, curCam);
      const newPanX = sx - width / 2 - worldUnderCursor.x * newZoom;
      const newPanY = sy - height / 2 + worldUnderCursor.y * newZoom;

      updateCam({ zoom: newZoom, panX: newPanX, panY: newPanY });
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

    // Middle-click or Space+Left-click pans
    if (e.button === 1 || (e.button === 0 && spacePressed)) {
      interactionRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
      };
      setCursorMode('grabbing');
      return;
    }

    // Right-click on a chassis vertex removes it (min 3 vertices)
    if (e.button === 2 && selectedKind === 'chassis' && project.chassis) {
      const verts = project.chassis.vertices;
      for (let i = 0; i < verts.length; i++) {
        const vp = worldToScreen(verts[i].x, verts[i].y, width, height, camera);
        if (Math.hypot(sx - vp.x, sy - vp.y) <= 9) {
          removeChassisVertex(i);
          return;
        }
      }
      return;
    }

    if (e.button !== 0) return;

    // Interactive Chassis Sketching Mode (RECT / CIRCLE / POLY)
    if (chassisTool !== 'edit') {
      const activeSnap = useProjectStore.getState().gridSnapMm;
      const worldPt = screenToWorld(sx, sy, width, height, camera);
      const wx = snapValue(worldPt.x, activeSnap);
      const wy = snapValue(worldPt.y, activeSnap);

      if (chassisTool === 'rect') {
        sketchRef.current = { kind: 'rect', x1: wx, y1: wy, x2: wx, y2: wy };
        setSketchTick((t) => t + 1);
        return;
      }

      if (chassisTool === 'circle') {
        sketchRef.current = { kind: 'circle', cx: wx, cy: wy, rx: 0, ry: 0 };
        setSketchTick((t) => t + 1);
        return;
      }

      if (chassisTool === 'poly') {
        const sk = sketchRef.current;
        if (sk.kind === 'poly' && sk.points.length >= 3) {
          const startScreen = worldToScreen(
            sk.points[0].x,
            sk.points[0].y,
            width,
            height,
            camera
          );
          if (Math.hypot(sx - startScreen.x, sy - startScreen.y) <= 10) {
            applyChassisShape(sk.points);
            sketchRef.current = { kind: 'idle' };
            setSketchTick((t) => t + 1);
            return;
          }
        }
        const nextPoints =
          sk.kind === 'poly' ? [...sk.points, { x: wx, y: wy }] : [{ x: wx, y: wy }];
        sketchRef.current = {
          kind: 'poly',
          points: nextPoints,
          cursorPt: { x: wx, y: wy },
        };
        setSketchTick((t) => t + 1);
        return;
      }
    }

    // 0. If chassis is selected in VERTICES edit mode, hit-test vertex handles first
    if (selectedKind === 'chassis' && project.chassis) {
      const verts = project.chassis.vertices;
      for (let i = 0; i < verts.length; i++) {
        const vp = worldToScreen(verts[i].x, verts[i].y, width, height, camera);
        if (Math.hypot(sx - vp.x, sy - vp.y) <= 9) {
          commitSnapshot();
          interactionRef.current = { mode: 'drag-vertex', vertexIndex: i };
          setCursorMode('grabbing');
          return;
        }
      }
    }

    // 0.5 Hit-test annotations (tip handle first, then text boxes)
    if (showAnnotations) {
      const annotations = project.annotations ?? [];
      if (selectedKind === 'annotation' && selectedId) {
        const selAnn = annotations.find((a) => a.id === selectedId);
        if (selAnn) {
          const anchorMm = resolveAnnotationAnchorMm(selAnn, project.components);
          const tipPx = worldToScreen(anchorMm.x, anchorMm.y, width, height, camera);
          if (Math.hypot(sx - tipPx.x, sy - tipPx.y) <= 9) {
            commitSnapshot();
            interactionRef.current = {
              mode: 'drag-annotation-tip',
              annotationId: selAnn.id,
            };
            setCursorMode('crosshair');
            return;
          }
        }
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        for (let i = annotations.length - 1; i >= 0; i--) {
          const ann = annotations[i];
          const metrics = measureAnnotationBoxPx(ctx, ann.text, false);
          const boxCenterPx = worldToScreen(
            ann.boxPosMm.x,
            ann.boxPosMm.y,
            width,
            height,
            camera
          );
          if (
            Math.abs(sx - boxCenterPx.x) <= metrics.boxW / 2 + 2 &&
            Math.abs(sy - boxCenterPx.y) <= metrics.boxH / 2 + 2
          ) {
            selectPart(ann.id, 'annotation');
            commitSnapshot();
            const worldPt = screenToWorld(sx, sy, width, height, camera);
            interactionRef.current = {
              mode: 'drag-annotation-box',
              annotationId: ann.id,
              offsetMmX: ann.boxPosMm.x - worldPt.x,
              offsetMmY: ann.boxPosMm.y - worldPt.y,
            };
            setCursorMode('grabbing');
            return;
          }
        }
      }
    }

    // 0.75 Hit-test active propeller tip resize handles
    if (activePropMotorId) {
      const propMotor = project.components.find((c) => c.id === activePropMotorId);
      if (propMotor) {
        const tips = getPropTipPositionsMm(propMotor, project.arms);
        for (const tip of tips) {
          const tp = worldToScreen(tip.x, tip.y, width, height, camera);
          if (Math.hypot(sx - tp.x, sy - tp.y) <= 9) {
            commitSnapshot();
            interactionRef.current = { mode: 'resize-prop', motorId: propMotor.id };
            setResizingPropDiamMm(propMotor.propDiameterMm ?? 254);
            setCursorMode('crosshair');
            return;
          }
        }
      }
    }

    // 1. Check rotation handle on currently selected component
    if (selectedId && selectedKind === 'component') {
      const selComp = project.components.find((c) => c.id === selectedId);
      if (selComp && !selComp.locked) {
        const handle = getRotationHandleScreenPos(selComp, width, height, camera);
        if (Math.hypot(sx - handle.x, sy - handle.y) <= 10) {
          commitSnapshot();
          interactionRef.current = {
            mode: 'rotate-component',
            componentId: selComp.id,
            centerX: selComp.x,
            centerY: selComp.y,
          };
          setCursorMode('crosshair');
          return;
        }
      }
    }

    // 2. Hit-test components (reverse order = top-most first)
    for (let i = project.components.length - 1; i >= 0; i--) {
      const comp = project.components[i];
      if (hitTestComponent(comp, sx, sy, width, height, camera)) {
        selectPart(comp.id, 'component');
        if (comp.category !== 'motor') {
          setActivePropMotorId(null);
        }
        if (!comp.locked) {
          commitSnapshot();
          const worldPt = screenToWorld(sx, sy, width, height, camera);
          interactionRef.current = {
            mode: 'drag-component',
            componentId: comp.id,
            offsetMmX: comp.x - worldPt.x,
            offsetMmY: comp.y - worldPt.y,
          };
          setCursorMode('grabbing');
        }
        return;
      }
    }

    // 2.5 Hit-test propeller blades (outside r<=14mm motor bell) or ±6px of sweep ring
    {
      const worldPt = screenToWorld(sx, sy, width, height, camera);
      for (let i = project.components.length - 1; i >= 0; i--) {
        const comp = project.components[i];
        if (
          comp.category === 'motor' &&
          hitTestPropellerMm(comp, project.arms, worldPt, camera.zoom)
        ) {
          selectPart(comp.id, 'component');
          setActivePropMotorId(comp.id);
          return;
        }
      }
    }

    // 3. Hit-test arms
    for (let i = project.arms.length - 1; i >= 0; i--) {
      const arm = project.arms[i];
      const p1 = worldToScreen(arm.startX, arm.startY, width, height, camera);
      const p2 = worldToScreen(arm.endX, arm.endY, width, height, camera);
      const hitRadius = Math.max(8, (getArmWidthMm(arm) * camera.zoom) / 2 + 4);
      if (distToSegmentSq(sx, sy, p1.x, p1.y, p2.x, p2.y) <= hitRadius * hitRadius) {
        selectPart(arm.id, 'arm');
        return;
      }
    }

    // 4. Hit-test chassis baseplate polygon
    if (project.chassis && project.chassis.vertices.length >= 3) {
      const worldPt = screenToWorld(sx, sy, width, height, camera);
      const inside = isPointInPolygon(worldPt, project.chassis.vertices);
      let nearEdge = false;
      if (!inside) {
        const verts = project.chassis.vertices;
        for (let i = 0; i < verts.length; i++) {
          const p1 = worldToScreen(verts[i].x, verts[i].y, width, height, camera);
          const p2 = worldToScreen(
            verts[(i + 1) % verts.length].x,
            verts[(i + 1) % verts.length].y,
            width,
            height,
            camera
          );
          if (distToSegmentSq(sx, sy, p1.x, p1.y, p2.x, p2.y) <= 64) {
            nearEdge = true;
            break;
          }
        }
      }
      if (inside || nearEdge) {
        selectPart('chassis', 'chassis');
        return;
      }
    }

    // 5. Empty space clears selection and begins canvas pan on drag
    selectPart(null, null);
    if (e.button === 0) {
      interactionRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: camera.panX,
        startPanY: camera.panY,
      };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const state = interactionRef.current;

    if (state.mode === 'pan') {
      const dx = e.clientX - state.startClientX;
      const dy = e.clientY - state.startClientY;
      setCamera({
        panX: state.startPanX + dx,
        panY: state.startPanY + dy,
      });
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const activeSnap = useProjectStore.getState().gridSnapMm;
    const worldPt = screenToWorld(sx, sy, canvas.clientWidth, canvas.clientHeight, camera);
    const snappedCursor = {
      x: snapValue(worldPt.x, activeSnap),
      y: snapValue(worldPt.y, activeSnap),
    };
    hoverSnappedPtRef.current = snappedCursor;
    setCursorWorld(snappedCursor);

    // Interactive Chassis Sketching Preview
    if (chassisTool !== 'edit') {
      const wx = snappedCursor.x;
      const wy = snappedCursor.y;
      const sk = sketchRef.current;

      if (sk.kind === 'rect') {
        sketchRef.current = { ...sk, x2: wx, y2: wy };
        setSketchTick((t) => t + 1);
        return;
      }
      if (sk.kind === 'circle') {
        let rx = Math.abs(wx - sk.cx);
        let ry = Math.abs(wy - sk.cy);
        if (e.shiftKey) {
          const r = Math.max(rx, ry);
          rx = r;
          ry = r;
        }
        sketchRef.current = { ...sk, rx, ry };
        setSketchTick((t) => t + 1);
        return;
      }
      if (sk.kind === 'poly') {
        sketchRef.current = { ...sk, cursorPt: { x: wx, y: wy } };
        setSketchTick((t) => t + 1);
        return;
      }
      setSketchTick((t) => t + 1);
      return;
    }

    if (state.mode === 'drag-component') {
      const nextX = snapValue(worldPt.x + state.offsetMmX, activeSnap);
      const nextY = snapValue(worldPt.y + state.offsetMmY, activeSnap);
      updateComponent(state.componentId, { x: nextX, y: nextY }, false);
      return;
    }

    if (state.mode === 'drag-vertex') {
      const nextX = snapValue(worldPt.x, activeSnap);
      const nextY = snapValue(worldPt.y, activeSnap);
      updateChassisVertex(state.vertexIndex, nextX, nextY, false);
      return;
    }

    if (state.mode === 'drag-annotation-box') {
      const nextX = snapValue(worldPt.x + state.offsetMmX, activeSnap);
      const nextY = snapValue(worldPt.y + state.offsetMmY, activeSnap);
      updateAnnotation(
        state.annotationId,
        { boxPosMm: { x: nextX, y: nextY } },
        false
      );
      return;
    }

    if (state.mode === 'drag-annotation-tip') {
      const wx = snapValue(worldPt.x, activeSnap);
      const wy = snapValue(worldPt.y, activeSnap);
      const ann = (project.annotations ?? []).find(
        (a) => a.id === state.annotationId
      );
      if (ann) {
        let offsetX = wx;
        let offsetY = wy;
        if (ann.targetComponentId) {
          const comp = project.components.find(
            (c) => c.id === ann.targetComponentId
          );
          if (comp) {
            offsetX = wx - comp.x;
            offsetY = wy - comp.y;
          }
        }
        updateAnnotation(
          state.annotationId,
          { anchorOffsetMm: { x: offsetX, y: offsetY } },
          false
        );
      }
      return;
    }

    if (state.mode === 'resize-prop') {
      const motor = project.components.find((c) => c.id === state.motorId);
      if (motor) {
        const rMm = Math.hypot(worldPt.x - motor.x, worldPt.y - motor.y);
        const rawDiam = rMm * 2;
        const step = e.shiftKey ? 1 : 12.7; // 0.5" default, 1mm with Shift
        const snapped = Math.round(rawDiam / step) * step;
        const clamped = Math.round(Math.max(76.2, Math.min(508, snapped)) * 10) / 10;
        setResizingPropDiamMm(clamped);
        setMotorPropDiameter(state.motorId, clamped, false, false);
      }
      return;
    }

    if (state.mode === 'rotate-component') {
      const angleRad = Math.atan2(worldPt.x - state.centerX, worldPt.y - state.centerY);
      let deg = (angleRad * 180) / Math.PI;
      if (deg < 0) deg += 360;
      const snappedDeg = Math.round(deg);
      updateComponent(state.componentId, { rotationDeg: snappedDeg }, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }

    if (chassisTool !== 'edit') {
      const sk = sketchRef.current;
      if (sk.kind === 'rect') {
        const poly = buildRectPoly(sk.x1, sk.y1, sk.x2, sk.y2);
        if (poly.length >= 3) {
          applyChassisShape(poly);
        }
        sketchRef.current = { kind: 'idle' };
        setSketchTick((t) => t + 1);
      } else if (sk.kind === 'circle') {
        const poly = buildEllipsePoly(sk.cx, sk.cy, sk.rx, sk.ry, 32);
        if (poly.length >= 3) {
          applyChassisShape(poly);
        }
        sketchRef.current = { kind: 'idle' };
        setSketchTick((t) => t + 1);
      }
    }

    interactionRef.current = { mode: 'idle' };
    setResizingPropDiamMm(null);
    setCursorMode(spacePressed ? 'grab' : 'default');
  };

  const effectiveCursor =
    cursorMode !== 'default'
      ? cursorMode
      : spacePressed
        ? 'grab'
        : chassisTool !== 'edit'
          ? 'crosshair'
          : 'default';

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    // Double-click annotation box -> inline text edit
    if (showAnnotations) {
      const ctx = canvas.getContext('2d');
      const annotations = project.annotations ?? [];
      if (ctx) {
        for (let i = annotations.length - 1; i >= 0; i--) {
          const ann = annotations[i];
          const metrics = measureAnnotationBoxPx(ctx, ann.text, false);
          const boxCenterPx = worldToScreen(
            ann.boxPosMm.x,
            ann.boxPosMm.y,
            width,
            height,
            camera
          );
          if (
            Math.abs(sx - boxCenterPx.x) <= metrics.boxW / 2 + 2 &&
            Math.abs(sy - boxCenterPx.y) <= metrics.boxH / 2 + 2
          ) {
            selectPart(ann.id, 'annotation');
            setEditingAnn({
              id: ann.id,
              value: ann.text,
              initialValue: ann.text,
            });
            return;
          }
        }
      }
    }

    if (chassisTool === 'poly') {
      const sk = sketchRef.current;
      if (sk.kind === 'poly' && sk.points.length >= 3) {
        applyChassisShape(sk.points);
      }
      sketchRef.current = { kind: 'idle' };
      setSketchTick((t) => t + 1);
      return;
    }

    if (!project.chassis || project.chassis.vertices.length < 3) return;
    const verts = project.chassis.vertices;

    let bestEdge = -1;
    let bestDistSq = 100; // 10px threshold
    for (let i = 0; i < verts.length; i++) {
      const p1 = worldToScreen(verts[i].x, verts[i].y, width, height, camera);
      const p2 = worldToScreen(
        verts[(i + 1) % verts.length].x,
        verts[(i + 1) % verts.length].y,
        width,
        height,
        camera
      );
      const dSq = distToSegmentSq(sx, sy, p1.x, p1.y, p2.x, p2.y);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestEdge = i;
      }
    }

    if (bestEdge !== -1) {
      const activeSnap = useProjectStore.getState().gridSnapMm;
      const worldPt = screenToWorld(sx, sy, width, height, camera);
      insertChassisVertex(
        bestEdge,
        snapValue(worldPt.x, activeSnap),
        snapValue(worldPt.y, activeSnap)
      );
      selectPart('chassis', 'chassis');
    }
  };

  const editingOverlay = (() => {
    if (!editingAnn || !canvasRef.current) return null;
    const ann = (project.annotations ?? []).find((a) => a.id === editingAnn.id);
    if (!ann) return null;
    const width = canvasRef.current.clientWidth;
    const height = canvasRef.current.clientHeight;
    const boxCenterPx = worldToScreen(
      ann.boxPosMm.x,
      ann.boxPosMm.y,
      width,
      height,
      camera
    );
    const lines = editingAnn.value.split('\n');
    const maxLen = Math.max(8, ...lines.map((l) => l.length));
    const estW = Math.max(90, maxLen * 6.5 + 16);
    const estH = Math.max(24, lines.length * 13 + 10);
    return {
      left: Math.round(boxCenterPx.x - estW / 2),
      top: Math.round(boxCenterPx.y - estH / 2),
      width: Math.round(estW),
      height: Math.round(estH),
    };
  })();

  const commitInlineEdit = () => {
    if (!editingAnn) return;
    const nextText = editingAnn.value.trim() || editingAnn.initialValue;
    if (nextText !== editingAnn.initialValue) {
      updateAnnotation(editingAnn.id, { text: nextText }, true);
    }
    setEditingAnn(null);
  };

  return (
    <div
      ref={containerRef}
      style={{ touchAction: 'none' }}
      className="relative w-full h-full bg-white touch-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          hoverSnappedPtRef.current = null;
          setCursorWorld(null);
        }}
        onDoubleClick={handleDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: effectiveCursor, touchAction: 'none' }}
        className="block w-full h-full select-none touch-none bg-white"
      />
      {editingAnn && editingOverlay && (
        <textarea
          autoFocus
          value={editingAnn.value}
          onChange={(e) =>
            setEditingAnn({ ...editingAnn, value: e.target.value })
          }
          onBlur={commitInlineEdit}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              setEditingAnn(null);
            } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              commitInlineEdit();
            }
          }}
          style={{
            left: editingOverlay.left,
            top: editingOverlay.top,
            width: editingOverlay.width,
            height: editingOverlay.height,
            fontFamily: getSiteMonoFontFamily(),
            fontSize: '10px',
            lineHeight: '13px',
            padding: '4px 6px',
          }}
          className="absolute z-40 resize-none border-2 border-black bg-white font-semibold uppercase text-black focus:outline-none"
        />
      )}
    </div>
  );
};
