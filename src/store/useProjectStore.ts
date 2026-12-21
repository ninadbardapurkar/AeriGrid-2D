import { create } from 'zustand';
import {
  applyChassisShapeOp,
  ChassisParams,
  createDefaultChassisSpec,
  generateChassisVertices,
} from '../engine/chassis';
import { analyzeProject } from '../engine/physics';
import { createPresetProject, DEFAULT_CUSTOM_MATERIAL } from '../engine/presets';
import { extractIterationMetrics } from '../engine/iterations';
import {
  buildCloudPresetId,
  buildCloudWorkspaceId,
  CloudWorkspaceSnapshot,
  getScopedStorageKeys,
  serializeDesignIterationRow,
} from '../engine/syncHelpers';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';
import {
  AnalysisSnapshot,
  AnnotationCallout,
  ChassisBoolMode,
  ChassisDrawTool,
  ChassisPlateSpec,
  ChassisPreset,
  CustomMaterialSpec,
  CustomPartTemplate,
  DroneComponent,
  ArmMaterialId,
  DroneProject,
  PropellerMaterialId,
  EnvironmentConfig,
  FrameArm,
  FrameWeightMode,
  MaterialId,
  PartCategory,
  Point2D,
  PresetId,
  SpinDirection,
} from '../engine/types';

const CUSTOM_PARTS_STORAGE_KEY = 'aerogrid_custom_parts_v1';
const MAX_HISTORY = 50;
let activeStorageScope = 'guest';

export interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
}

export interface ProjectStoreState {
  project: DroneProject;
  analysis: AnalysisSnapshot;
  selectedId: string | null;
  selectedKind: 'component' | 'arm' | 'chassis' | 'annotation' | null;
  activeTab: 'parts' | 'inspect' | 'solver';
  gridSnapMm: 0 | 1 | 5 | 10;
  cursorWorld: { x: number; y: number } | null;
  camera: CameraState;
  viewportSize: { width: number; height: number };
  fitRequestVersion: number;
  sideViewOpen: boolean;
  sideViewProjection: 'SIDE_YZ' | 'FRONT_XZ';
  showAnnotations: boolean;
  activePropMotorId: string | null;
  chassisTool: ChassisDrawTool;
  chassisBoolMode: ChassisBoolMode;
  chassisOpError: string | null;
  historyPast: DroneProject[];
  historyFuture: DroneProject[];
  customTemplates: CustomPartTemplate[];
  savedPresets: DroneProject[];
  storageScope: string;
  bomDrawerOpen: boolean;

  switchStorageScope: (scope: string) => void;
  hydrateCloudPresets: (cloudPresets: DroneProject[]) => void;
  hydrateCloudWorkspace: (cloudWorkspace: CloudWorkspaceSnapshot | null) => void;
  setArmMaterial: (armMaterial: ArmMaterialId) => void;
  setPropellerMaterial: (propellerMaterial: PropellerMaterialId) => void;
  loadPreset: (presetId: PresetId) => void;
  createNewDesign: () => void;
  saveProjectAsPreset: (name?: string) => DroneProject;
  loadSavedPreset: (id: string) => void;
  deleteSavedPreset: (id: string) => void;
  selectPart: (
    id: string | null,
    kind?: 'component' | 'arm' | 'chassis' | 'annotation' | null
  ) => void;
  setActiveTab: (tab: 'parts' | 'inspect' | 'solver') => void;
  setGridSnap: (snap: 0 | 1 | 5 | 10) => void;
  setCursorWorld: (pt: { x: number; y: number } | null) => void;
  setCamera: (patch: Partial<CameraState>) => void;
  setViewportSize: (width: number, height: number) => void;
  fitToFrame: () => void;
  resetCamera: () => void;
  toggleSideView: (open?: boolean) => void;
  setSideViewProjection: (proj: 'SIDE_YZ' | 'FRONT_XZ') => void;
  toggleAnnotations: (show?: boolean) => void;
  addComponentAnnotation: (componentId: string) => void;
  addFreeAnnotation: (worldPos?: Point2D) => void;
  updateAnnotation: (
    id: string,
    patch: Partial<AnnotationCallout>,
    recordHistory?: boolean
  ) => void;
  deleteAnnotation: (id: string) => void;
  setActivePropMotorId: (motorId: string | null) => void;
  setMotorPropDiameter: (
    motorId: string,
    diameterMm: number,
    applyToAll?: boolean,
    recordHistory?: boolean
  ) => void;
  updateMotorPropConfig: (
    motorId: string,
    patch: {
      propBlades?: 2 | 3;
      spinDirection?: SpinDirection;
      peakThrustG?: number;
    },
    applyToAll?: boolean
  ) => void;
  addComponent: (category: PartCategory) => void;
  addCustomTemplate: (
    template: Omit<CustomPartTemplate, 'id'>,
    spawnImmediately?: boolean
  ) => void;
  spawnCustomTemplate: (templateId: string) => void;
  deleteCustomTemplate: (templateId: string) => void;
  updateComponent: (
    id: string,
    patch: Partial<DroneComponent>,
    recordHistory?: boolean
  ) => void;
  removeComponent: (id: string) => void;
  updateArm: (
    id: string,
    patch: Partial<FrameArm>,
    recordHistory?: boolean
  ) => void;
  updateChassis: (
    patch: Partial<ChassisPlateSpec>,
    recordHistory?: boolean
  ) => void;
  setChassisPreset: (preset: ChassisPreset, params?: ChassisParams) => void;
  updateChassisVertex: (
    index: number,
    x: number,
    y: number,
    recordHistory?: boolean
  ) => void;
  insertChassisVertex: (edgeIndex: number, x: number, y: number) => void;
  removeChassisVertex: (index: number) => void;
  setChassisTool: (tool: ChassisDrawTool) => void;
  setChassisBoolMode: (mode: ChassisBoolMode) => void;
  clearChassisOpError: () => void;
  applyChassisShape: (shapePoly: Point2D[]) => boolean;
  clearChassisHoles: () => void;
  updateCustomMaterial: (patch: Partial<CustomMaterialSpec>) => void;
  setFrameWeightMode: (mode: FrameWeightMode) => void;
  setManualFrameMassG: (massG: number | null) => void;
  setFrameCostPerKgInr: (costPerKgInr: number | undefined) => void;
  applyMaterialToAllFrame: (materialId: MaterialId) => void;
  updateComponentMarketInfo: (
    componentId: string,
    patch: {
      marketUrl?: string;
      vendorName?: string;
      unitPriceInr?: number | null;
    },
    applyToSameName?: boolean
  ) => void;
  setBomDrawerOpen: (open: boolean) => void;
  toggleBomDrawer: () => void;
  setBatteryCellsS: (cellsS: number) => void;
  updateMotorVibrationConfig: (
    motorId: string,
    patch: { kv?: number; hoverRpmOverride?: number | null },
    applyToAllKv?: boolean
  ) => void;
  updateEnvironment: (patch: Partial<EnvironmentConfig>) => void;
  commitSnapshot: () => void;
  undo: () => void;
  redo: () => void;
  exportProjectJson: () => string;
  importProjectJson: (json: string) => { ok: boolean; error?: string };
  restoreSnapshot: (snapshot: DroneProject) => void;
}

