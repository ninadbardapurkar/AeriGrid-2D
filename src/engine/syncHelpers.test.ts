import { describe, expect, it } from 'vitest';
import { createDesignIteration } from './iterations';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';
import {
  buildCloudPresetId,
  buildCloudWorkspaceId,
  getScopedStorageKeys,
  partitionCloudIterations,
  serializeDesignIterationRow,
} from './syncHelpers';
import { useAuthStore } from '../store/useAuthStore';
import { useIterationsStore } from '../store/useIterationsStore';
import { useProjectStore } from '../store/useProjectStore';

describe('syncHelpers & workspace isolation', () => {
  it('Test 1 (signOut workspace isolation): signOut() resets active workspace and clears user saved designs & iterations from Guest mode', async () => {
    const userScope = 'user:user-abc-123';
    useProjectStore.getState().switchStorageScope(userScope);
    useIterationsStore.getState().switchStorageScope(userScope);

    // Simulate user modifying workspace, saving a preset, and committing an iteration
    useProjectStore.getState().createNewDesign();
    useProjectStore.getState().saveProjectAsPreset('Secret User Quad');
    useIterationsStore.getState().commitIteration({
      title: 'User Private Snapshot',
      notes: 'Should not leak to guest',
    });

    expect(useProjectStore.getState().project.name).toBe('Secret User Quad');
    expect(useProjectStore.getState().savedPresets.length).toBe(1);
    expect(useIterationsStore.getState().iterations.length).toBe(1);

    // Sign out
    await useAuthStore.getState().signOut();

    expect(useProjectStore.getState().storageScope).toBe('guest');
    expect(useProjectStore.getState().project.name).not.toBe(
      'Secret User Quad'
    );
    expect(useProjectStore.getState().savedPresets).toEqual([]);
    expect(useIterationsStore.getState().iterations).toEqual([]);
  });

  it('Test 2 (design_iterations serialization): outputs ISO-8601 created_at and required user_id + project_id fields', () => {
    const project = createPresetProject('edhitha-y3-120');
    const analysis = analyzeProject(project);
    const iter = createDesignIteration({
      snapshot: project,
      analysis,
      versionTag: 'v1.0',
      title: 'Baseline',
    });

    const row = serializeDesignIterationRow(iter, 'user-xyz');
    expect(row.user_id).toBe('user-xyz');
    expect(row.project_id).toBe(project.id);
    expect(row.version_tag).toBe('v1.0');
    expect(row.title).toBe('Baseline');
    expect(row.notes).toBe('');
    expect(row.created_at).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
    );

    const keysGuest = getScopedStorageKeys('guest');
    const keysUser = getScopedStorageKeys('user:u1');
    expect(keysGuest.projectKey).not.toBe(keysUser.projectKey);
    expect(buildCloudPresetId('u1', 'My Y3 Frame')).toBe('preset:u1:my-y3-frame');
  });

  it('Test 3 (partitionCloudIterations): separates version_tag PROJECT rows from manual version commits', () => {
    const project = createPresetProject('quad-x-450');
    const analysis = analyzeProject(project);
    const manual = createDesignIteration({
      snapshot: project,
      analysis,
      versionTag: 'v1.0',
      title: 'Manual Commit',
    });

    const { manualIterations, cloudPresets } = partitionCloudIterations([
      {
        id: 'preset:u1:my-quad',
        user_id: 'u1',
        project_id: 'preset:u1:my-quad',
        version_tag: 'PROJECT',
        title: 'My Cloud Quad',
        notes: 'Saved Project Preset',
        parent_iteration_id: null,
        snapshot: project,
        metrics: manual.metrics,
        created_at: '2026-12-20T12:00:00.000Z',
      },
      {
        id: manual.id,
        user_id: 'u1',
        project_id: manual.projectId,
        version_tag: manual.versionTag,
        title: manual.title,
        notes: manual.notes,
        parent_iteration_id: null,
        snapshot: manual.snapshot,
        metrics: manual.metrics,
        created_at: manual.createdAt,
      },
    ]);

    expect(cloudPresets).toHaveLength(1);
    expect(cloudPresets[0].id).toBe('preset:u1:my-quad');
    expect(cloudPresets[0].name).toBe('My Cloud Quad');
    expect(manualIterations).toHaveLength(1);
    expect(manualIterations[0].versionTag).toBe('v1.0');
  });

  it('Test 4 (tab reopen / WORKSPACE recovery): partitionCloudIterations extracts WORKSPACE and hydrateCloudWorkspace restores signed-in user design without wiping on reload', () => {
    const userId = 'user-reload-1';
    const scope = `user:${userId}`;
    useProjectStore.getState().switchStorageScope(scope);
    useIterationsStore.getState().switchStorageScope(scope);

    const editedProject = createPresetProject('quad-x-450');
    editedProject.name = 'Persisted Cloud Quad';
    const analysis = analyzeProject(editedProject);
    const iter = createDesignIteration({
      snapshot: editedProject,
      analysis,
      versionTag: 'WORKSPACE',
      title: editedProject.name,
    });

    const { manualIterations, cloudPresets, latestWorkspace } =
      partitionCloudIterations([
        {
          id: buildCloudWorkspaceId(userId),
          user_id: userId,
          project_id: editedProject.id,
          version_tag: 'WORKSPACE',
          title: editedProject.name,
          notes: 'Active Workspace',
          parent_iteration_id: null,
          snapshot: editedProject,
          metrics: iter.metrics,
          created_at: '2026-12-21T12:00:00.000Z',
        },
      ]);

    expect(manualIterations).toHaveLength(0);
    expect(cloudPresets).toHaveLength(0);
    expect(latestWorkspace).not.toBeNull();
    expect(latestWorkspace!.snapshot.name).toBe('Persisted Cloud Quad');

    // Hydrate into user workspace (simulating tab reopen with valid session)
    useProjectStore.getState().hydrateCloudWorkspace(latestWorkspace);
    expect(useProjectStore.getState().project.name).toBe('Persisted Cloud Quad');
    expect(useProjectStore.getState().storageScope).toBe(scope);
  });

  it('Test 5 (hydration guard): newer local offline draft is preserved over older cloud WORKSPACE', () => {
    const userId = 'user-offline-1';
    const scope = `user:${userId}`;
    useProjectStore.getState().switchStorageScope(scope);
    useProjectStore.getState().createNewDesign();
    // Local edit stamps current ISO timestamp (> 2020)
    useProjectStore.getState().saveProjectAsPreset('Newer Local Draft');

    const olderCloudProject = createPresetProject('tricopter-y3-120');
    olderCloudProject.name = 'Older Cloud Snapshot';

    useProjectStore.getState().hydrateCloudWorkspace({
      snapshot: olderCloudProject,
      updatedAt: '2020-01-01T00:00:00.000Z',
    });

    expect(useProjectStore.getState().project.name).toBe('Newer Local Draft');
  });

  it('Test 6 (legacy row defaults): partitionCloudIterations safely defaults missing armMaterial, propellerMaterial, mountType, and battery fields', () => {
    const legacyProject = createPresetProject('edhitha-y3-120');
    delete legacyProject.armMaterial;
    delete legacyProject.propellerMaterial;
    delete legacyProject.environment.batteryCapacityMah;
    delete legacyProject.environment.batteryCellCount;

    const { latestWorkspace } = partitionCloudIterations([
      {
        id: 'workspace:legacy-user',
        user_id: 'legacy-user',
        project_id: legacyProject.id,
        version_tag: 'WORKSPACE',
        title: legacyProject.name,
        notes: 'Legacy',
        parent_iteration_id: null,
        snapshot: legacyProject,
        created_at: '2026-12-21T12:00:00.000Z',
      },
    ]);

    expect(latestWorkspace).not.toBeNull();
    expect(latestWorkspace!.snapshot.armMaterial).toBe('carbon_fiber');
    expect(latestWorkspace!.snapshot.propellerMaterial).toBe('glass_filled_nylon');
    expect(latestWorkspace!.snapshot.environment.batteryCapacityMah).toBe(2200);
    expect(latestWorkspace!.snapshot.environment.batteryCellCount).toBe(3);
    const motor = latestWorkspace!.snapshot.components.find((c) => c.category === 'motor')!;
    expect(motor.propellerAttached).toBe(true);
    expect(motor.mountType).toBe('bullet_adapter');
    expect(motor.shaftDiameterMm).toBe(5.0);
  });
});
