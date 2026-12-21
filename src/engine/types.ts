export type PartCategory =
  | 'motor'
  | 'fc'
  | 'battery'
  | 'esc'
  | 'servo'
  | 'payload'
  | 'custom';

export type CustomRole =
  | 'power'
  | 'compute'
  | 'rf_gps'
  | 'sensor'
  | 'actuator'
  | 'payload';

export interface CustomPartTemplate {
  id: string;
  name: string;
  customRole: CustomRole;
  workNote: string;
  widthMm: number;
  lengthMm: number;
  heightMm: number;
  massG: number;
  allowOverhang: boolean;
  unitPriceInr?: number | null;
}

export type SpinDirection = 'CW' | 'CCW';

export type MaterialId = 'PLA' | 'PETG' | 'CF_TUBE' | 'AL_6061' | 'CUSTOM';

export type ArmMaterialId =
  | 'carbon_fiber'
  | 'pla_plus'
  | 'petg'
  | 'aluminum_6061'
  | 'nylon_cf';

export type PropellerMaterialId =
  | 'glass_filled_nylon'
  | 'carbon_fiber'
  | 'pc_polycarbonate'
  | 'abs_3d_printed';

export type PropMountType =
  | 'bullet_adapter'
  | 'collet'
  | 't_mount'
  | 'quick_release';

export type ShaftDiameterMm = 3.17 | 5.0;

export interface ArmMaterialSpec {
  id: ArmMaterialId;
  label: string;
  legacyMaterialId: MaterialId;
  densityGPerCm3: number;
  yieldStrengthMPa: number;
  youngsModulusGPa: number;
  stiffnessRating: 'VERY HIGH' | 'HIGH' | 'MEDIUM' | 'LOW';
  flexNote: string;
  colorHex: string;
  hatchPattern: 'cross' | 'diagonal' | 'solid' | 'dots';
}

export interface PropellerMaterialSpec {
  id: PropellerMaterialId;
  label: string;
  densityGPerCm3: number;
  thrustEfficiencyFactor: number;
  durabilityNote: string;
  flexNote: string;
}

export interface CustomMaterialSpec {
  name: string;
  densityGPerCm3: number;
  yieldStrengthMpa: number | null;
  youngsModulusGpa: number | null;
}

export type FrameWeightMode = 'calculated' | 'manual';

export type ArmCrossSection =
  | { kind: 'RECT'; widthMm: number; heightMm: number }
  | { kind: 'TUBE'; odMm: number; idMm: number };

export type ChassisPreset = 'rect' | 'hex_reg' | 'hex_asym' | 'octagon' | 'custom';

export type ChassisDrawTool = 'edit' | 'rect' | 'circle' | 'poly';

export type ChassisBoolMode = 'replace' | 'add' | 'cut';

export interface Point2D {
  x: number;
  y: number;
}

export interface ChassisPlateSpec {
  preset: ChassisPreset;
  vertices: Point2D[];
  holes: Point2D[][];
  symmetryLockX: boolean;
  thicknessMm: number;
  plateCount: 1 | 2;
  deckGapMm: number;
  zBottomMm: number;
  materialId: MaterialId;
  infillFactor: number;
  standoffMassG: number;
  /** Optional parametric dimensions for preset regeneration */
  params?: {
    widthMm?: number;
    lengthMm?: number;
    radiusMm?: number;
    chamferMm?: number;
    frontWidthMm?: number;
    midWidthMm?: number;
    rearWidthMm?: number;
    frontYMm?: number;
    midYMm?: number;
    rearYMm?: number;
  };
}

export interface MaterialSpec {
  id: MaterialId;
  label: string;
  densityGPerCm3: number;
  yieldStrengthMPa: number | null;
  youngsModulusGPa: number | null;
}

export interface DroneComponent {
  id: string;
  name: string;
  category: PartCategory;
  /** X coordinate in mm (right = +X) */
  x: number;
  /** Y coordinate in mm (forward = +Y) */
  y: number;
  /** Z elevation in mm above ground datum (up = +Z) */
  z: number;
  /** Rotation in degrees */
  rotationDeg: number;
  /** Footprint dimensions in mm for CAD rendering & fallback boxes */
  widthMm: number;
  lengthMm: number;
  heightMm: number;
  /** Component mass in grams */
  massG: number;
  /** Motor-only fields */
  peakThrustG?: number;
  propDiameterMm?: number;
  propBlades?: 2 | 3;
  propAngleDeg?: number;
  propellerAttached?: boolean;
  mountType?: PropMountType;
  shaftDiameterMm?: ShaftDiameterMm;
  spinDirection?: SpinDirection;
  kv?: number;
  hoverRpmOverride?: number | null;
  /** Prevents dragging / coordinate edits when true */
  locked?: boolean;
  /** Custom component metadata */
  customRole?: CustomRole;
  workNote?: string;
  allowOverhang?: boolean;
  /** Optional Indian market & sourcing metadata */
  marketUrl?: string;
  vendorName?: string;
  unitPriceInr?: number | null;
}