const DEFAULT_CAMERA: CameraState = { zoom: 1.0, panX: 0, panY: 0 };

function isValidProject(data: unknown): data is DroneProject {
  if (!data || typeof data !== 'object') return false;
  const p = data as Partial<DroneProject>;
  if (typeof p.id !== 'string' || typeof p.name !== 'string') return false;
  if (!Array.isArray(p.components) || !Array.isArray(p.arms)) return false;
  if (!p.environment || typeof p.environment !== 'object') return false;
  const env = p.environment as Partial<EnvironmentConfig>;
  if (
    typeof env.altitudeAslM !== 'number' ||
    typeof env.voltageSagPct !== 'number' ||
    typeof env.blockageDeratePct !== 'number'
  ) {
    return false;
  }
  return true;
}

function loadInitialProject(scope = activeStorageScope): DroneProject {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { projectKey } = getScopedStorageKeys(scope);
      const raw = window.localStorage.getItem(projectKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidProject(parsed)) {
          const base = parsed.chassis
            ? {
                ...parsed,
                chassis: {
                  ...parsed.chassis,
                  holes: parsed.chassis.holes ?? [],
                },
              }
            : { ...parsed, chassis: createDefaultChassisSpec() };
          return {
            ...base,
            customMaterial: parsed.customMaterial ?? { ...DEFAULT_CUSTOM_MATERIAL },
            frameWeightMode: parsed.frameWeightMode ?? 'calculated',
            manualFrameMassG: parsed.manualFrameMassG ?? null,
            annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
          };
        }
      }
    }
  } catch {
    // Ignore storage / parse errors and fall back to default preset
  }
  return createPresetProject('edhitha-y3-120');
}

let pendingWorkspaceSyncTimer: ReturnType<typeof setTimeout> | null = null;
let pendingWorkspaceDirty = false;
const lastLocalEditAtByScope = new Map<string, string>();

function loadProjectUpdatedAt(scope = activeStorageScope): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { projectMetaKey } = getScopedStorageKeys(scope);
      const raw = window.localStorage.getItem(projectMetaKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { updatedAt?: unknown };
        if (typeof parsed?.updatedAt === 'string') return parsed.updatedAt;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return lastLocalEditAtByScope.get(scope) ?? null;
}

function saveProjectUpdatedAt(
  updatedAt: string,
  scope = activeStorageScope
): void {
  lastLocalEditAtByScope.set(scope, updatedAt);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { projectMetaKey } = getScopedStorageKeys(scope);
      window.localStorage.setItem(projectMetaKey, JSON.stringify({ updatedAt }));
    }
  } catch {
    // Ignore storage errors
  }
}

async function upsertWorkspaceToCloud(project: DroneProject): Promise<void> {
  const { user, authLoading } = useAuthStore.getState();
  if (!supabase || !user || authLoading) return;
  if (!activeStorageScope.startsWith('user:')) return;

  pendingWorkspaceDirty = false;
  useAuthStore.getState().setSyncStatus('syncing', null);
  const nowIso = loadProjectUpdatedAt(activeStorageScope) ?? new Date().toISOString();
  const analysis = useProjectStore.getState().analysis;
  const row = serializeDesignIterationRow(
    {
      id: buildCloudWorkspaceId(user.id),
      projectId: project.id,
      versionTag: 'WORKSPACE',
      title: project.name,
      notes: 'Active Workspace',
      parentIterationId: null,
      createdAt: nowIso,
      snapshot: project,
      metrics: extractIterationMetrics(project, analysis),
    },
    user.id
  );

  try {
    const { error } = await supabase
      .from('design_iterations')
      .upsert(row, { onConflict: 'id' });
    if (error) {
      pendingWorkspaceDirty = true;
      console.error('[AeroGrid Sync] workspace upsert:', error);
      useAuthStore.getState().setSyncStatus('error', error.message);
    } else {
      useAuthStore.getState().setSyncStatus('synced', null);
    }
  } catch (err) {
    pendingWorkspaceDirty = true;
    const msg =
      err instanceof Error ? err.message : 'Failed to sync active workspace';
    console.error('[AeroGrid Sync] workspace upsert exception:', err);
    useAuthStore.getState().setSyncStatus('error', msg);
  }
}

export function cancelPendingWorkspaceSync(): void {
  if (pendingWorkspaceSyncTimer !== null) {
    clearTimeout(pendingWorkspaceSyncTimer);
    pendingWorkspaceSyncTimer = null;
  }
  pendingWorkspaceDirty = false;
}

export async function flushPendingWorkspaceSync(): Promise<void> {
  if (pendingWorkspaceSyncTimer !== null) {
    clearTimeout(pendingWorkspaceSyncTimer);
    pendingWorkspaceSyncTimer = null;
  }
  if (!pendingWorkspaceDirty) return;
  const project = useProjectStore.getState().project;
  await upsertWorkspaceToCloud(project);
}

function scheduleWorkspaceCloudSync(project: DroneProject): void {
  if (!activeStorageScope.startsWith('user:')) return;
  const { user, authLoading } = useAuthStore.getState();
  if (!supabase || !user || authLoading) return;

  pendingWorkspaceDirty = true;
  useAuthStore.getState().setSyncStatus('syncing', null);
  if (pendingWorkspaceSyncTimer !== null) {
    clearTimeout(pendingWorkspaceSyncTimer);
  }
  pendingWorkspaceSyncTimer = setTimeout(() => {
    pendingWorkspaceSyncTimer = null;
    void upsertWorkspaceToCloud(project);
  }, 1000);
}

function saveProjectToStorage(
  project: DroneProject,
  markDirty = true
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { projectKey } = getScopedStorageKeys(activeStorageScope);
      window.localStorage.setItem(projectKey, JSON.stringify(project));
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
  if (markDirty) {
    saveProjectUpdatedAt(new Date().toISOString(), activeStorageScope);
    scheduleWorkspaceCloudSync(project);
  }
}

