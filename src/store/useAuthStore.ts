import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { ProFeatureKey } from '../engine/entitlements';
import { isCloudConfigured, supabase } from '../lib/supabase';
import { useIterationsStore } from './useIterationsStore';
import {
  cancelPendingWorkspaceSync,
  useProjectStore,
} from './useProjectStore';
import { useReviewsStore } from './useReviewsStore';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface AuthStoreState {
  user: User | null;
  session: Session | null;
  isPro: boolean;
  authLoading: boolean;
  syncStatus: SyncStatus;
  syncErrorMessage: string | null;
  upgradeModalOpen: boolean;
  upgradeModalFeature: ProFeatureKey | null;
  returnRouteAfterLogin: '/' | '/studio';

  initAuth: () => Promise<void>;
  signInWithEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<{ ok: boolean; error?: string; needsEmailConfirm?: boolean }>;
  signInWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshEntitlement: () => Promise<void>;
  setSyncStatus: (status: SyncStatus, errorMessage?: string | null) => void;
  openUpgradeModal: (feature?: ProFeatureKey) => void;
  closeUpgradeModal: () => void;
  setReturnRouteAfterLogin: (route: '/' | '/studio') => void;
}

let authInitialized = false;
let activeSyncUserId: string | null = null;

async function fetchIsProForUser(userId: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data, error } = await supabase
      .from('user_entitlements')
      .select('is_pro')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) {
      console.error('[AeroGrid Sync] user_entitlements:', error);
      return false;
    }
    if (!data) return false;
    return Boolean((data as { is_pro?: unknown }).is_pro);
  } catch (err) {
    console.error('[AeroGrid Sync] user_entitlements exception:', err);
    return false;
  }
}

async function activateUserWorkspace(userId: string): Promise<void> {
  const scope = `user:${userId}`;
  if (activeSyncUserId !== userId) {
    activeSyncUserId = userId;
    useProjectStore.getState().switchStorageScope(scope);
    useIterationsStore.getState().switchStorageScope(scope);
  }
  await useIterationsStore.getState().syncWithCloud(userId);
  await useReviewsStore.getState().fetchCloudReviews();
}

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  user: null,
  session: null,
  isPro: false,
  authLoading: isCloudConfigured,
  syncStatus: isCloudConfigured ? 'idle' : 'offline',
  syncErrorMessage: null,
  upgradeModalOpen: false,
  upgradeModalFeature: null,
  returnRouteAfterLogin: '/',

  setSyncStatus: (status, errorMessage = null) =>
    set({ syncStatus: status, syncErrorMessage: errorMessage }),

  openUpgradeModal: (feature) =>
    set({
      upgradeModalOpen: true,
      upgradeModalFeature: feature ?? null,
    }),

  closeUpgradeModal: () =>
    set({
      upgradeModalOpen: false,
      upgradeModalFeature: null,
    }),

  setReturnRouteAfterLogin: (route) => set({ returnRouteAfterLogin: route }),

  initAuth: async () => {
    if (authInitialized) return;
    authInitialized = true;

    if (!supabase || !isCloudConfigured) {
      set({ authLoading: false, syncStatus: 'offline', syncErrorMessage: null });
      return;
    }

    // Fetch public cloud reviews even for guests
    void useReviewsStore.getState().fetchCloudReviews();

    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        console.error('[AeroGrid Sync] getSession:', error);
      }
      const session = data.session ?? null;
      const user = session?.user ?? null;

      if (user) {
        const isPro = await fetchIsProForUser(user.id);
        set({
          session,
          user,
          isPro,
          syncStatus: 'syncing',
          syncErrorMessage: null,
        });
        await activateUserWorkspace(user.id);
        set({ authLoading: false });
      } else {
        set({
          session: null,
          user: null,
          isPro: false,
          authLoading: false,
          syncStatus: 'idle',
          syncErrorMessage: null,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Auth initialization failed';
      console.error('[AeroGrid Sync] initAuth:', err);
      set({ authLoading: false, syncStatus: 'error', syncErrorMessage: msg });
    }

    supabase.auth.onAuthStateChange((event, nextSession) => {
      const nextUser = nextSession?.user ?? null;

      // Never wipe/reset to guest while initial session hydration is still running
      if (event === 'INITIAL_SESSION' && get().authLoading) {
        return;
      }

      if (!nextUser) {
        if (event !== 'SIGNED_OUT' && get().authLoading) {
          return;
        }
        activeSyncUserId = null;
        cancelPendingWorkspaceSync();
        useProjectStore.getState().switchStorageScope('guest');
        useIterationsStore.getState().switchStorageScope('guest');
        set({
          session: null,
          user: null,
          isPro: false,
          authLoading: false,
          syncStatus: isCloudConfigured ? 'idle' : 'offline',
          syncErrorMessage: null,
        });
        return;
      }

      set({
        session: nextSession,
        user: nextUser,
        authLoading: false,
        syncStatus: 'syncing',
        syncErrorMessage: null,
      });

      void (async () => {
        const isPro = await fetchIsProForUser(nextUser.id);
        set({ isPro });
        await activateUserWorkspace(nextUser.id);
      })();
    });
  },

  signInWithEmail: async (email, password) => {
    if (!supabase) {
      return {
        ok: false,
        error: 'Cloud authentication is not configured (LOCAL-ONLY mode).',
      };
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    const user = data.user ?? data.session?.user ?? null;
    if (user) {
      const isPro = await fetchIsProForUser(user.id);
      set({
        session: data.session ?? null,
        user,
        isPro,
      });
      await activateUserWorkspace(user.id);
    }
    return { ok: true };
  },

  signUpWithEmail: async (email, password, fullName) => {
    if (!supabase) {
      return {
        ok: false,
        error: 'Cloud authentication is not configured (LOCAL-ONLY mode).',
      };
    }
    const trimmedName = fullName.trim();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: trimmedName,
          name: trimmedName,
        },
      },
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    const hasSession = Boolean(data.session);
    if (data.user && hasSession) {
      set({
        session: data.session ?? null,
        user: data.user,
        isPro: false,
      });
      await activateUserWorkspace(data.user.id);
    }
    return {
      ok: true,
      needsEmailConfirm: !hasSession,
    };
  },

  signInWithGoogle: async () => {
    if (!supabase) {
      return {
        ok: false,
        error: 'Cloud authentication is not configured (LOCAL-ONLY mode).',
      };
    }
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: redirectTo ? { redirectTo } : undefined,
    });
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  },

  signOut: async () => {
    activeSyncUserId = null;
    cancelPendingWorkspaceSync();
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // Ignore network errors on sign out
      }
    }
    useProjectStore.getState().switchStorageScope('guest');
    useIterationsStore.getState().switchStorageScope('guest');
    set({
      user: null,
      session: null,
      isPro: false,
      authLoading: false,
      syncStatus: isCloudConfigured ? 'idle' : 'offline',
      syncErrorMessage: null,
    });
  },

  refreshEntitlement: async () => {
    const user = get().user;
    if (!user || !supabase) return;
    const isPro = await fetchIsProForUser(user.id);
    set({ isPro });
  },
}));
