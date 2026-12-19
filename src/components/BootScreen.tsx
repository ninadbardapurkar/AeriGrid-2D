import React, { useEffect, useRef, useState } from 'react';
import { loadPartSvgs } from '../canvas/svgCache';

interface BootScreenProps {
  onComplete: () => void;
}

interface StageSpec {
  atMs: number;
  pct: number;
  label: string;
}

const STAGES: StageSpec[] = [
  { atMs: 0, pct: 20, label: '01 // DATUM & 120° RAILS' },
  { atMs: 180, pct: 40, label: '02 // LOCKING HEX HUB' },
  { atMs: 400, pct: 60, label: '03 // ENGAGING Y3 BOOMS' },
  { atMs: 660, pct: 85, label: '04 // DOCKING MOTORS & PIXHAWK' },
  { atMs: 900, pct: 100, label: '05 // ROTOR CHECK · SOLVER NOMINAL' },
];

const BOOM_ANGLES_DEG = [-150, -30, 90] as const;

const MOTOR_POSITIONS = [
  { id: 'm1', x: -86.6, y: -50, angleDeg: -150 },
  { id: 'm2', x: 86.6, y: -50, angleDeg: -30 },
  { id: 'm3', x: 0, y: 100, angleDeg: 90 },
] as const;

const HEX_HUB_PATH =
  'M -36 -44 L -52 -12 L -20 48 L 20 48 L 52 -12 L 36 -44 Z';

const HUB_TRUSS_POCKETS = [
  '-27,-37 -41,-17 -27,-17',
  '27,-37 27,-17 41,-17',
  '-27,-6 -41,-6 -27,18',
  '27,-6 27,18 41,-6',
];

const OUTER_HEX_POINTS: Array<[number, number]> = [
  [0, -148],
  [128.2, -74],
  [128.2, 74],
  [0, 148],
  [-128.2, 74],
  [-128.2, -74],
];

