export type GuideStepId = 'motors' | 'hub' | 'balance' | 'vibration' | 'export';

export interface GuideStep {
  id: GuideStepId;
  indexLabel: string;
  title: string;
  summary: string;
  cadTip: string;
  durationMs: number;
}

export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    id: 'motors',
    indexLabel: '01',
    title: 'Place Motors & Props',
    summary:
      'Set arm angles (e.g. 120° Y3 or Quad-X) and verify zero prop-clipping arcs across the top-down CAD grid.',
    cadTip:
      'Use [ APPLY DIAMETER TO ALL MOTORS ] in [INSPECT] to sweep prop clearance uniformly.',
    durationMs: 4200,
  },
  {
    id: 'hub',
    indexLabel: '02',
    title: 'Sculpt Hub & -CUT Trusses',
    summary:
      'Reshape baseplate vertices and punch boolean -CUT holes to shed dead frame mass while preserving stiffness.',
    cadTip:
      'Enable X-SYM: LOCKED in Baseplate Designer so left/right truss cutouts mirror automatically.',
    durationMs: 4200,
  },
  {
    id: 'balance',
    indexLabel: '03',
    title: 'Balance COM & Arm Stress',
    summary:
      'Slide battery and avionics until COM locks onto COT while watching cantilever arm MIN SF stay above 2.0.',
    cadTip:
      'Aim for COM-COT <= 5.0 mm so hover throttle stays balanced without trimming motor authority.',
    durationMs: 4200,
  },
  {
    id: 'vibration',
    indexLabel: '04',
    title: 'Verify Resonance Clearance',
    summary:
      'Check each arm 1st cantilever bending mode (f_n) against motor 1P and blade-pass (BPF) excitation bands.',
    cadTip:
      'Switch PETG arms to CF_TUBE or shorten unsupported arm length to push f_n into the CLEAR zone.',
    durationMs: 4200,
  },
  {
    id: 'export',
    indexLabel: '05',
    title: 'Export DXF, BOM & .PARAM',
    summary:
      'Download 1:1 mm Onshape .dxf baseplate contours, Indian BOM cost table (₹), and ArduPilot .param tune.',
    cadTip:
      'Always bench-check motor spin and tricopter tail servo direction with props OFF before AutoTune.',
    durationMs: 4200,
  },
];
