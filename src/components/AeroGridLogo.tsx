import React from 'react';

export interface AeroGridLogoProps {
  size?: number;
  inverted?: boolean;
  className?: string;
}

const ARM_ANGLES = [-150, -30, 90] as const;

const OUTER_HEX_POINTS =
  '0,-148 128.2,-74 128.2,74 0,148 -128.2,74 -128.2,-74';

const INNER_HUB_POINTS = '0,-44 38.1,-22 38.1,22 0,44 -38.1,22 -38.1,-22';

const EDGE_TICKS: Array<{ x1: number; y1: number; x2: number; y2: number }> = [
  { x1: 64.1, y1: -111, x2: 60.1, y2: -104.1 },
  { x1: 128.2, y1: 0, x2: 120.2, y2: 0 },
  { x1: 64.1, y1: 111, x2: 60.1, y2: 104.1 },
  { x1: -64.1, y1: 111, x2: -60.1, y2: 104.1 },
  { x1: -128.2, y1: 0, x2: -120.2, y2: 0 },
  { x1: -64.1, y1: -111, x2: -60.1, y2: -104.1 },
];

export const AeroGridLogo: React.FC<AeroGridLogoProps> = ({
  size = 24,
  inverted = false,
  className = '',
}) => {
  const ink = inverted ? '#FFFFFF' : '#000000';
  const bg = inverted ? '#000000' : '#FFFFFF';

  return (
    <svg
      width={size}
      height={size}
      viewBox="-164 -164 328 328"
      className={className}
      aria-hidden="true"
    >
      {/* Outer hexagonal CAD emblem with alignment ticks */}
      <polygon
        points={OUTER_HEX_POINTS}
        fill="none"
        stroke={ink}
        strokeWidth="12"
        strokeLinejoin="round"
      />
      {EDGE_TICKS.map((t, i) => (
        <line
          key={i}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={ink}
          strokeWidth="6"
          strokeLinecap="round"
        />
      ))}

      {/* 120-degree Y3 arms + motors + tapered 2-blade props */}
      {ARM_ANGLES.map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          {/* Tapered arm */}
          <path d="M 36 -10 L 92 -6 L 92 6 L 36 10 Z" fill={ink} />
          {/* Motor ring + perpendicular tapered 2-blade prop */}
          <g transform="translate(100, 0)">
            <path
              d="M -4 -11 L -6 -32 L -2 -44 L 2 -44 L 6 -32 L 4 -11 Z"
              fill={ink}
            />
            <path
              d="M -4 11 L -6 32 L -2 44 L 2 44 L 6 32 L 4 11 Z"
              fill={ink}
            />
            <circle
              cx="0"
              cy="0"
              r="12"
              fill={bg}
              stroke={ink}
              strokeWidth="7"
            />
          </g>
        </g>
      ))}

      {/* Inner hexagonal hub */}
      <polygon
        points={INNER_HUB_POINTS}
        fill={bg}
        stroke={ink}
        strokeWidth="12"
        strokeLinejoin="round"
      />

      {/* Precision COM crosshair */}
      <circle cx="0" cy="0" r="14" fill="none" stroke={ink} strokeWidth="5" />
      <line x1="0" y1="-23" x2="0" y2="-14" stroke={ink} strokeWidth="5" />
      <line x1="0" y1="14" x2="0" y2="23" stroke={ink} strokeWidth="5" />
      <line x1="-23" y1="0" x2="-14" y2="0" stroke={ink} strokeWidth="5" />
      <line x1="14" y1="0" x2="23" y2="0" stroke={ink} strokeWidth="5" />
      <circle cx="0" cy="0" r="5" fill={ink} />
    </svg>
  );
};
