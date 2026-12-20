import React, { useEffect, useRef } from 'react';
import {
  computeTileElevation,
  computeWaveImpulse,
} from '../engine/gridMotion';

const TILE_SIZE = 44;
const HOVER_RADIUS = 140;
const MAX_LIFT_PX = 4;
const WAVE_SPEED_PX_PER_SEC = 520;
const WAVE_BAND_WIDTH = 72;
const WAVE_MAX_RADIUS = 950;

interface WavePulse {
  x: number;
  y: number;
  startTime: number;
}

export interface InteractiveCadGridProps {
  interactive?: boolean;
}

export const InteractiveCadGrid: React.FC<InteractiveCadGridProps> = ({
  interactive = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      !interactive ||
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const drawStaticGrid = () => {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#EAEAEA';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= width; x += TILE_SIZE) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, height);
      }
      for (let y = 0; y <= height; y += TILE_SIZE) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(width, y + 0.5);
      }
      ctx.stroke();
    };

    if (prefersReducedMotion) {
      drawStaticGrid();
      window.addEventListener('resize', () => {
        resize();
        drawStaticGrid();
      });
      return () => {
        window.removeEventListener('resize', resize);
      };
    }

    let pointerX = -9999;
    let pointerY = -9999;
    let smoothX = -9999;
    let smoothY = -9999;
    let pointerActive = false;
    const waves: WavePulse[] = [];
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
      if (!pointerActive) {
        smoothX = pointerX;
        smoothY = pointerY;
        pointerActive = true;
      }
    };

    const handlePointerLeave = () => {
      pointerActive = false;
      pointerX = -9999;
      pointerY = -9999;
    };

    const handlePointerDown = (e: PointerEvent) => {
      waves.push({
        x: e.clientX,
        y: e.clientY,
        startTime: performance.now(),
      });
      if (waves.length > 4) {
        waves.shift();
      }
    };

    const renderFrame = (now: number) => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      if (pointerActive) {
        smoothX += (pointerX - smoothX) * 0.25;
        smoothY += (pointerY - smoothY) * 0.25;
      } else {
        smoothX = -9999;
        smoothY = -9999;
      }

      // Prune expired waves
      for (let i = waves.length - 1; i >= 0; i--) {
        const radius = ((now - waves[i].startTime) / 1000) * WAVE_SPEED_PX_PER_SEC;
        if (radius > WAVE_MAX_RADIUS) {
          waves.splice(i, 1);
        }
      }

      drawStaticGrid();

      const cols = Math.ceil(width / TILE_SIZE);
      const rows = Math.ceil(height / TILE_SIZE);
      const focalCol = pointerActive ? Math.floor(smoothX / TILE_SIZE) : -1;
      const focalRow = pointerActive ? Math.floor(smoothY / TILE_SIZE) : -1;

      const activeTiles: Array<{
        col: number;
        row: number;
        intensity: number;
        isFocal: boolean;
      }> = [];

      for (let r = 0; r < rows; r++) {
        const cy = r * TILE_SIZE + TILE_SIZE / 2;
        for (let c = 0; c < cols; c++) {
          const cx = c * TILE_SIZE + TILE_SIZE / 2;
          let hoverEl = 0;
          if (pointerActive) {
            const d = Math.hypot(cx - smoothX, cy - smoothY);
            hoverEl = computeTileElevation(d, HOVER_RADIUS);
          }

          let waveEl = 0;
          for (const w of waves) {
            const waveRadius = ((now - w.startTime) / 1000) * WAVE_SPEED_PX_PER_SEC;
            const dw = Math.hypot(cx - w.x, cy - w.y);
            const imp = computeWaveImpulse(dw, waveRadius, WAVE_BAND_WIDTH);
            const fade = Math.max(0, 1 - waveRadius / WAVE_MAX_RADIUS);
            waveEl = Math.max(waveEl, imp * fade * 0.85);
          }

          const intensity = Math.min(1, Math.max(hoverEl, waveEl));
          if (intensity > 0.03) {
            activeTiles.push({
              col: c,
              row: r,
              intensity,
              isFocal: c === focalCol && r === focalRow,
            });
          }
        }
      }

      // Paint lifted tiles back-to-front by intensity
      activeTiles.sort((a, b) => a.intensity - b.intensity);

      for (const tile of activeTiles) {
        const lift = tile.intensity * MAX_LIFT_PX;
        const x = tile.col * TILE_SIZE;
        const y = tile.row * TILE_SIZE - lift;

        // Sharp hard-edged monochrome offset shadow (zero blur)
        if (tile.intensity > 0.15) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(x + 3, y + 3, TILE_SIZE, TILE_SIZE);
        }

        // Crisp white tile surface
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

        // Interpolated border #E5E5E5 (229) -> #000000 (0)
        const ch = Math.round(229 * (1 - tile.intensity));
        ctx.strokeStyle = `rgb(${ch}, ${ch}, ${ch})`;
        ctx.lineWidth = tile.isFocal ? 1.5 : 1;
        ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

        if (tile.isFocal) {
          // 5px corner registration brackets
          const b = 5;
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          // Top-left
          ctx.moveTo(x + 2, y + 2 + b);
          ctx.lineTo(x + 2, y + 2);
          ctx.lineTo(x + 2 + b, y + 2);
          // Top-right
          ctx.moveTo(x + TILE_SIZE - 2 - b, y + 2);
          ctx.lineTo(x + TILE_SIZE - 2, y + 2);
          ctx.lineTo(x + TILE_SIZE - 2, y + 2 + b);
          // Bottom-left
          ctx.moveTo(x + 2, y + TILE_SIZE - 2 - b);
          ctx.lineTo(x + 2, y + TILE_SIZE - 2);
          ctx.lineTo(x + 2 + b, y + TILE_SIZE - 2);
          // Bottom-right
          ctx.moveTo(x + TILE_SIZE - 2 - b, y + TILE_SIZE - 2);
          ctx.lineTo(x + TILE_SIZE - 2, y + TILE_SIZE - 2);
          ctx.lineTo(x + TILE_SIZE - 2, y + TILE_SIZE - 2 - b);
          ctx.stroke();

          // Coordinate tag
          const colLabel = String(tile.col).padStart(2, '0');
          const rowLabel = String(tile.row).padStart(2, '0');
          ctx.fillStyle = '#000000';
          ctx.font = '600 8px "Space Mono", "JetBrains Mono", monospace';
          ctx.fillText(`X:${colLabel} Y:${rowLabel}`, x + 4, y + TILE_SIZE - 5);
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const handleResize = () => {
      resize();
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [interactive]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
};