export const BootScreen: React.FC<BootScreenProps> = ({ onComplete }) => {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const [stageIndex, setStageIndex] = useState(
    prefersReducedMotion ? STAGES.length - 1 : 0
  );
  const [exiting, setExiting] = useState(false);

  const startedExitRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];

    const triggerExit = () => {
      if (cancelled || startedExitRef.current) return;
      startedExitRef.current = true;
      setStageIndex(STAGES.length - 1);
      setExiting(true);
      const t = window.setTimeout(() => {
        if (!cancelled) onCompleteRef.current();
      }, 220);
      timers.push(t);
    };

    if (!prefersReducedMotion) {
      for (let i = 1; i < STAGES.length; i++) {
        const t = window.setTimeout(() => {
          if (!cancelled && !startedExitRef.current) {
            setStageIndex(i);
          }
        }, STAGES[i].atMs);
        timers.push(t);
      }
    }

    const minDurationMs = prefersReducedMotion ? 450 : 1550;
    const animPromise = new Promise<void>((resolve) => {
      const t = window.setTimeout(resolve, minDurationMs);
      timers.push(t);
    });

    const fontsReady =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready.then(() => undefined).catch(() => undefined)
        : Promise.resolve();

    const readinessPromise = Promise.all([fontsReady, loadPartSvgs()]).then(
      () => undefined
    );

    // 3000ms hard fail-safe so the app never hangs offline
    const failsafeTimer = window.setTimeout(triggerExit, 3000);
    timers.push(failsafeTimer);

    void Promise.all([animPromise, readinessPromise]).then(triggerExit);

    const handleSkip = () => {
      triggerExit();
    };

    window.addEventListener('pointerdown', handleSkip, { once: true });
    window.addEventListener('keydown', handleSkip, { once: true });

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('pointerdown', handleSkip);
      window.removeEventListener('keydown', handleSkip);
    };
  }, [prefersReducedMotion]);

  const currentStage = STAGES[stageIndex] ?? STAGES[STAGES.length - 1];

  return (
    <div
      role="status"
      aria-label="AeroGrid 2D Boot Sequence"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-white boot-drafting-grid select-none transition-opacity duration-[220ms] ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* + Registration Crosshairs inset 20px from all four corners */}
      {[
        'top-[20px] left-[20px]',
        'top-[20px] right-[20px]',
        'bottom-[20px] left-[20px]',
        'bottom-[20px] right-[20px]',
      ].map((pos, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          className={`pointer-events-none fixed ${pos} h-3 w-3 -translate-x-1/2 -translate-y-1/2`}
        >
          <span className="absolute left-0 top-1/2 h-[1px] w-full -translate-y-1/2 bg-black" />
          <span className="absolute left-1/2 top-0 h-full w-[1px] -translate-x-1/2 bg-black" />
        </div>
      ))}

      {/* Central 240x240px Inline Mechanical Assembly */}
      <div className="flex flex-col items-center">
        <svg
          width="240"
          height="240"
          viewBox="-160 -160 320 320"
          className="overflow-visible"
          aria-hidden="true"
        >
          {/* Stage 1: Datum & 120° Trajectory Guide Rails (0ms–220ms) */}
          <g>
            {BOOM_ANGLES_DEG.map((deg) => (
              <g key={`rail-${deg}`} transform={`rotate(${deg})`}>
                <line
                  x1="0"
                  y1="0"
                  x2="132"
                  y2="0"
                  stroke="#000000"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                  className="boot-anim-linear"
                  style={{
                    transformOrigin: '0px 0px',
                    animationName: 'boot-rail-out',
                    animationDuration: '220ms',
                    animationDelay: '0ms',
                  }}
                />
              </g>
            ))}

            {/* Central COM Datum Reticle */}
            <g
              className="boot-anim"
              style={{
                transformOrigin: '0px 0px',
                animationName: 'boot-datum-in',
                animationDuration: '220ms',
                animationDelay: '0ms',
              }}
            >
              <circle cx="0" cy="0" r="6" fill="#FFFFFF" stroke="#000000" strokeWidth="1.25" />
              <line x1="-14" y1="0" x2="14" y2="0" stroke="#000000" strokeWidth="1" />
              <line x1="0" y1="-14" x2="0" y2="14" stroke="#000000" strokeWidth="1" />
            </g>
          </g>

          {/* Stage 3: Boom Insertion (400ms–720ms, staggered 65ms) */}
          {BOOM_ANGLES_DEG.map((deg, idx) => (
            <g key={`boom-${deg}`} transform={`rotate(${deg})`}>
              <g
                className="boot-anim"
                style={{
                  animationName: 'boot-slide-in-140',
                  animationDuration: '190ms',
                  animationDelay: `${400 + idx * 65}ms`,
                }}
              >
                <rect
                  x="30"
                  y="-5"
                  width="76"
                  height="10"
                  fill="#FFFFFF"
                  stroke="#000000"
                  strokeWidth="1.75"
                />
                <line
                  x1="34"
                  y1="0"
                  x2="100"
                  y2="0"
                  stroke="#000000"
                  strokeWidth="0.75"
                  strokeDasharray="2 3"
                  opacity="0.45"
                />
              </g>
            </g>
          ))}

          {/* Stage 2: Hub Core Convergence (180ms–460ms) */}
          <g>
            {/* Lower Hub Plate */}
            <g
              className="boot-anim"
              style={{
                animationName: 'boot-hub-bottom',
                animationDuration: '280ms',
                animationDelay: '180ms',
              }}
            >
              <path
                d={HEX_HUB_PATH}
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.25"
                strokeDasharray="4 3"
                transform="translate(0, 3)"
              />
            </g>

            {/* Upper Hub Plate with 4 triangular truss cutout pockets */}
            <g
              className="boot-anim"
              style={{
                animationName: 'boot-hub-top',
                animationDuration: '280ms',
                animationDelay: '180ms',
              }}
            >
              <path
                d={HEX_HUB_PATH}
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="2"
              />
              {HUB_TRUSS_POCKETS.map((pts, i) => (
                <polygon
                  key={i}
                  points={pts}
                  fill="#FFFFFF"
                  stroke="#000000"
                  strokeWidth="1.25"
                />
              ))}
            </g>

            {/* 140ms Black Corner-Bracket Clamp Flash */}
            <g
              className="boot-anim boot-transient"
              style={{
                transformOrigin: '0px 0px',
                animationName: 'boot-clamp-flash',
                animationDuration: '140ms',
                animationDelay: '420ms',
              }}
            >
              <path
                d="M -58 -40 L -58 -52 L -46 -52 M 46 -52 L 58 -52 L 58 -40 M -58 42 L -58 54 L -46 54 M 46 54 L 58 54 L 58 42"
                fill="none"
                stroke="#000000"
                strokeWidth="2.5"
              />
            </g>
          </g>

          {/* Stage 4: Avionics & Motors Lock-In (660ms–960ms) */}
          {/* 4a. Three Motor Bells flying radially from 160px */}
          {MOTOR_POSITIONS.map((m, idx) => (
            <g key={`motor-rail-${m.id}`} transform={`rotate(${m.angleDeg})`}>
              <g
                className="boot-anim"
                style={{
                  animationName: 'boot-slide-in-160',
                  animationDuration: '190ms',
                  animationDelay: `${660 + idx * 55}ms`,
                }}
              >
                <g transform="translate(100, 0)">
                  <circle
                    cx="0"
                    cy="0"
                    r="11"
                    fill="#FFFFFF"
                    stroke="#000000"
                    strokeWidth="1.75"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="6.5"
                    fill="none"
                    stroke="#000000"
                    strokeWidth="1"
                  />
                  <circle cx="0" cy="0" r="2.2" fill="#000000" />
                </g>
              </g>
            </g>
          ))}

          {/* 4b. Rear Yaw Servo snapping laterally from x = +90px onto rear boom above M3 */}
          <g
            className="boot-anim"
            style={{
              animationName: 'boot-servo-in',
              animationDuration: '180ms',
              animationDelay: '740ms',
            }}
          >
            <g transform="translate(0, 74)">
              <rect
                x="-9"
                y="-6"
                width="18"
                height="12"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <circle cx="4" cy="0" r="2.2" fill="#000000" />
              <line x1="-6" y1="0" x2="-1" y2="0" stroke="#000000" strokeWidth="1" />
            </g>
          </g>

          {/* 4c. Pixhawk FC Module dropping into (0,0) + 1.5px shockwave ring */}
          <circle
            cx="0"
            cy="0"
            r="26"
            fill="none"
            stroke="#000000"
            strokeWidth="1.5"
            className="boot-anim-linear boot-transient"
            style={{
              transformOrigin: '0px 0px',
              animationName: 'boot-shockwave',
              animationDuration: '240ms',
              animationDelay: '860ms',
            }}
          />
          <g
            className="boot-anim"
            style={{
              transformOrigin: '0px 0px',
              animationName: 'boot-fc-drop',
              animationDuration: '200ms',
              animationDelay: '760ms',
            }}
          >
            <rect
              x="-14"
              y="-22"
              width="28"
              height="44"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1.75"
            />
            <rect
              x="-10"
              y="-18"
              width="20"
              height="36"
              fill="none"
              stroke="#000000"
              strokeWidth="0.85"
            />
            {/* Forward orientation chevron */}
            <path d="M 0 -13 L -4 -6 L 4 -6 Z" fill="#000000" />
            <circle cx="0" cy="4" r="3" fill="#000000" />
          </g>

          {/* Stage 5: Propellers (nested in translate(mx, my) so spin centers on shaft) */}
          {MOTOR_POSITIONS.map((m, idx) => (
            <g key={`prop-${m.id}`} transform={`translate(${m.x}, ${m.y})`}>
              <g
                className="boot-anim"
                style={{
                  transformOrigin: '0px 0px',
                  animationName: 'boot-prop-snap',
                  animationDuration: '150ms',
                  animationDelay: `${900 + idx * 40}ms`,
                }}
              >
                <circle
                  cx="0"
                  cy="0"
                  r="38"
                  fill="none"
                  stroke="#000000"
                  strokeWidth="0.9"
                  strokeDasharray="4 4"
                />
                <g
                  className="boot-anim-linear"
                  style={{
                    transformOrigin: '0px 0px',
                    animationName: 'boot-prop-spin',
                    animationDuration: '320ms',
                    animationDelay: `${960 + idx * 40}ms`,
                  }}
                >
                  <g transform={`rotate(${m.angleDeg + 90})`}>
                    <path
                      d="M -36 -2.2 L -8 -3.5 L 8 3.5 L 36 2.2 L 36 -2.2 L 8 -3.5 L -8 3.5 L -36 2.2 Z"
                      fill="#000000"
                    />
                  </g>
                  <circle cx="0" cy="0" r="3.5" fill="#FFFFFF" stroke="#000000" strokeWidth="1.25" />
                </g>
              </g>
            </g>
          ))}

          {/* Stage 5b: Outer Hexagonal CAD Emblem Frame clamping inward */}
          <g
            className="boot-anim"
            style={{
              transformOrigin: '0px 0px',
              animationName: 'boot-emblem-clamp',
              animationDuration: '260ms',
              animationDelay: '1020ms',
            }}
          >
            <polygon
              points={OUTER_HEX_POINTS.map(([x, y]) => `${x},${y}`).join(' ')}
              fill="none"
              stroke="#000000"
              strokeWidth="2"
            />
            {/* Perimeter tick marks at the 6 vertices */}
            {OUTER_HEX_POINTS.map(([vx, vy], i) => {
              const len = Math.hypot(vx, vy);
              const ux = vx / len;
              const uy = vy / len;
              return (
                <line
                  key={i}
                  x1={vx - ux * 6}
                  y1={vy - uy * 6}
                  x2={vx + ux * 6}
                  y2={vy + uy * 6}
                  stroke="#000000"
                  strokeWidth="1.5"
                />
              );
            })}
          </g>
        </svg>

        {/* Synchronized Mechanical Telemetry Readout */}
        <div className="mt-5 flex w-[240px] flex-col items-center">
          <div className="font-mono text-sm font-bold uppercase tracking-[0.22em] text-black">
            AEROGRID 2D
          </div>

          <div className="mt-2.5 h-[6px] w-[240px] border border-black bg-white p-[1px]">
            <div
              className="h-full bg-black transition-[width] duration-150 ease-out"
              style={{ width: `${currentStage.pct}%` }}
            />
          </div>

          <div className="mt-2 w-full text-center font-mono text-[10px] font-semibold uppercase tracking-wider text-black tabular-nums">
            {currentStage.label}
          </div>
        </div>
      </div>

      {/* Bottom-right skip hint */}
      <div className="pointer-events-none fixed bottom-5 right-7 font-mono text-[10px] uppercase tracking-wider text-black opacity-50">
        CLICK OR PRESS ANY KEY TO SKIP
      </div>
    </div>
  );
};