function loadCustomTemplates(): CustomPartTemplate[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CUSTOM_PARTS_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (t): t is CustomPartTemplate =>
              Boolean(t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string')
          );
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

function saveCustomTemplates(templates: CustomPartTemplate[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(CUSTOM_PARTS_STORAGE_KEY, JSON.stringify(templates));
    }
  } catch {
    // Ignore storage errors
  }
}

function loadSavedPresets(scope = activeStorageScope): DroneProject[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { savedPresetsKey } = getScopedStorageKeys(scope);
      const raw = window.localStorage.getItem(savedPresetsKey);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter(isValidProject);
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

function saveSavedPresets(presets: DroneProject[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { savedPresetsKey } = getScopedStorageKeys(activeStorageScope);
      window.localStorage.setItem(savedPresetsKey, JSON.stringify(presets));
    }
  } catch {
    // Ignore storage errors
  }
}

function pushHistory(past: DroneProject[], snapshot: DroneProject): DroneProject[] {
  const next = [...past, snapshot];
  if (next.length > MAX_HISTORY) {
    return next.slice(next.length - MAX_HISTORY);
  }
  return next;
}

function createDefaultComponent(
  category: PartCategory,
  existingCount: number
): DroneComponent {
  const id = `${category}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const offset = ((existingCount % 5) - 2) * 15;

  switch (category) {
    case 'motor':
      return {
        id,
        name: `Motor ${existingCount + 1}`,
        category: 'motor',
        x: offset,
        y: offset,
        z: 45,
        rotationDeg: 0,
        widthMm: 28,
        lengthMm: 28,
        heightMm: 24,
        massG: 45,
        peakThrustG: 1000,
        propDiameterMm: 203,
        spinDirection: 'CW',
        kv: 1000,
        unitPriceInr: 460,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=A2212+1000KV+Brushless+Motor',
      };
    case 'fc':
      return {
        id,
        name: 'Flight Controller',
        category: 'fc',
        x: offset,
        y: offset,
        z: 42,
        rotationDeg: 0,
        widthMm: 36,
        lengthMm: 36,
        heightMm: 10,
        massG: 18,
        unitPriceInr: 5500,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=Pixhawk+2.4.8+Flight+Controller',
      };
    case 'battery':
      return {
        id,
        name: 'LiPo Battery',
        category: 'battery',
        x: offset,
        y: offset,
        z: 22,
        rotationDeg: 90,
        widthMm: 38,
        lengthMm: 110,
        heightMm: 30,
        massG: 260,
        unitPriceInr: 1620,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=2200mAh+3S+LiPo+Battery',
      };
    case 'esc':
      return {
        id,
        name: 'ESC Module',
        category: 'esc',
        x: offset,
        y: offset,
        z: 32,
        rotationDeg: 0,
        widthMm: 36,
        lengthMm: 36,
        heightMm: 8,
        massG: 16,
        unitPriceInr: 360,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=SimonK+30A+ESC',
      };
    case 'servo':
      return {
        id,
        name: 'Tilt Servo',
        category: 'servo',
        x: offset,
        y: offset,
        z: 36,
        rotationDeg: 0,
        widthMm: 24,
        lengthMm: 32,
        heightMm: 22,
        massG: 22,
        allowOverhang: true,
        unitPriceInr: 499,
        vendorName: 'Robu.in',
        marketUrl: 'https://robu.in/?s=MG92B+Metal+Gear+Servo',
      };
    case 'payload':
      return {
        id,
        name: 'Payload',
        category: 'payload',
        x: offset,
        y: offset,
        z: 18,
        rotationDeg: 0,
        widthMm: 50,
        lengthMm: 50,
        heightMm: 35,
        massG: 120,
      };
    case 'custom':
      return {
        id,
        name: 'Custom Part',
        category: 'custom',
        customRole: 'payload',
        workNote: '',
        allowOverhang: false,
        x: 0,
        y: 0,
        z: 38,
        rotationDeg: 0,
        widthMm: 24,
        lengthMm: 24,
        heightMm: 10,
        massG: 15,
      };
  }
}

const initialProject = loadInitialProject();
const initialAnalysis = analyzeProject(initialProject);

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  project: initialProject,
  analysis: initialAnalysis,
  selectedId: null,
  selectedKind: null,
  activeTab: 'parts',
  gridSnapMm: 5,
  cursorWorld: null,
  camera: { ...DEFAULT_CAMERA },
  viewportSize: { width: 900, height: 600 },
  fitRequestVersion: 0,
  sideViewOpen: false,
  sideViewProjection: 'SIDE_YZ',
  showAnnotations: true,
  activePropMotorId: null,
  chassisTool: 'edit',
  chassisBoolMode: 'add',
  chassisOpError: null,
  historyPast: [],
  historyFuture: [],
  customTemplates: loadCustomTemplates(),
  savedPresets: loadSavedPresets('guest'),
  storageScope: 'guest',
  bomDrawerOpen: false,

  switchStorageScope: (scope) => {
    activeStorageScope = scope;
    const nextProject = loadInitialProject(scope);
    const nextPresets = loadSavedPresets(scope);
    const nextAnalysis = analyzeProject(nextProject);
    set({
      storageScope: scope,
      project: nextProject,
      analysis: nextAnalysis,
      savedPresets: nextPresets,
      selectedId: null,
      selectedKind: null,
      activePropMotorId: null,
      chassisTool: 'edit',
      chassisOpError: null,
      historyPast: [],
      historyFuture: [],
    });
    get().fitToFrame();
  },

  hydrateCloudPresets: (cloudPresets) => {
    const state = get();
    const byId = new Map<string, DroneProject>();
    for (const p of state.savedPresets) byId.set(p.id, p);
    for (const p of cloudPresets) byId.set(p.id, p);
    const merged = [...byId.values()];
    saveSavedPresets(merged);

    const isDefaultUntouched =
      state.project.id === 'preset-edhitha-y3-120' &&
      state.historyPast.length === 0;
    if (isDefaultUntouched && cloudPresets.length > 0) {
      const latestCloud = cloudPresets[cloudPresets.length - 1];
      const cloned = JSON.parse(JSON.stringify(latestCloud)) as DroneProject;
      const nextAnalysis = analyzeProject(cloned);
      saveProjectToStorage(cloned, false);
      set({
        savedPresets: merged,
        project: cloned,
        analysis: nextAnalysis,
      });
      get().fitToFrame();
    } else {
      set({ savedPresets: merged });
    }
  },

  hydrateCloudWorkspace: (cloudWorkspace) => {
    const state = get();
    const localUpdatedAt = loadProjectUpdatedAt(activeStorageScope);
    const isDefaultUntouched =
      state.project.id === 'preset-edhitha-y3-120' &&
      state.historyPast.length === 0 &&
      !localUpdatedAt;

    if (cloudWorkspace) {
      const cloudNewerOrLocalEmpty =
        isDefaultUntouched ||
        !localUpdatedAt ||
        cloudWorkspace.updatedAt > localUpdatedAt;

      if (cloudNewerOrLocalEmpty) {
        const cloned = JSON.parse(
          JSON.stringify(cloudWorkspace.snapshot)
        ) as DroneProject;
        const nextAnalysis = analyzeProject(cloned);
        saveProjectToStorage(cloned, false);
        saveProjectUpdatedAt(cloudWorkspace.updatedAt, activeStorageScope);
        set({
          project: cloned,
          analysis: nextAnalysis,
          selectedId: null,
          selectedKind: null,
          activePropMotorId: null,
          chassisTool: 'edit',
          chassisOpError: null,
          historyPast: [],
          historyFuture: [],
        });
        get().fitToFrame();
      } else {
        // Local offline/unsaved draft is newer than cloud: push it up
        pendingWorkspaceDirty = true;
        void flushPendingWorkspaceSync();
      }
    } else if (localUpdatedAt) {
      // No cloud WORKSPACE row yet, but user has local edits: push them up
      pendingWorkspaceDirty = true;
      void flushPendingWorkspaceSync();
    }
  },

  setArmMaterial: (armMaterial) => {
    const state = get();
    const mapLegacy: Record<ArmMaterialId, MaterialId> = {
      carbon_fiber: 'CF_TUBE',
      pla_plus: 'PLA',
      petg: 'PETG',
      aluminum_6061: 'AL_6061',
      nylon_cf: 'CUSTOM',
    };
    const legacy = mapLegacy[armMaterial];
    const nextProject: DroneProject = {
      ...state.project,
      armMaterial,
      arms: state.project.arms.map((a) => ({ ...a, material: legacy })),
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  setPropellerMaterial: (propellerMaterial) => {
    const state = get();
    const nextProject: DroneProject = {
      ...state.project,
      propellerMaterial,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  loadPreset: (presetId) => {
    const nextProject = createPresetProject(presetId);
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: null,
      selectedKind: null,
      activePropMotorId: null,
      chassisTool: 'edit',
      chassisOpError: null,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    }));
  },

  createNewDesign: () => {
    const nextProject: DroneProject = {
      id: `custom-${Date.now().toString(36)}`,
      name: 'New Design',
      presetId: 'custom',
      chassis: {
        ...createDefaultChassisSpec(),
        preset: 'custom',
        vertices: [],
        holes: [],
      },
      customMaterial: { ...DEFAULT_CUSTOM_MATERIAL },
      frameWeightMode: 'calculated',
      manualFrameMassG: null,
      components: [],
      arms: [],
      annotations: [],
      environment: {
        altitudeAslM: 0,
        ambientTempC: 15,
        voltageSagPct: 0,
        blockageDeratePct: 0,
        batteryCellsS: 3,
      },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set((state) => ({
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: null,
      selectedKind: null,
      activePropMotorId: null,
      chassisTool: 'edit',
      chassisOpError: null,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    }));
    get().fitToFrame();
  },

  selectPart: (id, kind) => {
    if (id === null) {
      set({
        selectedId: null,
        selectedKind: null,
        activePropMotorId: null,
        chassisTool: 'edit',
        chassisOpError: null,
      });
      return;
    }
    const { project } = get();
    let resolvedKind: 'component' | 'arm' | 'chassis' | 'annotation' | null =
      kind ?? null;
    if (!resolvedKind) {
      if (id === 'chassis') {
        resolvedKind = 'chassis';
      } else if ((project.annotations ?? []).some((a) => a.id === id)) {
        resolvedKind = 'annotation';
      } else if (project.components.some((c) => c.id === id)) {
        resolvedKind = 'component';
      } else if (project.arms.some((a) => a.id === id)) {
        resolvedKind = 'arm';
      }
    }
    set({
      selectedId: id,
      selectedKind: resolvedKind,
      activeTab: 'inspect',
      ...(resolvedKind !== 'chassis'
        ? { chassisTool: 'edit' as ChassisDrawTool, chassisOpError: null }
        : {}),
    });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),

  setGridSnap: (snap) => set({ gridSnapMm: snap }),

  setCursorWorld: (pt) => set({ cursorWorld: pt }),

  setCamera: (patch) =>
    set((state) => {
      const nextZoom =
        patch.zoom !== undefined
          ? Math.max(0.2, Math.min(8, patch.zoom))
          : state.camera.zoom;
      return {
        camera: {
          zoom: nextZoom,
          panX: patch.panX !== undefined ? patch.panX : state.camera.panX,
          panY: patch.panY !== undefined ? patch.panY : state.camera.panY,
        },
      };
    }),

  setViewportSize: (width, height) =>
    set({ viewportSize: { width: Math.max(100, width), height: Math.max(100, height) } }),

  fitToFrame: () => {
    const { project, viewportSize } = get();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const c of project.components) {
      const halfW = c.widthMm / 2;
      const halfL = c.lengthMm / 2;
      minX = Math.min(minX, c.x - halfW);
      maxX = Math.max(maxX, c.x + halfW);
      minY = Math.min(minY, c.y - halfL);
      maxY = Math.max(maxY, c.y + halfL);
      if (c.category === 'motor' && c.propDiameterMm && c.propDiameterMm > 0) {
        const r = c.propDiameterMm / 2;
        minX = Math.min(minX, c.x - r);
        maxX = Math.max(maxX, c.x + r);
        minY = Math.min(minY, c.y - r);
        maxY = Math.max(maxY, c.y + r);
      }
    }

    for (const a of project.arms) {
      minX = Math.min(minX, a.startX, a.endX);
      maxX = Math.max(maxX, a.startX, a.endX);
      minY = Math.min(minY, a.startY, a.endY);
      maxY = Math.max(maxY, a.startY, a.endY);
    }

    for (const v of project.chassis?.vertices ?? []) {
      minX = Math.min(minX, v.x);
      maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y);
      maxY = Math.max(maxY, v.y);
    }

    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      minX = -150;
      maxX = 150;
      minY = -150;
      maxY = 150;
    }

    const boxW = Math.max(40, maxX - minX);
    const boxH = Math.max(40, maxY - minY);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const rulerLeft = 40;
    const rulerTop = 24;
    const usableW = Math.max(100, viewportSize.width - rulerLeft);
    const usableH = Math.max(100, viewportSize.height - rulerTop);

    const paddedW = boxW * 1.15;
    const paddedH = boxH * 1.15;
    const zoom = Math.max(0.2, Math.min(8, Math.min(usableW / paddedW, usableH / paddedH)));

    const panX = rulerLeft / 2 - centerX * zoom;
    const panY = rulerTop / 2 + centerY * zoom;

    set((state) => ({
      camera: { zoom, panX, panY },
      fitRequestVersion: state.fitRequestVersion + 1,
    }));
  },

  resetCamera: () => set({ camera: { zoom: 1.0, panX: 0, panY: 0 } }),

  toggleSideView: (open) =>
    set((state) => ({
      sideViewOpen: open !== undefined ? open : !state.sideViewOpen,
    })),

  setSideViewProjection: (proj) => set({ sideViewProjection: proj }),

  toggleAnnotations: (show) =>
    set((state) => ({
      showAnnotations: show !== undefined ? show : !state.showAnnotations,
    })),

  addComponentAnnotation: (componentId) => {
    const state = get();
    const comp = state.project.components.find((c) => c.id === componentId);
    if (!comp) return;

    let text = `${comp.name.toUpperCase()}\n${comp.massG}g`;
    if (comp.category === 'motor') {
      const propIn = Math.round((comp.propDiameterMm ?? 254) / 25.4);
      text = `${comp.name.toUpperCase()}\n${comp.peakThrustG ?? 800}g · ${propIn}" PROP`;
    } else if (comp.category === 'custom') {
      const sub = (comp.workNote || comp.customRole || 'CUSTOM').toUpperCase();
      text = `${comp.name.toUpperCase()}\n${sub}`;
    }

    const r = Math.hypot(comp.x, comp.y);
    const ux = r > 5 ? comp.x / r : 0.78;
    const uy = r > 5 ? comp.y / r : 0.62;
    const boxPosMm = {
      x: Math.round(comp.x + ux * 55),
      y: Math.round(comp.y + uy * 55),
    };

    const newAnn: AnnotationCallout = {
      id: `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      targetComponentId: comp.id,
      anchorOffsetMm: { x: 0, y: 0 },
      boxPosMm,
      arrowStyle: 'arrow',
    };

    const nextProject: DroneProject = {
      ...state.project,
      annotations: [...(state.project.annotations ?? []), newAnn],
    };
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      showAnnotations: true,
      selectedId: newAnn.id,
      selectedKind: 'annotation',
      activeTab: 'inspect',
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  addFreeAnnotation: (worldPos = { x: 0, y: 0 }) => {
    const state = get();
    const newAnn: AnnotationCallout = {
      id: `ann-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      text: 'NOTE',
      targetComponentId: null,
      anchorOffsetMm: { x: Math.round(worldPos.x), y: Math.round(worldPos.y) },
      boxPosMm: {
        x: Math.round(worldPos.x + 55),
        y: Math.round(worldPos.y + 30),
      },
      arrowStyle: 'dot',
    };

    const nextProject: DroneProject = {
      ...state.project,
      annotations: [...(state.project.annotations ?? []), newAnn],
    };
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      showAnnotations: true,
      selectedId: newAnn.id,
      selectedKind: 'annotation',
      activeTab: 'inspect',
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateAnnotation: (id, patch, recordHistory = true) => {
    const state = get();
    const list = state.project.annotations ?? [];
    if (!list.some((a) => a.id === id)) return;

    const nextProject: DroneProject = {
      ...state.project,
      annotations: list.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    };
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      ...(recordHistory
        ? {
            historyPast: pushHistory(state.historyPast, state.project),
            historyFuture: [],
          }
        : {}),
    });
  },

  deleteAnnotation: (id) => {
    const state = get();
    const list = state.project.annotations ?? [];
    if (!list.some((a) => a.id === id)) return;

    const nextProject: DroneProject = {
      ...state.project,
      annotations: list.filter((a) => a.id !== id),
    };
    saveProjectToStorage(nextProject);
    const cleared = state.selectedKind === 'annotation' && state.selectedId === id;
    set({
      project: nextProject,
      selectedId: cleared ? null : state.selectedId,
      selectedKind: cleared ? null : state.selectedKind,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  setActivePropMotorId: (motorId) => set({ activePropMotorId: motorId }),

  setMotorPropDiameter: (
    motorId,
    diameterMm,
    applyToAll = false,
    recordHistory = true
  ) => {
    const state = get();
    const clamped = Math.round(Math.max(76.2, Math.min(508, diameterMm)) * 10) / 10;
    const nextComponents = state.project.components.map((c) => {
      if (c.category !== 'motor') return c;
      if (applyToAll || c.id === motorId) {
        return { ...c, propDiameterMm: clamped };
      }
      return c;
    });
    const nextProject: DroneProject = {
      ...state.project,
      components: nextComponents,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      ...(recordHistory
        ? {
            historyPast: pushHistory(state.historyPast, state.project),
            historyFuture: [],
          }
        : {}),
    });
  },

  updateMotorPropConfig: (motorId, patch, applyToAll = false) => {
    const state = get();
    const nextComponents = state.project.components.map((c) => {
      if (c.category !== 'motor') return c;
      if (applyToAll || c.id === motorId) {
        return { ...c, ...patch };
      }
      return c;
    });
    const nextProject: DroneProject = {
      ...state.project,
      components: nextComponents,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  addComponent: (category) => {
    const state = get();
    const newComp = createDefaultComponent(category, state.project.components.length);
    const nextProject: DroneProject = {
      ...state.project,
      components: [...state.project.components, newComp],
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: newComp.id,
      selectedKind: 'component',
      activeTab: 'inspect',
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  addCustomTemplate: (template, spawnImmediately = true) => {
    const state = get();
    const newTemplate: CustomPartTemplate = {
      ...template,
      id: `tpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };
    const nextTemplates = [...state.customTemplates, newTemplate];
    saveCustomTemplates(nextTemplates);

    if (!spawnImmediately) {
      set({ customTemplates: nextTemplates });
      return;
    }

    const ch = state.project.chassis;
    const spawnZ = (ch?.zBottomMm ?? 32) + (ch?.thicknessMm ?? 3) + newTemplate.heightMm / 2;
    const newComp: DroneComponent = {
      id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: newTemplate.name,
      category: 'custom',
      customRole: newTemplate.customRole,
      workNote: newTemplate.workNote,
      allowOverhang: newTemplate.allowOverhang,
      x: 0,
      y: 0,
      z: spawnZ,
      rotationDeg: 0,
      widthMm: newTemplate.widthMm,
      lengthMm: newTemplate.lengthMm,
      heightMm: newTemplate.heightMm,
      massG: newTemplate.massG,
      ...(newTemplate.unitPriceInr !== undefined
        ? { unitPriceInr: newTemplate.unitPriceInr }
        : {}),
    };

    const nextProject: DroneProject = {
      ...state.project,
      components: [...state.project.components, newComp],
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      customTemplates: nextTemplates,
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: newComp.id,
      selectedKind: 'component',
      activeTab: 'inspect',
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  spawnCustomTemplate: (templateId) => {
    const state = get();
    const tpl = state.customTemplates.find((t) => t.id === templateId);
    if (!tpl) return;

    const ch = state.project.chassis;
    const spawnZ = (ch?.zBottomMm ?? 32) + (ch?.thicknessMm ?? 3) + tpl.heightMm / 2;
    const newComp: DroneComponent = {
      id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: tpl.name,
      category: 'custom',
      customRole: tpl.customRole,
      workNote: tpl.workNote,
      allowOverhang: tpl.allowOverhang,
      x: 0,
      y: 0,
      z: spawnZ,
      rotationDeg: 0,
      widthMm: tpl.widthMm,
      lengthMm: tpl.lengthMm,
      heightMm: tpl.heightMm,
      massG: tpl.massG,
      ...(tpl.unitPriceInr !== undefined
        ? { unitPriceInr: tpl.unitPriceInr }
        : {}),
    };

    const nextProject: DroneProject = {
      ...state.project,
      components: [...state.project.components, newComp],
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: newComp.id,
      selectedKind: 'component',
      activeTab: 'inspect',
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  deleteCustomTemplate: (templateId) => {
    const nextTemplates = get().customTemplates.filter((t) => t.id !== templateId);
    saveCustomTemplates(nextTemplates);
    set({ customTemplates: nextTemplates });
  },

  updateComponent: (id, patch, recordHistory = true) => {
    const state = get();
    const target = state.project.components.find((c) => c.id === id);
    if (!target) return;

    const updatedComp: DroneComponent = { ...target, ...patch };
    const nextComponents = state.project.components.map((c) =>
      c.id === id ? updatedComp : c
    );

    const isMotorXYChange =
      updatedComp.category === 'motor' &&
      (patch.x !== undefined || patch.y !== undefined);

    const nextArms = isMotorXYChange
      ? state.project.arms.map((arm) =>
          arm.motorId === id
            ? { ...arm, endX: updatedComp.x, endY: updatedComp.y }
            : arm
        )
      : state.project.arms;

    const nextProject: DroneProject = {
      ...state.project,
      components: nextComponents,
      arms: nextArms,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      ...(recordHistory
        ? {
            historyPast: pushHistory(state.historyPast, state.project),
            historyFuture: [],
          }
        : {}),
    });
  },

  removeComponent: (id) => {
    const state = get();
    const comp = state.project.components.find((c) => c.id === id);
    if (!comp) return;

    const nextProject: DroneProject = {
      ...state.project,
      components: state.project.components.filter((c) => c.id !== id),
      arms: state.project.arms.map((arm) =>
        arm.motorId === id ? { ...arm, motorId: undefined } : arm
      ),
      annotations: (state.project.annotations ?? []).map((ann) =>
        ann.targetComponentId === id
          ? {
              ...ann,
              targetComponentId: null,
              anchorOffsetMm: {
                x: comp.x + ann.anchorOffsetMm.x,
                y: comp.y + ann.anchorOffsetMm.y,
              },
            }
          : ann
      ),
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    const clearedSelection = state.selectedId === id;
    set({
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: clearedSelection ? null : state.selectedId,
      selectedKind: clearedSelection ? null : state.selectedKind,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateArm: (id, patch, recordHistory = true) => {
    const state = get();
    const exists = state.project.arms.some((a) => a.id === id);
    if (!exists) return;

    const nextProject: DroneProject = {
      ...state.project,
      arms: state.project.arms.map((arm) =>
        arm.id === id ? { ...arm, ...patch } : arm
      ),
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      ...(recordHistory
        ? {
            historyPast: pushHistory(state.historyPast, state.project),
            historyFuture: [],
          }
        : {}),
    });
  },

  updateEnvironment: (patch) => {
    const state = get();
    const nextProject: DroneProject = {
      ...state.project,
      environment: {
        ...state.project.environment,
        ...patch,
      },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateChassis: (patch, recordHistory = true) => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    const nextChassis: ChassisPlateSpec = { ...current, ...patch };
    const nextProject: DroneProject = {
      ...state.project,
      chassis: nextChassis,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      ...(recordHistory
        ? {
            historyPast: pushHistory(state.historyPast, state.project),
            historyFuture: [],
          }
        : {}),
    });
  },

  setChassisPreset: (preset, params) => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    const mergedParams = params ?? current.params ?? {};
    const vertices =
      preset === 'custom'
        ? current.vertices
        : generateChassisVertices(preset, mergedParams);
    const nextChassis: ChassisPlateSpec = {
      ...current,
      preset,
      params: mergedParams,
      vertices,
    };
    const nextProject: DroneProject = {
      ...state.project,
      chassis: nextChassis,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateChassisVertex: (index, x, y, recordHistory = true) => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    if (index < 0 || index >= current.vertices.length) return;

    const oldV = current.vertices[index];
    const nextVertices = current.vertices.map((v, i) =>
      i === index ? { x, y } : { ...v }
    );

    if (current.symmetryLockX && Math.abs(oldV.x) > 0.5) {
      let mirrorIdx = -1;
      let bestDist = 4;
      for (let j = 0; j < current.vertices.length; j++) {
        if (j === index) continue;
        const cand = current.vertices[j];
        const d = Math.hypot(cand.x + oldV.x, cand.y - oldV.y);
        if (d < bestDist) {
          bestDist = d;
          mirrorIdx = j;
        }
      }
      if (mirrorIdx !== -1) {
        nextVertices[mirrorIdx] = { x: -x, y };
      }
    }

    const nextChassis: ChassisPlateSpec = {
      ...current,
      preset: 'custom',
      vertices: nextVertices,
    };
    const nextProject: DroneProject = {
      ...state.project,
      chassis: nextChassis,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      ...(recordHistory
        ? {
            historyPast: pushHistory(state.historyPast, state.project),
            historyFuture: [],
          }
        : {}),
    });
  },

  insertChassisVertex: (edgeIndex, x, y) => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    const n = current.vertices.length;
    if (n < 3) return;
    const insertAt = ((edgeIndex % n) + 1) % (n + 1);
    const nextVertices = [
      ...current.vertices.slice(0, insertAt),
      { x, y },
      ...current.vertices.slice(insertAt),
    ];
    const nextProject: DroneProject = {
      ...state.project,
      chassis: {
        ...current,
        preset: 'custom',
        vertices: nextVertices,
      },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  removeChassisVertex: (index) => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    if (current.vertices.length <= 3) return;
    if (index < 0 || index >= current.vertices.length) return;

    const nextVertices = current.vertices.filter((_, i) => i !== index);
    const nextProject: DroneProject = {
      ...state.project,
      chassis: {
        ...current,
        preset: 'custom',
        vertices: nextVertices,
      },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  setChassisTool: (tool) => set({ chassisTool: tool, chassisOpError: null }),

  setChassisBoolMode: (mode) => set({ chassisBoolMode: mode, chassisOpError: null }),

  clearChassisOpError: () => set({ chassisOpError: null }),

  applyChassisShape: (shapePoly) => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    const effectiveMode =
      current.vertices.length === 0 && state.chassisBoolMode === 'add'
        ? 'replace'
        : state.chassisBoolMode;
    const res = applyChassisShapeOp(
      current.vertices,
      current.holes ?? [],
      shapePoly,
      effectiveMode,
      current.symmetryLockX
    );

    if (!res.ok) {
      set({ chassisOpError: res.error });
      return false;
    }

    const nextChassis: ChassisPlateSpec = {
      ...current,
      preset: 'custom',
      vertices: res.vertices,
      holes: res.holes,
    };
    const nextProject: DroneProject = {
      ...state.project,
      chassis: nextChassis,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      selectedId: state.selectedId ?? 'chassis',
      selectedKind: state.selectedKind ?? 'chassis',
      chassisOpError: null,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
    return true;
  },

  clearChassisHoles: () => {
    const state = get();
    const current = state.project.chassis ?? createDefaultChassisSpec();
    if ((current.holes ?? []).length === 0) return;

    const nextProject: DroneProject = {
      ...state.project,
      chassis: {
        ...current,
        holes: [],
      },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      chassisOpError: null,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateCustomMaterial: (patch) => {
    const state = get();
    const current = state.project.customMaterial ?? { ...DEFAULT_CUSTOM_MATERIAL };
    const nextProject: DroneProject = {
      ...state.project,
      customMaterial: { ...current, ...patch },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  setFrameWeightMode: (mode) => {
    const state = get();
    const currentManual = state.project.manualFrameMassG;
    const nextManual =
      mode === 'manual' && (currentManual === null || currentManual === undefined)
        ? Math.round(state.analysis.frameMassG * 10) / 10
        : currentManual ?? null;
    const nextProject: DroneProject = {
      ...state.project,
      frameWeightMode: mode,
      manualFrameMassG: nextManual,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  setManualFrameMassG: (massG) => {
    const state = get();
    const clamped =
      massG !== null && Number.isFinite(massG) ? Math.max(0, massG) : null;
    const nextProject: DroneProject = {
      ...state.project,
      manualFrameMassG: clamped,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  applyMaterialToAllFrame: (materialId) => {
    const state = get();
    const defaultInfill = materialId === 'PLA' || materialId === 'PETG' ? 0.55 : 1.0;
    const nextChassis = state.project.chassis
      ? { ...state.project.chassis, materialId, infillFactor: defaultInfill }
      : undefined;
    const nextArms = state.project.arms.map((a) => ({
      ...a,
      material: materialId,
    }));
    const nextProject: DroneProject = {
      ...state.project,
      chassis: nextChassis,
      arms: nextArms,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);

    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  commitSnapshot: () => {
    set((state) => ({
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    }));
  },

  undo: () => {
    const state = get();
    if (state.historyPast.length === 0) return;

    const previous = state.historyPast[state.historyPast.length - 1];
    const nextPast = state.historyPast.slice(0, state.historyPast.length - 1);
    const nextFuture = [state.project, ...state.historyFuture].slice(0, MAX_HISTORY);
    const nextAnalysis = analyzeProject(previous);
    saveProjectToStorage(previous);

    const selectionExists =
      state.selectedId !== null &&
      (state.selectedKind === 'chassis' ||
        previous.components.some((c) => c.id === state.selectedId) ||
        previous.arms.some((a) => a.id === state.selectedId) ||
        (previous.annotations ?? []).some((a) => a.id === state.selectedId));

    set({
      project: previous,
      analysis: nextAnalysis,
      historyPast: nextPast,
      historyFuture: nextFuture,
      selectedId: selectionExists ? state.selectedId : null,
      selectedKind: selectionExists ? state.selectedKind : null,
    });
  },

  redo: () => {
    const state = get();
    if (state.historyFuture.length === 0) return;

    const next = state.historyFuture[0];
    const nextFuture = state.historyFuture.slice(1);
    const nextPast = pushHistory(state.historyPast, state.project);
    const nextAnalysis = analyzeProject(next);
    saveProjectToStorage(next);

    const selectionExists =
      state.selectedId !== null &&
      (next.components.some((c) => c.id === state.selectedId) ||
        next.arms.some((a) => a.id === state.selectedId));

    set({
      project: next,
      analysis: nextAnalysis,
      historyPast: nextPast,
      historyFuture: nextFuture,
      selectedId: selectionExists ? state.selectedId : null,
      selectedKind: selectionExists ? state.selectedKind : null,
    });
  },

  exportProjectJson: () => {
    return JSON.stringify(get().project, null, 2);
  },

  importProjectJson: (json) => {
    try {
      const parsed: unknown = JSON.parse(json);
      if (!isValidProject(parsed)) {
        return { ok: false, error: 'Invalid AeroGrid 2D project schema.' };
      }
      const state = get();
      const nextAnalysis = analyzeProject(parsed);
      saveProjectToStorage(parsed);
      set({
        project: parsed,
        analysis: nextAnalysis,
        selectedId: null,
        selectedKind: null,
        historyPast: pushHistory(state.historyPast, state.project),
        historyFuture: [],
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to parse JSON.',
      };
    }
  },

  restoreSnapshot: (snapshot) => {
    const state = get();
    const nextAnalysis = analyzeProject(snapshot);
    saveProjectToStorage(snapshot);
    set({
      project: snapshot,
      analysis: nextAnalysis,
      selectedId: null,
      selectedKind: null,
      activePropMotorId: null,
      chassisTool: 'edit',
      chassisOpError: null,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
    get().fitToFrame();
  },

  setBomDrawerOpen: (open) => set({ bomDrawerOpen: open }),

  toggleBomDrawer: () =>
    set((state) => ({ bomDrawerOpen: !state.bomDrawerOpen })),

  setFrameCostPerKgInr: (costPerKgInr) => {
    const state = get();
    const sanitized =
      costPerKgInr !== undefined && Number.isFinite(costPerKgInr)
        ? Math.max(0, costPerKgInr)
        : undefined;
    const nextProject: DroneProject = {
      ...state.project,
      frameCostPerKgInr: sanitized,
    };
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateComponentMarketInfo: (componentId, patch, applyToSameName = false) => {
    const state = get();
    const target = state.project.components.find((c) => c.id === componentId);
    if (!target) return;

    const normalizedTargetName = target.name.trim().toLowerCase();
    const sanitizedPrice =
      patch.unitPriceInr === undefined
        ? undefined
        : patch.unitPriceInr === null
          ? null
          : Number.isFinite(patch.unitPriceInr)
            ? Math.max(0, patch.unitPriceInr)
            : null;

    const nextComponents = state.project.components.map((c) => {
      const matches =
        c.id === componentId ||
        (applyToSameName && c.name.trim().toLowerCase() === normalizedTargetName);
      if (!matches) return c;
      return {
        ...c,
        ...(patch.marketUrl !== undefined ? { marketUrl: patch.marketUrl } : {}),
        ...(patch.vendorName !== undefined ? { vendorName: patch.vendorName } : {}),
        ...(sanitizedPrice !== undefined ? { unitPriceInr: sanitizedPrice } : {}),
      };
    });

    const nextProject: DroneProject = {
      ...state.project,
      components: nextComponents,
    };
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  setBatteryCellsS: (cellsS) => {
    const state = get();
    const clamped = Math.max(1, Math.min(24, Math.round(cellsS)));
    const nextProject: DroneProject = {
      ...state.project,
      environment: {
        ...state.project.environment,
        batteryCellsS: clamped,
      },
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  updateMotorVibrationConfig: (motorId, patch, applyToAllKv = false) => {
    const state = get();
    const nextComponents = state.project.components.map((c) => {
      if (c.category !== 'motor') return c;
      const isTarget = c.id === motorId;
      if (!isTarget && !applyToAllKv) return c;
      const nextPatch: Partial<DroneComponent> = {};
      if (patch.kv !== undefined && Number.isFinite(patch.kv) && patch.kv > 0) {
        nextPatch.kv = Math.round(patch.kv);
      }
      if (isTarget && patch.hoverRpmOverride !== undefined) {
        nextPatch.hoverRpmOverride =
          patch.hoverRpmOverride !== null &&
          Number.isFinite(patch.hoverRpmOverride) &&
          patch.hoverRpmOverride > 0
            ? Math.round(patch.hoverRpmOverride)
            : null;
      }
      return { ...c, ...nextPatch };
    });
    const nextProject: DroneProject = {
      ...state.project,
      components: nextComponents,
    };
    const nextAnalysis = analyzeProject(nextProject);
    saveProjectToStorage(nextProject);
    set({
      project: nextProject,
      analysis: nextAnalysis,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
  },

  saveProjectAsPreset: (name) => {
    const state = get();
    const user = useAuthStore.getState().user;
    const trimmedName = (name ?? state.project.name).trim() || 'Saved Preset';
    const isUpdatingExisting =
      (state.project.id.startsWith('user-preset-') ||
        state.project.id.startsWith('preset:')) &&
      state.savedPresets.some((p) => p.id === state.project.id) &&
      trimmedName === state.project.name;

    const presetIdKey = isUpdatingExisting
      ? state.project.id
      : user
        ? buildCloudPresetId(user.id, trimmedName)
        : `user-preset-${Date.now().toString(36)}`;

    const cloned: DroneProject = JSON.parse(
      JSON.stringify({
        ...state.project,
        id: presetIdKey,
        name: trimmedName,
        presetId: 'custom',
      })
    ) as DroneProject;

    const nextPresets = isUpdatingExisting
      ? state.savedPresets.map((p) => (p.id === presetIdKey ? cloned : p))
      : state.savedPresets.some((p) => p.id === presetIdKey)
        ? state.savedPresets.map((p) => (p.id === presetIdKey ? cloned : p))
        : [...state.savedPresets, cloned];

    saveSavedPresets(nextPresets);
    saveProjectToStorage(cloned);

    set({
      project: cloned,
      savedPresets: nextPresets,
    });

    if (supabase && user) {
      useAuthStore.getState().setSyncStatus('syncing');
      const nowIso = new Date().toISOString();
      const row = serializeDesignIterationRow(
        {
          id: presetIdKey,
          projectId: cloned.id,
          versionTag: 'PROJECT',
          title: trimmedName,
          notes: 'Saved Project Preset',
          parentIterationId: null,
          createdAt: nowIso,
          snapshot: cloned,
          metrics: extractIterationMetrics(cloned, state.analysis),
        },
        user.id
      );
      void Promise.resolve(
        supabase.from('design_iterations').upsert(row, { onConflict: 'id' })
      )
        .then(({ error }) => {
          if (error) {
            console.error('[AeroGrid Sync]', error);
            useAuthStore.getState().setSyncStatus('error', error.message);
          } else {
            useAuthStore.getState().setSyncStatus('synced', null);
          }
        })
        .catch((err) => {
          console.error('[AeroGrid Sync]', err);
          useAuthStore
            .getState()
            .setSyncStatus(
              'error',
              err instanceof Error ? err.message : 'Failed to sync preset'
            );
        });
    }

    return cloned;
  },

  loadSavedPreset: (id) => {
    const state = get();
    const found = state.savedPresets.find((p) => p.id === id);
    if (!found) return;
    const cloned = JSON.parse(JSON.stringify(found)) as DroneProject;
    const nextAnalysis = analyzeProject(cloned);
    saveProjectToStorage(cloned);
    set({
      project: cloned,
      analysis: nextAnalysis,
      selectedId: null,
      selectedKind: null,
      activePropMotorId: null,
      chassisTool: 'edit',
      chassisOpError: null,
      historyPast: pushHistory(state.historyPast, state.project),
      historyFuture: [],
    });
    get().fitToFrame();
  },

  deleteSavedPreset: (id) => {
    const state = get();
    const nextPresets = state.savedPresets.filter((p) => p.id !== id);
    saveSavedPresets(nextPresets);
    set({ savedPresets: nextPresets });

    const user = useAuthStore.getState().user;
    if (supabase && user) {
      useAuthStore.getState().setSyncStatus('syncing');
      void Promise.resolve(
        supabase
          .from('design_iterations')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id)
      )
        .then(({ error }) => {
          if (error) {
            console.error('[AeroGrid Sync]', error);
            useAuthStore.getState().setSyncStatus('error', error.message);
          } else {
            useAuthStore.getState().setSyncStatus('synced', null);
          }
        })
        .catch((err) => {
          console.error('[AeroGrid Sync]', err);
          useAuthStore
            .getState()
            .setSyncStatus(
              'error',
              err instanceof Error ? err.message : 'Failed to delete preset'
            );
        });
    }
  },
}));
