import { describe, expect, it } from 'vitest';
import { createDesignIteration } from './iterations';
import { analyzeProject } from './physics';
import { createPresetProject } from './presets';
import {
  buildCloudPresetId,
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
});
