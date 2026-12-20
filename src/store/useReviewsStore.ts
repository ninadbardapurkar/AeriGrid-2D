import { create } from 'zustand';
import {
  BuilderReview,
  ReviewDroneClass,
  ReviewInput,
  ReviewRating,
  ReviewValidationResult,
  validateReviewInput,
} from '../engine/reviews';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';

export const REVIEWS_STORAGE_KEY = 'aerogrid_reviews_v1';
export const REVIEWS_LOCAL_IDS_KEY = 'aerogrid_reviews_local_ids_v1';
export const REVIEWS_VOTED_IDS_KEY = 'aerogrid_reviews_voted_ids_v1';

export interface ReviewsStoreState {
  reviews: BuilderReview[];
  localReviewIds: string[];
  votedReviewIds: string[];
  storageWarning: string | null;

  submitReview: (input: ReviewInput) => ReviewValidationResult;
  deleteLocalReview: (id: string) => void;
  toggleHelpful: (id: string) => void;
  clearStorageWarning: () => void;
  fetchCloudReviews: () => Promise<void>;
}

function isValidReview(item: unknown): item is BuilderReview {
  if (!item || typeof item !== 'object') return false;
  const r = item as Partial<BuilderReview>;
  return (
    typeof r.id === 'string' &&
    typeof r.authorName === 'string' &&
    typeof r.role === 'string' &&
    typeof r.droneClass === 'string' &&
    typeof r.rating === 'number' &&
    r.rating >= 1 &&
    r.rating <= 5 &&
    typeof r.comment === 'string' &&
    typeof r.helpfulCount === 'number' &&
    typeof r.createdAt === 'string'
  );
}

function loadJsonArray<T>(key: string, guard: (x: unknown) => x is T): T[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(guard);
      }
    }
  } catch {
    // Ignore storage/parse errors
  }
  return [];
}

function saveJsonKey(key: string, value: unknown): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
    return null;
  } catch {
    return 'LOCAL STORAGE QUOTA EXCEEDED — REVIEW KEPT IN MEMORY ONLY.';
  }
}

