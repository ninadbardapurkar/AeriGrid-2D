import React from 'react';
import { GuideStepId } from '../engine/guide';

export interface GuideCadAnimationProps {
  activeStep: GuideStepId;
}

export const GuideCadAnimation: React.FC<GuideCadAnimationProps> = ({
  activeStep,
}) => {
  return (
    <div className="border border-black bg-white">
      <svg
        key={activeStep}
        viewBox="0 0 560 320"
        className="w-full h-auto block dashboard-mono select-none"
        role="img"
        aria-label={`Animated CAD schematic for step ${activeStep}`}
      >
        <defs>
          <pattern
            id="guide-draft-grid"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 20 0 L 0 0 0 20"
              fill="none"
              stroke="#F0F0F0"
              strokeWidth="1"
            />
          </pattern>
          <pattern
            id="guide-hatch-45"
            width="7"
            height="7"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="7"
              stroke="#000000"
              strokeWidth="1.2"
            />
          </pattern>
        </defs>

        {/* 20px #F0F0F0 Drafting Grid Backdrop */}
        <rect width="560" height="320" fill="#FFFFFF" />
        <rect width="560" height="320" fill="url(#guide-draft-grid)" />

        {/* Corner Registration Marks */}
        <path
          d="M 12 22 L 12 12 L 22 12 M 538 12 L 548 12 L 548 22 M 12 298 L 12 308 L 22 308 M 538 308 L 548 308 L 548 298"
          fill="none"
          stroke="#000000"
          strokeWidth="1"
        />

        {activeStep === 'motors' && (
          <g>
            {/* Center Hub */}
            <polygon
              points="280,124 311,142 311,178 280,196 249,178 249,142"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1.5"
            />
            {/* 3 Radial Y3 Arms */}
            <line
              x1="280"
              y1="160"
              x2="180"
              y2="98"
              stroke="#000000"
              strokeWidth="4"
              className="guide-draw"
            />
            <line
              x1="280"
              y1="160"
              x2="380"
              y2="98"
              stroke="#000000"
              strokeWidth="4"
              className="guide-draw"
            />
            <line
              x1="280"
              y1="160"
              x2="280"
              y2="262"
              stroke="#000000"
              strokeWidth="4"
              className="guide-draw"
            />

            {/* Dashed Propeller Sweep Discs */}
            <g className="guide-pop" style={{ animationDelay: '220ms' }}>
              <circle
                cx="180"
                cy="98"
                r="52"
                fill="none"
                stroke="#000000"
                strokeWidth="1.2"
                strokeDasharray="5 4"
              />
              <circle
                cx="380"
                cy="98"
                r="52"
                fill="none"
                stroke="#000000"
                strokeWidth="1.2"
                strokeDasharray="5 4"
              />
              <circle
                cx="280"
                cy="262"
                r="52"
                fill="none"
                stroke="#000000"
                strokeWidth="1.2"
                strokeDasharray="5 4"
              />
              {/* Motor Mounts */}
              <circle cx="180" cy="98" r="8" fill="#000000" />
              <circle cx="380" cy="98" r="8" fill="#000000" />
              <circle cx="280" cy="262" r="8" fill="#000000" />
            </g>

            {/* Clearance Dimension Callout */}
            <g className="guide-pop" style={{ animationDelay: '460ms' }}>
              <line
                x1="232"
                y1="98"
                x2="328"
                y2="98"
                stroke="#000000"
                strokeWidth="1"
              />
              <rect
                x="230"
                y="46"
                width="100"
                height="20"
                fill="#000000"
              />
              <text
                x="280"
                y="60"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#FFFFFF"
              >
                CLEAR · +18 MM
              </text>
            </g>
          </g>
        )}

        {activeStep === 'hub' && (
          <g>
            {/* Hexagonal Baseplate Perimeter */}
            <polygon
              points="280,58 372,110 372,210 280,262 188,210 188,110"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="2.5"
              className="guide-draw"
            />
            {/* 3 Inner Triangular -CUT Boolean Cutouts */}
            <g className="guide-pop" style={{ animationDelay: '300ms' }}>
              <polygon
                points="280,82 332,126 228,126"
                fill="url(#guide-hatch-45)"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <polygon
                points="214,152 268,152 241,214"
                fill="url(#guide-hatch-45)"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <polygon
                points="292,152 346,152 319,214"
                fill="url(#guide-hatch-45)"
                stroke="#000000"
                strokeWidth="1.5"
              />
            </g>
            {/* Mass Delta Tag */}
            <g className="guide-pop" style={{ animationDelay: '520ms' }}>
              <rect x="394" y="56" width="124" height="22" fill="#000000" />
              <text
                x="456"
                y="71"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#FFFFFF"
              >
                -CUT · -34 G
              </text>
              <text
                x="280"
                y="290"
                textAnchor="middle"
                fontSize="10"
                fill="#666666"
              >
                X-SYMMETRY LOCKED · 3 TRUSS POCKETS
              </text>
            </g>
          </g>
        )}

        {activeStep === 'balance' && (
          <g>
            {/* Centerline & Frame Silhouette */}
            <line
              x1="90"
              y1="160"
              x2="470"
              y2="160"
              stroke="#666666"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <rect
              x="160"
              y="108"
              width="240"
              height="104"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1.5"
            />
            {/* Arm Stress Hatching Ticks */}
            <rect
              x="120"
              y="154"
              width="40"
              height="12"
              fill="url(#guide-hatch-45)"
              stroke="#000000"
              strokeWidth="1"
            />
            <rect
              x="400"
              y="154"
              width="40"
              height="12"
              fill="url(#guide-hatch-45)"
              stroke="#000000"
              strokeWidth="1"
            />
            {/* COT Circle */}
            <circle
              cx="280"
              cy="160"
              r="14"
              fill="none"
              stroke="#000000"
              strokeWidth="1.5"
            />
            <text x="280" y="136" textAnchor="middle" fontSize="9" fill="#666666">
              COT
            </text>

            {/* Sliding Battery + COM Crosshair */}
            <g className="guide-slide-x">
              <rect
                x="244"
                y="142"
                width="72"
                height="36"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="2"
              />
              <line
                x1="280"
                y1="148"
                x2="280"
                y2="172"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <line
                x1="268"
                y1="160"
                x2="292"
                y2="160"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <text
                x="280"
                y="194"
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="#000000"
              >
                LIPO + COM
              </text>
            </g>

            {/* Readout Badges */}
            <g className="guide-pop" style={{ animationDelay: '520ms' }}>
              <rect x="38" y="40" width="112" height="22" fill="#000000" />
              <text
                x="94"
                y="55"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#FFFFFF"
              >
                Δ COM-COT 1.8 MM
              </text>
              <rect
                x="410"
                y="40"
                width="112"
                height="22"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <text
                x="466"
                y="55"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#000000"
              >
                MIN SF 2.24
              </text>
            </g>
          </g>
        )}

        {activeStep === 'vibration' && (
          <g>
            {/* Cantilever Arm Flexing Diagram */}
            <rect x="64" y="64" width="22" height="54" fill="#000000" />
            <g className="guide-flex">
              <line
                x1="86"
                y1="91"
                x2="240"
                y2="91"
                stroke="#000000"
                strokeWidth="6"
              />
              <rect
                x="232"
                y="73"
                width="26"
                height="22"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="2"
              />
            </g>
            <text x="168" y="54" textAnchor="middle" fontSize="9.5" fill="#666666">
              1ST CANTILEVER MODE (RAYLEIGH-RITZ)
            </text>

            {/* Mini Frequency Axis */}
            <rect
              x="64"
              y="164"
              width="432"
              height="74"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1"
            />
            {/* 1P ±15% & BPF ±15% Hatched Bands */}
            <rect
              x="164"
              y="165"
              width="52"
              height="72"
              fill="url(#guide-hatch-45)"
              stroke="#000000"
              strokeWidth="0.8"
              strokeDasharray="2 2"
            />
            <text x="190" y="156" textAnchor="middle" fontSize="9" fontWeight="700">
              1P ±15%
            </text>

            <rect
              x="294"
              y="165"
              width="66"
              height="72"
              fill="url(#guide-hatch-45)"
              stroke="#000000"
              strokeWidth="0.8"
              strokeDasharray="2 2"
            />
            <text x="327" y="156" textAnchor="middle" fontSize="9" fontWeight="700">
              BPF ±15%
            </text>

            {/* f_n Marker shifting into CLEAR zone */}
            <g className="guide-shift-fn">
              <line
                x1="432"
                y1="164"
                x2="432"
                y2="238"
                stroke="#000000"
                strokeWidth="2.5"
              />
              <rect x="404" y="176" width="56" height="18" fill="#000000" />
              <text
                x="432"
                y="189"
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
                fill="#FFFFFF"
              >
                f_n CLEAR
              </text>
            </g>

            {/* Notch Ref */}
            <rect x="64" y="256" width="230" height="22" fill="#000000" />
            <text
              x="179"
              y="271"
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#FFFFFF"
            >
              INS_HNTCH_FREQ: 138 HZ
            </text>
          </g>
        )}

        {activeStep === 'export' && (
          <g>
            {/* 3 Sequential Output Blueprint Cards */}
            <g className="guide-card-1">
              <rect
                x="44"
                y="76"
                width="144"
                height="168"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <rect x="44" y="76" width="144" height="26" fill="#000000" />
              <text
                x="116"
                y="93"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#FFFFFF"
              >
                FRAME.DXF
              </text>
              <text
                x="116"
                y="134"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
              >
                1:1 MM SCALE
              </text>
              <text x="116" y="156" textAnchor="middle" fontSize="9" fill="#666666">
                ONSHAPE / LASER
              </text>
              <polygon
                points="116,174 146,192 146,220 116,236 86,220 86,192"
                fill="none"
                stroke="#000000"
                strokeWidth="1.5"
              />
            </g>

            <g className="guide-card-2">
              <rect
                x="208"
                y="76"
                width="144"
                height="168"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <rect x="208" y="76" width="144" height="26" fill="#000000" />
              <text
                x="280"
                y="93"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#FFFFFF"
              >
                BOM.CSV · ₹
              </text>
              <text
                x="280"
                y="134"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
              >
                GROUPED PARTS
              </text>
              <text x="280" y="156" textAnchor="middle" fontSize="9" fill="#666666">
                VENDOR LINKS + INR
              </text>
              <line x1="228" y1="182" x2="332" y2="182" stroke="#000000" />
              <line x1="228" y1="198" x2="332" y2="198" stroke="#000000" />
              <line x1="228" y1="214" x2="332" y2="214" stroke="#000000" />
            </g>

            <g className="guide-card-3">
              <rect
                x="372"
                y="76"
                width="144"
                height="168"
                fill="#FFFFFF"
                stroke="#000000"
                strokeWidth="1.5"
              />
              <rect x="372" y="76" width="144" height="26" fill="#000000" />
              <text
                x="444"
                y="93"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#FFFFFF"
              >
                TUNE.PARAM
              </text>
              <text
                x="444"
                y="134"
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
              >
                ARDUPILOT 4.6+
              </text>
              <text x="444" y="156" textAnchor="middle" fontSize="9" fill="#666666">
                NOTCH + INITIAL PID
              </text>
              <text
                x="444"
                y="194"
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="700"
              >
                FRAME_CLASS,7
              </text>
              <text x="444" y="212" textAnchor="middle" fontSize="9" fill="#666666">
                INS_HNTCH_ENABLE,1
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
};
