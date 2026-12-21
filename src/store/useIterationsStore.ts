import { create } from 'zustand';
import {
  cloneProjectState,
  createDesignIteration,
  suggestNextVersionTag,
} from '../engine/iterations';
import {
  getScopedStorageKeys,
  partitionCloudIterations,
  serializeDesignIterationRow,
} from '../engine/syncHelpers';
import { DesignIteration } from '../engine/types';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';
import { useProjectStore } from './useProjectStore';

export const ITERATIONS_STORAGE_KEY = 'aerogrid_iterations_v1';
let activeIterationsScope = 'guest';

export interface CommitIterationInput {
  title: string;
  notes?: string;
  bump?: 'minor' | 'major';
}

export interface IterationsStoreState {
  iterations: DesignIteration[];
  activeParentIterationId: string | null;
  drawerOpen: boolean;
  storageWarning: string | null;

  switchStorageScope: (scope: string) => void;
  setDrawerOpen: (open: boolean) => void;
  toggleDrawer: () => void;
  clearStorageWarning: () => void;
  commitIteration: (input: CommitIterationInput) => DesignIteration;
  restoreIteration: (id: string) => boolean;
  deleteIteration: (id: string) => void;
  exportIterationsJson: () => string;
  importIterationsJson: (
    fileOrJson: File | string
  ) => Promise<{ ok: boolean; count?: number; error?: string }>;
  syncWithCloud: (userId: string) => Promise<void>;
}

function isValidIteration(item: unknown): item is DesignIteration {
  if (!item || typeof item !== 'object') return false;
  const d = item as Partial<DesignIteration>;
  if (
    typeof d.id !== 'string' ||
    typeof d.projectId !== 'string' ||
    typeof d.versionTag !== 'string' ||
    typeof d.title !== 'string' ||
    typeof d.createdAt !== 'string'
  ) {
    return false;
  }
  if (!d.snapshot || typeof d.snapshot !== 'object') return false;
  if (!d.metrics || typeof d.metrics !== 'object') return false;
  if (typeof d.metrics.auwG !== 'number' || typeof d.metrics.twRatio !== 'number') {
    return false;
  }
  return true;
}

function loadIterationsFromStorage(scope = activeIterationsScope): DesignIteration[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { iterationsKey } = getScopedStorageKeys(scope);
      const raw = window.localStorage.getItem(iterationsKey);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is DesignIteration =>
            isValidIteration(item) && item.versionTag !== 'PROJECT'
        );
      }
    }
  } catch {
    // Ignore storage/parse errors and start with empty history
  }
  return [];
}

function saveIterationsToStorage(
  iterations: DesignIteration[],
  scope = activeIterationsScope
): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const { iterationsKey } = getScopedStorageKeys(scope);
      window.localStorage.setItem(iterationsKey, JSON.stringify(iterations));
    }
    return null;
  } catch {
    return 'STORAGE QUOTA EXCEEDED — SNAPSHOT KEPT IN MEMORY ONLY. EXPORT HISTORY JSON TO BACK UP.';
  }
}