function generateReviewId(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `rev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const useReviewsStore = create<ReviewsStoreState>((set, get) => ({
  reviews: loadJsonArray(REVIEWS_STORAGE_KEY, isValidReview),
  localReviewIds: loadJsonArray(
    REVIEWS_LOCAL_IDS_KEY,
    (x): x is string => typeof x === 'string'
  ),
  votedReviewIds: loadJsonArray(
    REVIEWS_VOTED_IDS_KEY,
    (x): x is string => typeof x === 'string'
  ),
  storageWarning: null,

  clearStorageWarning: () => set({ storageWarning: null }),

  submitReview: (input) => {
    const validation = validateReviewInput(input);
    if (!validation.valid || !validation.sanitized) {
      return validation;
    }

    const { sanitized } = validation;
    const user = useAuthStore.getState().user;
    const isCloudUser = Boolean(supabase && user);
    const newReview: BuilderReview = {
      id: generateReviewId(),
      authorName: sanitized.authorName,
      role: sanitized.role,
      droneClass: sanitized.droneClass,
      rating: sanitized.rating,
      comment: sanitized.comment,
      helpfulCount: 0,
      verified: isCloudUser,
      createdAt: new Date().toISOString(),
    };

    const state = get();
    const nextReviews = [newReview, ...state.reviews];
    const nextLocalIds = [newReview.id, ...state.localReviewIds];

    const w1 = saveJsonKey(REVIEWS_STORAGE_KEY, nextReviews);
    const w2 = saveJsonKey(REVIEWS_LOCAL_IDS_KEY, nextLocalIds);

    set({
      reviews: nextReviews,
      localReviewIds: nextLocalIds,
      storageWarning: w1 ?? w2,
    });

    if (supabase && user) {
      void Promise.resolve(
        supabase.from('builder_reviews').insert({
          id: newReview.id,
          user_id: user.id,
          author_name: newReview.authorName,
          role: newReview.role,
          drone_class: newReview.droneClass,
          rating: newReview.rating,
          comment: newReview.comment,
          helpful_count: 0,
          verified: true,
          created_at: newReview.createdAt,
        })
      ).catch(() => {
        // Keep locally persisted copy if cloud insert fails
      });
    }

    return validation;
  },

  deleteLocalReview: (id) => {
    const state = get();
    if (!state.localReviewIds.includes(id)) return;

    const nextReviews = state.reviews.filter((r) => r.id !== id);
    const nextLocalIds = state.localReviewIds.filter((x) => x !== id);
    const nextVotedIds = state.votedReviewIds.filter((x) => x !== id);

    const w1 = saveJsonKey(REVIEWS_STORAGE_KEY, nextReviews);
    saveJsonKey(REVIEWS_LOCAL_IDS_KEY, nextLocalIds);
    saveJsonKey(REVIEWS_VOTED_IDS_KEY, nextVotedIds);

    set({
      reviews: nextReviews,
      localReviewIds: nextLocalIds,
      votedReviewIds: nextVotedIds,
      storageWarning: w1,
    });

    const user = useAuthStore.getState().user;
    if (supabase && user) {
      void Promise.resolve(
        supabase
          .from('builder_reviews')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id)
      ).catch(() => {
        // Ignore cloud delete error
      });
    }
  },

  toggleHelpful: (id) => {
    const state = get();
    const hasVoted = state.votedReviewIds.includes(id);
    const nextVotedIds = hasVoted
      ? state.votedReviewIds.filter((x) => x !== id)
      : [...state.votedReviewIds, id];

    let updatedHelpfulCount: number | null = null;
    const nextReviews = state.reviews.map((r) => {
      if (r.id !== id) return r;
      const nextCount = hasVoted
        ? Math.max(0, r.helpfulCount - 1)
        : r.helpfulCount + 1;
      updatedHelpfulCount = nextCount;
      return { ...r, helpfulCount: nextCount };
    });

    const w1 = saveJsonKey(REVIEWS_STORAGE_KEY, nextReviews);
    saveJsonKey(REVIEWS_VOTED_IDS_KEY, nextVotedIds);

    set({
      reviews: nextReviews,
      votedReviewIds: nextVotedIds,
      storageWarning: w1,
    });

    if (supabase && updatedHelpfulCount !== null) {
      void Promise.resolve(
        supabase
          .from('builder_reviews')
          .update({ helpful_count: updatedHelpfulCount })
          .eq('id', id)
      ).catch(() => {
        // Ignore network error
      });
    }
  },

  fetchCloudReviews: async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('builder_reviews')
        .select(
          'id, user_id, author_name, role, drone_class, rating, comment, helpful_count, verified, created_at'
        )
        .order('created_at', { ascending: false });

      if (error || !data) return;

      const currentUserId = useAuthStore.getState().user?.id ?? null;
      const ownIds = new Set(get().localReviewIds);

      const remoteReviews: BuilderReview[] = [];
      for (const row of data as Array<Record<string, unknown>>) {
        const id = String(row.id ?? '');
        if (!id) continue;
        if (currentUserId && row.user_id === currentUserId) {
          ownIds.add(id);
        }
        const rawRating = Number(row.rating ?? 5);
        const clampedRating = Math.max(1, Math.min(5, Math.round(rawRating))) as ReviewRating;
        remoteReviews.push({
          id,
          authorName: String(row.author_name ?? 'Builder'),
          role: String(row.role ?? 'UAV Builder'),
          droneClass: String(row.drone_class ?? 'CUSTOM') as ReviewDroneClass,
          rating: clampedRating,
          comment: String(row.comment ?? ''),
          helpfulCount: Number(row.helpful_count ?? 0),
          verified: Boolean(row.verified),
          createdAt: String(row.created_at ?? new Date().toISOString()),
        });
      }

      const byId = new Map<string, BuilderReview>();
      for (const r of get().reviews) byId.set(r.id, r);
      for (const r of remoteReviews) byId.set(r.id, r);

      const merged = [...byId.values()].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      const nextOwnIds = [...ownIds];
      saveJsonKey(REVIEWS_STORAGE_KEY, merged);
      saveJsonKey(REVIEWS_LOCAL_IDS_KEY, nextOwnIds);

      set({
        reviews: merged,
        localReviewIds: nextOwnIds,
      });
    } catch {
      // Fall back to local cache silently
    }
  },
}));
