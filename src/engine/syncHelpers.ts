import {
  DesignIteration,
  DroneProject,
  IterationMetrics,
  ProjectState,
} from './types';

export interface ScopedStorageKeys {
  projectKey: string;
  projectMetaKey: string;
  savedPresetsKey: string;
  iterationsKey: string;
}

export function getScopedStorageKeys(scope: string): ScopedStorageKeys {
  const safeScope = scope.trim() || 'guest';
  if (safeScope === 'guest') {
    return {
      projectKey: 'aerogrid_project_guest_v1',
      projectMetaKey: 'aerogrid_project_meta_guest_v1',
      savedPresetsKey: 'aerogrid_user_presets_guest_v1',
      iterationsKey: 'aerogrid_iterations_guest_v1',
    };
  }
  return {
    projectKey: `aerogrid_project_${safeScope}_v1`,
    projectMetaKey: `aerogrid_project_meta_${safeScope}_v1`,
    savedPresetsKey: `aerogrid_user_presets_${safeScope}_v1`,
    iterationsKey: `aerogrid_iterations_${safeScope}_v1`,
  };
}

export function toIsoStringSafe(raw: string | undefined | null): string {
  if (raw) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

export interface SerializedDesignIterationRow {
  id: string;
  user_id: string;
  project_id: string;
  version_tag: string;
  title: string;
  notes: string;
  parent_iteration_id: string | null;
  snapshot: ProjectState;
  metrics: IterationMetrics;
  created_at: string;
}

export function serializeDesignIterationRow(
  iter: DesignIteration,
  userId: string
): SerializedDesignIterationRow {
  return {
    id: String(iter.id),
    user_id: userId,
    project_id: String(iter.projectId || iter.snapshot?.id || 'default-project'),
    version_tag: String(iter.versionTag || 'v1.0'),
    title: String(iter.title || iter.versionTag || 'Snapshot'),
    notes: typeof iter.notes === 'string' ? iter.notes : '',
    parent_iteration_id: iter.parentIterationId ?? null,
    snapshot: iter.snapshot,
    metrics: iter.metrics,
    created_at: toIsoStringSafe(iter.createdAt),
  };
}

export function buildCloudPresetId(userId: string, nameOrId: string): string {
  if (nameOrId.startsWith(`preset:${userId}:`)) {
    return nameOrId;
  }
  const slug =
    nameOrId
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'design';
  return `preset:${userId}:${slug}`;
}

export function normalizeProjectDefaults(raw: DroneProject): DroneProject {
  const cells =
    raw.environment?.batteryCellCount ?? raw.environment?.batteryCellsS ?? 3;
  return {
    ...raw,
    armMaterial: raw.armMaterial ?? 'carbon_fiber',
    propellerMaterial: raw.propellerMaterial ?? 'glass_filled_nylon',
    environment: {
      ...raw.environment,
      batteryCapacityMah: raw.environment?.batteryCapacityMah ?? 2200,
      batteryCellCount: cells,
      batteryCellsS: raw.environment?.batteryCellsS ?? cells,
    },
    components: (raw.components ?? []).map((c) =>
      c.category === 'motor'
        ? {
            ...c,
            propellerAttached: c.propellerAttached ?? true,
            mountType: c.mountType ?? 'bullet_adapter',
            shaftDiameterMm: c.shaftDiameterMm ?? 5.0,
          }
        : c
    ),
  };
}
export function buildCloudWorkspaceId(userId: string): string {
  return `workspace:${userId}`;
}

export interface CloudWorkspaceSnapshot {
  snapshot: DroneProject;
  updatedAt: string;
}

export interface PartitionedCloudRows {
  manualIterations: DesignIteration[];
  cloudPresets: DroneProject[];
  latestWorkspace: CloudWorkspaceSnapshot | null;
}

export function partitionCloudIterations(
  rows: Array<Record<string, unknown>>
): PartitionedCloudRows {
  const manualIterations: DesignIteration[] = [];
  const cloudPresets: DroneProject[] = [];
  let latestWorkspace: CloudWorkspaceSnapshot | null = null;

  for (const row of rows) {
    const id = String(row.id ?? '');
    const versionTag = String(row.version_tag ?? 'v1.0');
    const snapshot = row.snapshot as DroneProject | undefined;
    if (!id || !snapshot || typeof snapshot !== 'object') continue;

    if (versionTag === 'WORKSPACE') {
      const updatedAt = toIsoStringSafe(
        typeof row.created_at === 'string' ? row.created_at : undefined
      );
      if (!latestWorkspace || updatedAt >= latestWorkspace.updatedAt) {
        latestWorkspace = { snapshot: normalizeProjectDefaults(snapshot), updatedAt };
      }
    } else if (versionTag === 'PROJECT') {
      const normalized = normalizeProjectDefaults(snapshot);
      cloudPresets.push({
        ...normalized,
        id,
        name: String(row.title ?? normalized.name ?? 'Saved Preset'),
        presetId: 'custom',
      });
    } else {
      const metrics = row.metrics as IterationMetrics | undefined;
      if (!metrics || typeof metrics !== 'object') continue;
      manualIterations.push({
        id,
        projectId: String(row.project_id ?? snapshot.id ?? ''),
        versionTag,
        title: String(row.title ?? versionTag),
        notes: typeof row.notes === 'string' ? row.notes : '',
        parentIterationId:
          typeof row.parent_iteration_id === 'string'
            ? row.parent_iteration_id
            : null,
        createdAt: toIsoStringSafe(
          typeof row.created_at === 'string' ? row.created_at : undefined
        ),
        snapshot: normalizeProjectDefaults(snapshot),
        metrics,
      });
    }
  }

  return { manualIterations, cloudPresets, latestWorkspace };
}