export const useIterationsStore = create<IterationsStoreState>((set, get) => ({
  iterations: loadIterationsFromStorage('guest'),
  activeParentIterationId: null,
  drawerOpen: false,
  storageWarning: null,

  switchStorageScope: (scope) => {
    activeIterationsScope = scope;
    const nextIterations = loadIterationsFromStorage(scope);
    set({
      iterations: nextIterations,
      activeParentIterationId: null,
      storageWarning: null,
    });
  },

  setDrawerOpen: (open) => set({ drawerOpen: open }),

  toggleDrawer: () => set((state) => ({ drawerOpen: !state.drawerOpen })),

  clearStorageWarning: () => set({ storageWarning: null }),

  commitIteration: ({ title, notes = '', bump = 'minor' }) => {
    const state = get();
    const { project, analysis } = useProjectStore.getState();
    const versionTag = suggestNextVersionTag(state.iterations, bump);

    const newIteration = createDesignIteration({
      snapshot: project,
      analysis,
      versionTag,
      title,
      notes,
      parentIterationId: state.activeParentIterationId,
    });

    const nextIterations = [...state.iterations, newIteration];
    const warning = saveIterationsToStorage(nextIterations);

    set({
      iterations: nextIterations,
      activeParentIterationId: newIteration.id,
      storageWarning: warning,
    });

    const user = useAuthStore.getState().user;
    if (supabase && user) {
      useAuthStore.getState().setSyncStatus('syncing');
      const row = serializeDesignIterationRow(newIteration, user.id);
      void Promise.resolve(
        supabase.from('design_iterations').upsert(row, { onConflict: 'id' })
      )
        .then(({ error }) => {
          if (error) {
            console.error('[AeroGrid Sync] commitIteration:', error);
            useAuthStore.getState().setSyncStatus('error', error.message);
          } else {
            useAuthStore.getState().setSyncStatus('synced', null);
          }
        })
        .catch((err) => {
          console.error('[AeroGrid Sync] commitIteration exception:', err);
          useAuthStore
            .getState()
            .setSyncStatus(
              'error',
              err instanceof Error ? err.message : 'Failed to sync iteration'
            );
        });
    }

    return newIteration;
  },

  restoreIteration: (id) => {
    const state = get();
    const target = state.iterations.find((iter) => iter.id === id);
    if (!target) return false;

    const clonedSnapshot = cloneProjectState(target.snapshot);
    useProjectStore.getState().restoreSnapshot(clonedSnapshot);

    set({
      activeParentIterationId: target.id,
    });

    return true;
  },

  deleteIteration: (id) => {
    const state = get();
    const nextIterations = state.iterations.filter((iter) => iter.id !== id);
    const warning = saveIterationsToStorage(nextIterations);

    set({
      iterations: nextIterations,
      activeParentIterationId:
        state.activeParentIterationId === id ? null : state.activeParentIterationId,
      storageWarning: warning,
    });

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
            console.error('[AeroGrid Sync] deleteIteration:', error);
            useAuthStore.getState().setSyncStatus('error', error.message);
          } else {
            useAuthStore.getState().setSyncStatus('synced', null);
          }
        })
        .catch((err) => {
          console.error('[AeroGrid Sync] deleteIteration exception:', err);
          useAuthStore
            .getState()
            .setSyncStatus(
              'error',
              err instanceof Error ? err.message : 'Failed to delete iteration'
            );
        });
    }
  },

  exportIterationsJson: () => {
    const bundle = {
      schema: 'aerogrid-iterations-v1',
      exportedAt: new Date().toISOString(),
      iterations: get().iterations,
    };
    return JSON.stringify(bundle, null, 2);
  },

  importIterationsJson: async (fileOrJson) => {
    try {
      const rawText =
        typeof fileOrJson === 'string' ? fileOrJson : await fileOrJson.text();
      const parsed: unknown = JSON.parse(rawText);

      let incomingRaw: unknown[] = [];
      if (Array.isArray(parsed)) {
        incomingRaw = parsed;
      } else if (
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { iterations?: unknown }).iterations)
      ) {
        incomingRaw = (parsed as { iterations: unknown[] }).iterations;
      } else {
        return {
          ok: false,
          error: 'Invalid AeroGrid iterations bundle schema.',
        };
      }

      const validIncoming = incomingRaw
        .filter(isValidIteration)
        .map((iter) => cloneProjectState(iter));

      if (validIncoming.length === 0) {
        return {
          ok: false,
          error: 'No valid design iterations found in JSON.',
        };
      }

      const existing = get().iterations;
      const byId = new Map<string, DesignIteration>();
      for (const item of existing) byId.set(item.id, item);
      for (const item of validIncoming) byId.set(item.id, item);

      const merged = [...byId.values()].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      );

      const warning = saveIterationsToStorage(merged);
      set({
        iterations: merged,
        storageWarning: warning,
      });

      return { ok: true, count: validIncoming.length };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Failed to parse iterations JSON.',
      };
    }
  },

  syncWithCloud: async (userId) => {
    if (!supabase) return;
    useAuthStore.getState().setSyncStatus('syncing', null);
    try {
      const localRows = get().iterations;
      if (localRows.length > 0) {
        const payload = localRows.map((iter) =>
          serializeDesignIterationRow(iter, userId)
        );
        const { error: upsertErr } = await supabase
          .from('design_iterations')
          .upsert(payload, { onConflict: 'id' });
        if (upsertErr) {
          console.error('[AeroGrid Sync] upsert local iterations:', upsertErr);
          useAuthStore.getState().setSyncStatus('error', upsertErr.message);
          return;
        }
      }

      const { data, error: fetchErr } = await supabase
        .from('design_iterations')
        .select(
          'id, project_id, version_tag, title, notes, parent_iteration_id, snapshot, metrics, created_at'
        )
        .eq('user_id', userId)
        .order('created_at', { ascending: true });

      if (fetchErr) {
        console.error('[AeroGrid Sync] fetch design_iterations:', fetchErr);
        useAuthStore.getState().setSyncStatus('error', fetchErr.message);
        return;
      }

      const { manualIterations, cloudPresets, latestWorkspace } =
        partitionCloudIterations(
          (data ?? []) as Array<Record<string, unknown>>
        );

      useProjectStore.getState().hydrateCloudPresets(cloudPresets);
      useProjectStore.getState().hydrateCloudWorkspace(latestWorkspace);

      const byId = new Map<string, DesignIteration>();
      for (const item of localRows) {
        if (item.versionTag !== 'PROJECT') byId.set(item.id, item);
      }
      for (const item of manualIterations) {
        if (isValidIteration(item)) byId.set(item.id, item);
      }

      const merged = [...byId.values()].sort((a, b) =>
        a.createdAt.localeCompare(b.createdAt)
      );
      const warning = saveIterationsToStorage(merged);
      set({
        iterations: merged,
        storageWarning: warning,
      });
      useAuthStore.getState().setSyncStatus('synced', null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unexpected cloud sync error';
      console.error('[AeroGrid Sync] syncWithCloud exception:', err);
      useAuthStore.getState().setSyncStatus('error', msg);
    }
  },
}));
