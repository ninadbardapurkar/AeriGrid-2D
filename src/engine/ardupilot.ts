import { AnalysisSnapshot, DroneProject } from './types';

export type ArduPilotFirmwareTarget = 'copter-4.6' | 'copter-4.7';

export type ArduPilotParamCategory =
  | 'FRAME'
  | 'MOTORS_BATT'
  | 'FILTERS_NOTCH'
  | 'PID_ROLL_PITCH'
  | 'PID_YAW'
  | 'ALT_HOLD';

export interface ArduPilotParamEntry {
  name: string;
  value: number;
  category: ArduPilotParamCategory;
  note: string;
}

export interface DetectedArduPilotFrame {
  frameClass: number;
  frameType: number;
  label: string;
  shortBadge: string;
  motorCount: number;
  warning: string | null;
}

export interface ArduPilotTuneSummary {
  propDiameterIn: number;
  batteryCellsS: number;
  hoverThrottle: number;
  gyroFilterHz: number;
  notchFreqHz: number | null;
  notchBwHz: number | null;
  rollPitchP: number;
  rollPitchI: number;
  rollPitchD: number;
  rollPitchFltdHz: number;
  yawP: number;
  yawI: number;
  yawD: number;
  yawFlteHz: number;
}

export interface ArduPilotTuneResult {
  frame: DetectedArduPilotFrame;
  firmware: ArduPilotFirmwareTarget;
  params: ArduPilotParamEntry[];
  warnings: string[];
  summary: ArduPilotTuneSummary;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundN(val: number, decimals: number): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function detectArduPilotFrame(
  project: DroneProject
): DetectedArduPilotFrame {
  const motors = project.components.filter((c) => c.category === 'motor');
  const count = motors.length;

  if (count === 3) {
    return {
      frameClass: 7,
      frameType: 0,
      label: 'TRICOPTER (Y3)',
      shortBadge: 'TRI · CLASS 7',
      motorCount: count,
      warning: null,
    };
  }

  if (count === 4) {
    const offAxisCount = motors.filter(
      (m) => Math.abs(m.x) > 15 && Math.abs(m.y) > 15
    ).length;
    const isX = offAxisCount >= 2;
    return {
      frameClass: 1,
      frameType: isX ? 1 : 0,
      label: isX ? 'QUAD-X' : 'QUAD-PLUS',
      shortBadge: isX ? 'QUAD-X · CLASS 1' : 'QUAD-PLUS · CLASS 1',
      motorCount: count,
      warning: null,
    };
  }

  if (count === 6) {
    return {
      frameClass: 2,
      frameType: 1,
      label: 'HEXA-X',
      shortBadge: 'HEXA-X · CLASS 2',
      motorCount: count,
      warning: null,
    };
  }

  if (count === 8) {
    return {
      frameClass: 3,
      frameType: 1,
      label: 'OCTA-X',
      shortBadge: 'OCTA-X · CLASS 3',
      motorCount: count,
      warning: null,
    };
  }

  return {
    frameClass: 15,
    frameType: 0,
    label: 'CUSTOM (SCRIPTING MATRIX)',
    shortBadge: 'CUSTOM · CLASS 15',
    motorCount: count,
    warning: `Non-standard motor count (${count}): requires Lua Scripting Matrix motor layout.`,
  };
}

export function generateArduPilotTune(
  project: DroneProject,
  analysis: AnalysisSnapshot,
  firmware: ArduPilotFirmwareTarget = 'copter-4.6'
): ArduPilotTuneResult {
  const frame = detectArduPilotFrame(project);
  const motors = project.components.filter((c) => c.category === 'motor');

  const propDiametersMm = motors
    .map((m) => m.propDiameterMm)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d) && d > 0);
  const meanPropMm =
    propDiametersMm.length > 0
      ? propDiametersMm.reduce((s, d) => s + d, 0) / propDiametersMm.length
      : 254;
  const propIn = clamp(meanPropMm / 25.4, 2, 40);

  const cellsS = clamp(
    Math.round(project.environment.batteryCellsS ?? 3),
    1,
    24
  );

  const rawHoverFrac = Number.isFinite(analysis.hoverThrottlePct)
    ? analysis.hoverThrottlePct / 100
    : 0.45;
  const hoverThr = roundN(clamp(rawHoverFrac, 0.125, 0.6875), 3);

  const params: ArduPilotParamEntry[] = [];
  const warnings: string[] = [];

  if (frame.warning) {
    warnings.push(frame.warning);
  }
  if (analysis.vibration.worstStatus === 'RESONANCE') {
    warnings.push(
      'Vibration resonance detected on arm(s): stiffen arm or verify dynamic notch in bench/hover logs.'
    );
  }
  if (
    Number.isFinite(analysis.hoverThrottlePct) &&
    analysis.hoverThrottlePct > 65
  ) {
    warnings.push(
      `High hover throttle (${analysis.hoverThrottlePct.toFixed(1)}% > 65%): limited climb headroom.`
    );
  }
  if (frame.frameClass === 7) {
    warnings.push(
      'Tricopter tail servo direction (MOT_YAW_SV_REV) MUST be bench-verified with props OFF.'
    );
  }

  // --- FRAME ---
  params.push(
    {
      name: 'FRAME_CLASS',
      value: frame.frameClass,
      category: 'FRAME',
      note: frame.label,
    },
    {
      name: 'FRAME_TYPE',
      value: frame.frameType,
      category: 'FRAME',
      note: frame.frameType === 1 ? 'X configuration' : 'Plus / Standard',
    }
  );
  if (frame.frameClass === 7) {
    params.push({
      name: 'MOT_YAW_SV_ANGLE',
      value: 30,
      category: 'FRAME',
      note: 'Max safe tricopter tail servo tilt angle (deg)',
    });
  }

  // --- MOTORS & BATTERY ---
  const thstExpo = roundN(clamp(0.55 + 0.008 * propIn, 0.55, 0.75), 2);
  params.push(
    {
      name: 'MOT_THST_HOVER',
      value: hoverThr,
      category: 'MOTORS_BATT',
      note: 'Computed hover throttle fraction',
    },
    {
      name: 'MOT_HOVER_LEARN',
      value: 2,
      category: 'MOTORS_BATT',
      note: 'Learn and save hover throttle in AltHold',
    },
    {
      name: 'MOT_THST_EXPO',
      value: thstExpo,
      category: 'MOTORS_BATT',
      note: 'Prop-scaled thrust linearization expo',
    },
    {
      name: 'MOT_SPIN_ARM',
      value: 0.1,
      category: 'MOTORS_BATT',
      note: 'Armed idle spin throttle',
    },
    {
      name: 'MOT_SPIN_MIN',
      value: 0.15,
      category: 'MOTORS_BATT',
      note: 'Minimum active flight spin throttle',
    },
    {
      name: 'MOT_BAT_VOLT_MAX',
      value: roundN(cellsS * 4.2, 2),
      category: 'MOTORS_BATT',
      note: `${cellsS}S full-charge voltage (4.2V/cell)`,
    },
    {
      name: 'MOT_BAT_VOLT_MIN',
      value: roundN(cellsS * 3.3, 2),
      category: 'MOTORS_BATT',
      note: `${cellsS}S under-load min voltage (3.3V/cell)`,
    },
    {
      name: 'BATT_LOW_VOLT',
      value: roundN(cellsS * 3.55, 2),
      category: 'MOTORS_BATT',
      note: `${cellsS}S low battery failsafe (3.55V/cell)`,
    },
    {
      name: 'BATT_CRT_VOLT',
      value: roundN(cellsS * 3.4, 2),
      category: 'MOTORS_BATT',
      note: `${cellsS}S critical battery failsafe (3.40V/cell)`,
    }
  );

  // --- FILTERS & HARMONIC NOTCH ---
  const gyroFilterHz = Math.round(clamp(400 / propIn, 10, 80));
  const fltdHz = Math.max(5, Math.round(gyroFilterHz / 2));

  params.push({
    name: 'INS_GYRO_FILTER',
    value: gyroFilterHz,
    category: 'FILTERS_NOTCH',
    note: `Prop-scaled gyro LPF (${propIn.toFixed(1)}" mean prop)`,
  });

  const recNotch = analysis.vibration.recommendedNotchHz;
  let notchFreqHz: number | null = null;
  let notchBwHz: number | null = null;

  if (recNotch !== null && Number.isFinite(recNotch) && recNotch >= 20) {
    notchFreqHz = Math.round(clamp(recNotch, 20, 400));
    notchBwHz = Math.max(10, Math.round(notchFreqHz / 2));
    params.push(
      {
        name: 'INS_HNTCH_ENABLE',
        value: 1,
        category: 'FILTERS_NOTCH',
        note: 'Enable dynamic harmonic notch filter',
      },
      {
        name: 'INS_HNTCH_MODE',
        value: 1,
        category: 'FILTERS_NOTCH',
        note: 'Throttle-based dynamic notch tracking',
      },
      {
        name: 'INS_HNTCH_FREQ',
        value: notchFreqHz,
        category: 'FILTERS_NOTCH',
        note: 'Synced from hover 1P excitation',
      },
      {
        name: 'INS_HNTCH_BW',
        value: notchBwHz,
        category: 'FILTERS_NOTCH',
        note: 'Half of notch center frequency',
      },
      {
        name: 'INS_HNTCH_REF',
        value: hoverThr,
        category: 'FILTERS_NOTCH',
        note: 'Reference hover throttle for notch',
      },
      {
        name: 'INS_HNTCH_HMNCS',
        value: 3,
        category: 'FILTERS_NOTCH',
        note: 'Bitmask: 1st & 2nd harmonics (1P + 2P)',
      },
      {
        name: 'INS_HNTCH_FM_RAT',
        value: 0.7,
        category: 'FILTERS_NOTCH',
        note: 'Minimum frequency ratio at idle',
      }
    );
  } else {
    warnings.push(
      'Dynamic harmonic notch disabled: no valid motor 1P frequency >= 20 Hz.'
    );
    params.push({
      name: 'INS_HNTCH_ENABLE',
      value: 0,
      category: 'FILTERS_NOTCH',
      note: 'Disabled (no valid 1P reference >= 20 Hz)',
    });
  }

  // --- PID ROLL & PITCH ---
  const propScale = Math.pow(10 / clamp(propIn, 3, 28), 0.35);
  const rllP = roundN(clamp(0.135 * propScale, 0.06, 0.18), 4);
  const rllI = rllP;
  const rllD = roundN(clamp(0.0036 * propScale, 0.002, 0.0055), 4);
  const accelRP =
    Math.round(clamp(110000 * (10 / propIn), 25000, 160000) / 1000) * 1000;

  params.push(
    {
      name: 'ATC_ANG_RLL_P',
      value: 4.5,
      category: 'PID_ROLL_PITCH',
      note: 'Roll angle P gain',
    },
    {
      name: 'ATC_ANG_PIT_P',
      value: 4.5,
      category: 'PID_ROLL_PITCH',
      note: 'Pitch angle P gain',
    },
    {
      name: 'ATC_RAT_RLL_P',
      value: rllP,
      category: 'PID_ROLL_PITCH',
      note: 'Roll rate P gain',
    },
    {
      name: 'ATC_RAT_RLL_I',
      value: rllI,
      category: 'PID_ROLL_PITCH',
      note: 'Roll rate I gain',
    },
    {
      name: 'ATC_RAT_RLL_D',
      value: rllD,
      category: 'PID_ROLL_PITCH',
      note: 'Roll rate D gain',
    },
    {
      name: 'ATC_RAT_RLL_FLTD',
      value: fltdHz,
      category: 'PID_ROLL_PITCH',
      note: 'Roll D-term LPF (Hz)',
    },
    {
      name: 'ATC_RAT_RLL_FLTT',
      value: fltdHz,
      category: 'PID_ROLL_PITCH',
      note: 'Roll target LPF (Hz)',
    },
    {
      name: 'ATC_RAT_PIT_P',
      value: rllP,
      category: 'PID_ROLL_PITCH',
      note: 'Pitch rate P gain',
    },
    {
      name: 'ATC_RAT_PIT_I',
      value: rllI,
      category: 'PID_ROLL_PITCH',
      note: 'Pitch rate I gain',
    },
    {
      name: 'ATC_RAT_PIT_D',
      value: rllD,
      category: 'PID_ROLL_PITCH',
      note: 'Pitch rate D gain',
    },
    {
      name: 'ATC_RAT_PIT_FLTD',
      value: fltdHz,
      category: 'PID_ROLL_PITCH',
      note: 'Pitch D-term LPF (Hz)',
    },
    {
      name: 'ATC_RAT_PIT_FLTT',
      value: fltdHz,
      category: 'PID_ROLL_PITCH',
      note: 'Pitch target LPF (Hz)',
    },
    {
      name: 'ATC_ACCEL_R_MAX',
      value: accelRP,
      category: 'PID_ROLL_PITCH',
      note: 'Max roll angular acceleration (cdeg/s^2)',
    },
    {
      name: 'ATC_ACCEL_P_MAX',
      value: accelRP,
      category: 'PID_ROLL_PITCH',
      note: 'Max pitch angular acceleration (cdeg/s^2)',
    }
  );

  // --- PID YAW ---
  const yawP = frame.frameClass === 7 ? 0.15 : 0.18;
  const yawI = roundN(yawP * 0.1, 4);
  const yawD = 0;
  const yawFlte = 2.0;
  const accelY =
    Math.round(clamp(27000 * (10 / propIn), 9000, 45000) / 1000) * 1000;

  params.push(
    {
      name: 'ATC_ANG_YAW_P',
      value: 4.5,
      category: 'PID_YAW',
      note: 'Yaw angle P gain',
    },
    {
      name: 'ATC_RAT_YAW_P',
      value: yawP,
      category: 'PID_YAW',
      note:
        frame.frameClass === 7
          ? 'Tricopter tail-servo yaw rate P'
          : 'Multirotor differential yaw rate P',
    },
    {
      name: 'ATC_RAT_YAW_I',
      value: yawI,
      category: 'PID_YAW',
      note: 'Yaw rate I gain',
    },
    {
      name: 'ATC_RAT_YAW_D',
      value: yawD,
      category: 'PID_YAW',
      note: 'Yaw rate D gain',
    },
    {
      name: 'ATC_RAT_YAW_FLTE',
      value: yawFlte,
      category: 'PID_YAW',
      note: 'Yaw error LPF (Hz)',
    },
    {
      name: 'ATC_RAT_YAW_FLTT',
      value: fltdHz,
      category: 'PID_YAW',
      note: 'Yaw target LPF (Hz)',
    },
    {
      name: 'ATC_ACCEL_Y_MAX',
      value: accelY,
      category: 'PID_YAW',
      note: 'Max yaw angular acceleration (cdeg/s^2)',
    }
  );

  // --- ALT HOLD ---
  if (firmware === 'copter-4.6') {
    params.push(
      {
        name: 'PSC_ACCZ_P',
        value: roundN(hoverThr, 3),
        category: 'ALT_HOLD',
        note: 'Copter 4.5/4.6 vertical accel P',
      },
      {
        name: 'PSC_ACCZ_I',
        value: roundN(hoverThr * 2, 3),
        category: 'ALT_HOLD',
        note: 'Copter 4.5/4.6 vertical accel I',
      }
    );
  } else {
    params.push(
      {
        name: 'PSC_D_ACC_P',
        value: roundN(hoverThr * 0.1, 3),
        category: 'ALT_HOLD',
        note: 'Copter 4.7+ vertical accel P (scaled 0.1x)',
      },
      {
        name: 'PSC_D_ACC_I',
        value: roundN(hoverThr * 0.2, 3),
        category: 'ALT_HOLD',
        note: 'Copter 4.7+ vertical accel I (scaled 0.1x)',
      }
    );
  }

  if (analysis.detachedPropMotorIds.length > 0) {
    warnings.push(
      `PRE-FLIGHT WARNING: ${analysis.detachedPropMotorIds.length} motor(s) have detached propellers — reattach before flight.`
    );
  }

  return {
    frame,
    firmware,
    params,
    warnings,
    summary: {
      propDiameterIn: roundN(propIn, 1),
      batteryCellsS: cellsS,
      hoverThrottle: hoverThr,
      gyroFilterHz,
      notchFreqHz,
      notchBwHz,
      rollPitchP: rllP,
      rollPitchI: rllI,
      rollPitchD: rllD,
      rollPitchFltdHz: fltdHz,
      yawP,
      yawI,
      yawD,
      yawFlteHz: yawFlte,
    },
  };
}