export interface FrameArm {
  id: string;
  name: string;
  /** Start point (hub) in mm */
  startX: number;
  startY: number;
  /** End point (motor mount) in mm */
  endX: number;
  endY: number;
  /** Z elevation in mm */
  z: number;
  /** Optional linked motor component ID */
  motorId?: string;
  material: MaterialId;
  infillFactor?: number;
  crossSection: ArmCrossSection;
}

export interface EnvironmentConfig {
  altitudeAslM: number;
  ambientTempC?: number;
  voltageSagPct: number;
  blockageDeratePct: number;
  batteryCellsS?: number;
  batteryCapacityMah?: number;
  batteryCellCount?: number;
}

export type AnnotationArrowStyle = 'arrow' | 'dot';

export interface AnnotationCallout {
  id: string;
  text: string;
  targetComponentId?: string | null;
  anchorOffsetMm: Point2D;
  boxPosMm: Point2D;
  arrowStyle: AnnotationArrowStyle;
}

export type PresetId =
  | 'edhitha-y3-120'
  | 'tricopter-y3-120'
  | 'tricopter-y3-asym'
  | 'quad-x-450';

export interface DroneProject {
  id: string;
  name: string;
  presetId: PresetId | 'custom';
  armMaterial?: ArmMaterialId;
  propellerMaterial?: PropellerMaterialId;
  chassis?: ChassisPlateSpec;
  customMaterial?: CustomMaterialSpec;
  frameWeightMode?: FrameWeightMode;
  manualFrameMassG?: number | null;
  frameCostPerKgInr?: number;
  components: DroneComponent[];
  arms: FrameArm[];
  annotations?: AnnotationCallout[];
  environment: EnvironmentConfig;
}

export interface PropClip {
  motorAId: string;
  motorBId: string;
  motorAName: string;
  motorBName: string;
  overlapMm: number;
  midX: number;
  midY: number;
  radiusA: number;
  radiusB: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface MotorHoverState {
  motorId: string;
  name: string;
  hoverThrustG: number;
  maxEffectiveThrustG: number;
  dutyPct: number;
}

export interface ArmAnalysis {
  armId: string;
  name: string;
  lengthMm: number;
  unsupportedLengthMm: number;
  hubExitPoint: Point2D;
  massG: number;
  bendingMomentNmm: number;
  bendingStressMPa: number;
  tipDeflectionMm: number | null;
  safetyFactor: number | null;
  material: MaterialId;
}

export interface ChassisAnalysis {
  areaMm2: number;
  perimeterMm: number;
  plateMassG: number;
  totalHubMassG: number;
  centroid: { x: number; y: number; z: number };
  isSelfIntersecting: boolean;
  overhangIds: string[];
}

export type VibrationStatus = 'CLEAR' | 'CAUTION' | 'RESONANCE' | 'UNSPECIFIED';

export interface ArmVibrationResult {
  armId: string;
  name: string;
  motorId: string | null;
  motorName: string | null;
  effectiveLengthMm: number;
  areaMomentOfInertiaMm4: number;
  youngsModulusGpa: number | null;
  effectiveTipMassG: number;
  naturalFreqHz: number | null;
  onePHoverHz: number | null;
  onePMaxHz: number | null;
  bpfHoverHz: number | null;
  bpfMaxHz: number | null;
  minHoverSepPct: number | null;
  status: VibrationStatus;
}

export interface VibrationSummary {
  arms: ArmVibrationResult[];
  worstStatus: VibrationStatus;
  lowestNaturalFreqHz: number | null;
  recommendedNotchHz: number | null;
}

export interface ElectronicsAnalysis {
  batteryCapacityMah: number;
  batteryCellCount: number;
  nominalVoltageV: number;
  saggedVoltageV: number;
  avgMotorKv: number;
  noLoadRpm: number;
  loadedRpm: number;
  perMotorPowerWatts: number;
  totalPowerWatts: number;
  totalCurrentAmps: number;
  escHeadroomPct: number | null;
  estimatedFlightTimeMin: number;
}

export interface AnalysisSnapshot {
  auwG: number;
  frameMassG: number;
  chassis: ChassisAnalysis;
  com: { x: number; y: number; z: number };
  cot: { x: number; y: number };
  comCotOffsetMm: number;
  airDensityRatio: number;
  effectiveDerateFactor: number;
  totalEffectiveThrustG: number;
  twRatio: number;
  hoverThrottlePct: number;
  unstableHover: boolean;
  motorHoverStates: MotorHoverState[];
  propClips: PropClip[];
  armAnalyses: ArmAnalysis[];
  minSafetyFactor: number | null;
  vibration: VibrationSummary;
  detachedPropMotorIds: string[];
  electronics: ElectronicsAnalysis;
}

export type ProjectState = DroneProject;

export interface IterationMetrics {
  auwG: number;
  frameMassG: number;
  comCotMm: number;
  twRatio: number;
  minSf: number | null;
  propClipCount: number;
  overhangCount: number;
  componentCount: number;
  chassisVertexCount: number;
  chassisCutoutCount: number;
}

export interface DesignIteration {
  id: string;
  projectId: string;
  versionTag: string;
  title: string;
  notes: string;
  parentIterationId: string | null;
  createdAt: string;
  snapshot: ProjectState;
  metrics: IterationMetrics;
}