const CATEGORY_HEADERS: Record<ArduPilotParamCategory, string> = {
  FRAME: 'FRAME',
  MOTORS_BATT: 'MOTORS & BATTERY',
  FILTERS_NOTCH: 'FILTERS & HARMONIC NOTCH',
  PID_ROLL_PITCH: 'PID ROLL & PITCH',
  PID_YAW: 'PID YAW',
  ALT_HOLD: 'ALTITUDE HOLD',
};

export function serializeArduPilotParamFile(
  tune: ArduPilotTuneResult,
  projectName: string
): string {
  const firmwareLabel =
    tune.firmware === 'copter-4.6'
      ? 'ArduCopter 4.5 / 4.6'
      : 'ArduCopter 4.7+';

  const lines: string[] = [
    `# AeroGrid 2D — ArduPilot Initial Tune`,
    `# Project: ${projectName}`,
    `# Frame: ${tune.frame.label} (CLASS=${tune.frame.frameClass}, TYPE=${tune.frame.frameType})`,
    `# Mean Prop Diameter: ${tune.summary.propDiameterIn.toFixed(1)}" | Battery: ${tune.summary.batteryCellsS}S`,
    `# Firmware Target: ${firmwareLabel}`,
    `# WARNING: INITIAL STARTING TUNE ONLY — REMOVE PROPS FOR MOTOR/SERVO BENCH CHECK & RUN IN-FLIGHT AUTOTUNE`,
    ...tune.warnings.map((w) => `# PREFLIGHT: ${w}`),
  ];

  const categoryOrder: ArduPilotParamCategory[] = [
    'FRAME',
    'MOTORS_BATT',
    'FILTERS_NOTCH',
    'PID_ROLL_PITCH',
    'PID_YAW',
    'ALT_HOLD',
  ];

  for (const cat of categoryOrder) {
    const group = tune.params.filter((p) => p.category === cat);
    if (group.length === 0) continue;
    lines.push(`# --- ${CATEGORY_HEADERS[cat]} ---`);
    for (const entry of group) {
      const safeVal = Number.isFinite(entry.value) ? entry.value : 0;
      lines.push(`${entry.name},${safeVal}`);
    }
  }

  return lines.join('\n');
}
