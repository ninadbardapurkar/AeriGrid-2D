import React, { useMemo, useState } from 'react';
import {
  computeReviewStats,
  filterAndSortReviews,
  ReviewDroneClass,
  ReviewRating,
  ReviewValidationResult,
} from '../engine/reviews';
import { useReviewsStore } from '../store/useReviewsStore';

const DRONE_CLASSES: ReviewDroneClass[] = [
  'Y3 TRI',
  'QUAD-X',
  'HEXA',
  'OCTA',
  'CUSTOM',
];

const FILTER_OPTIONS: Array<'ALL' | ReviewDroneClass> = [
  'ALL',
  ...DRONE_CLASSES,
];

function renderStars(rating: number): string {
  const rounded = Math.max(0, Math.min(5, Math.round(rating)));
  return '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
}

function formatReviewDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toISOString().slice(0, 10);
  } catch {
    return iso;
  }
}

export const ReviewsSection: React.FC = () => {
  const reviews = useReviewsStore((s) => s.reviews);
  const localReviewIds = useReviewsStore((s) => s.localReviewIds);
  const votedReviewIds = useReviewsStore((s) => s.votedReviewIds);
  const storageWarning = useReviewsStore((s) => s.storageWarning);
  const submitReview = useReviewsStore((s) => s.submitReview);
  const deleteLocalReview = useReviewsStore((s) => s.deleteLocalReview);
  const toggleHelpful = useReviewsStore((s) => s.toggleHelpful);
  const clearStorageWarning = useReviewsStore((s) => s.clearStorageWarning);

  const [filterClass, setFilterClass] = useState<'ALL' | ReviewDroneClass>('ALL');
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'helpful'>('newest');
  const [composerOpen, setComposerOpen] = useState(false);

  const [authorName, setAuthorName] = useState('');
  const [role, setRole] = useState('');
  const [droneClass, setDroneClass] = useState<ReviewDroneClass>('Y3 TRI');
  const [rating, setRating] = useState<ReviewRating>(5);
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<ReviewValidationResult['errors']>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stats = useMemo(() => computeReviewStats(reviews), [reviews]);
  const visibleReviews = useMemo(
    () =>
      filterAndSortReviews(reviews, {
        droneClass: filterClass,
        sortBy,
      }),
    [reviews, filterClass, sortBy]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = submitReview({
      authorName,
      role,
      droneClass,
      rating,
      comment,
    });
    if (!res.valid) {
      setErrors(res.errors);
      return;
    }
    setErrors({});
    setAuthorName('');
    setRole('');
    setComment('');
    setRating(5);
    setComposerOpen(false);
  };

  return (
    <section
      id="customer-reviews"
      aria-label="Builder Reviews"
      className="border-b border-[#E5E5E5] bg-white"
    >
      {/* Storage Warning Banner */}
      {storageWarning && (
        <div
          role="alert"
          className="border-b border-black bg-[#F5F5F5] px-5 py-2 flex items-center justify-between gap-2 dashboard-mono text-[11px]"
        >
          <span>{storageWarning}</span>
          <button
            type="button"
            onClick={clearStorageWarning}
            className="border border-black px-1.5 font-bold hover:bg-black hover:text-white"
          >
            ×
          </button>
        </div>
      )}

      {/* Top Summary Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#E5E5E5]">
        {/* Left 4-col Score & Histogram */}
        <div className="lg:col-span-4 p-5 border-b lg:border-b-0 lg:border-r border-[#E5E5E5] space-y-3">
          <div className="dashboard-mono text-xs font-bold uppercase tracking-wider">
            05 // BUILDER REVIEWS
          </div>

          <div className="flex items-baseline gap-3">
            <span className="dashboard-display text-3xl font-bold tabular-nums">
              {stats.count === 0 ? '0.0' : stats.averageRating.toFixed(1)}
            </span>
            <span className="dashboard-mono text-xs text-[#666666]">
              / 5.0
            </span>
            <span
              className="dashboard-mono text-sm tracking-widest ml-auto"
              aria-label={`Average rating ${stats.averageRating} out of 5`}
            >
              {renderStars(stats.averageRating)}
            </span>
          </div>

          <div className="dashboard-mono text-[11px] text-[#666666]">
            {stats.count === 0
              ? '0 FIELD REPORTS'
              : `${stats.count} FIELD REPORT${stats.count === 1 ? '' : 'S'}`}
          </div>

          {/* 5★ -> 1★ Monochrome Bar Histogram */}
          <div className="space-y-1 pt-1 dashboard-mono text-[10px] tabular-nums">
            {([5, 4, 3, 2, 1] as ReviewRating[]).map((star) => {
              const count = stats.distribution[star];
              const pct = stats.count > 0 ? (count / stats.count) * 100 : 0;
              return (
                <div key={star} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 font-bold">{star}★</span>
                  <div className="flex-1 h-2 border border-[#E5E5E5] bg-white">
                    <div
                      className="h-full bg-black"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-5 text-right text-[#666666]">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 8-col Filter, Sort & Write Trigger */}
        <div className="lg:col-span-8 p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTER_OPTIONS.map((opt) => {
                const active = filterClass === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFilterClass(opt)}
                    className={`dashboard-mono border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      active
                        ? 'border-black bg-black text-white'
                        : 'border-[#E5E5E5] bg-white text-black hover:border-black'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className={`dashboard-mono border border-black px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-wider ${
                composerOpen
                  ? 'bg-white text-black hover:bg-[#F5F5F5]'
                  : 'bg-black text-white hover:bg-white hover:text-black'
              }`}
            >
              {composerOpen ? '[ × CANCEL REVIEW ]' : '[ + WRITE A REVIEW ]'}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5E5] pt-3">
            <span className="dashboard-mono text-[10px] uppercase tracking-wider text-[#666666]">
              SHOWING {visibleReviews.length} OF {reviews.length} REPORT(S)
            </span>

            <div className="flex items-center gap-1.5 dashboard-mono text-[10px]">
              <span className="text-[#666666] uppercase">SORT:</span>
              <div className="flex border border-black divide-x divide-black">
                {(['newest', 'highest', 'helpful'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSortBy(mode)}
                    className={`px-2 py-0.5 font-bold uppercase ${
                      sortBy === mode
                        ? 'bg-black text-white'
                        : 'bg-white text-black hover:bg-[#F5F5F5]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Review Composer */}
      {composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="border-b border-[#E5E5E5] bg-[#F5F5F5]/60 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="dashboard-mono block text-[10px] font-bold uppercase tracking-wider">
                NAME *
              </span>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="Builder name"
                className="w-full border border-black bg-white px-2.5 py-1.5 dashboard-mono text-xs text-black focus:outline-none"
              />
              {errors.authorName && (
                <span className="dashboard-mono block text-[10px] font-bold">
                  ! {errors.authorName}
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="dashboard-mono block text-[10px] font-bold uppercase tracking-wider">
                ROLE / TEAM *
              </span>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. UAV Club · Avionics"
                className="w-full border border-black bg-white px-2.5 py-1.5 dashboard-mono text-xs text-black focus:outline-none"
              />
              {errors.role && (
                <span className="dashboard-mono block text-[10px] font-bold">
                  ! {errors.role}
                </span>
              )}
            </label>

            <label className="block space-y-1">
              <span className="dashboard-mono block text-[10px] font-bold uppercase tracking-wider">
                DRONE CLASS
              </span>
              <select
                value={droneClass}
                onChange={(e) =>
                  setDroneClass(e.target.value as ReviewDroneClass)
                }
                className="w-full border border-black bg-white px-2.5 py-1.5 dashboard-mono text-xs text-black focus:outline-none"
              >
                {DRONE_CLASSES.map((dc) => (
                  <option key={dc} value={dc}>
                    {dc}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1">
            <span className="dashboard-mono block text-[10px] font-bold uppercase tracking-wider">
              RATING *
            </span>
            <div
              role="radiogroup"
              aria-label="Rating out of 5 stars"
              className="inline-flex border border-black divide-x divide-black bg-white"
            >
              {([1, 2, 3, 4, 5] as ReviewRating[]).map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  onClick={() => setRating(star)}
                  className={`dashboard-mono px-3 py-1 text-xs font-bold ${
                    rating === star
                      ? 'bg-black text-white'
                      : 'bg-white text-black hover:bg-[#F5F5F5]'
                  }`}
                >
                  {star}★
                </button>
              ))}
            </div>
            {errors.rating && (
              <span className="dashboard-mono block text-[10px] font-bold">
                ! {errors.rating}
              </span>
            )}
          </div>

          <label className="block space-y-1">
            <span className="dashboard-mono flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
              <span>FIELD REPORT *</span>
              <span className="text-[#666666]">{comment.length} / 500</span>
            </span>
            <textarea
              rows={3}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share frame stiffness, COM balance, DXF fitment, or ArduPilot tuning feedback..."
              className="w-full border border-black bg-white p-2.5 dashboard-mono text-xs text-black focus:outline-none"
            />
            {errors.comment && (
              <span className="dashboard-mono block text-[10px] font-bold">
                ! {errors.comment}
              </span>
            )}
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="dashboard-mono text-[10px] uppercase tracking-wider text-[#666666]">
              LOCAL TRIAL STORAGE · CLOUD VERIFIED REVIEWS SYNC IN SPRINT 2.3
            </span>
            <button
              type="submit"
              className="dashboard-mono border border-black bg-black px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
            >
              [ SUBMIT FIELD REPORT ]
            </button>
          </div>
        </form>
      )}

      {/* Reviews List / Honest Empty State */}
      <div className="p-6">
        {reviews.length === 0 ? (
          <div className="mx-auto max-w-md border border-black bg-white p-6 text-center space-y-3">
            <div className="dashboard-mono text-xs font-bold uppercase tracking-wider">
              NO VERIFIED FIELD REPORTS YET
            </div>
            <p className="text-sm text-[#666666]">
              Built or tested a frame in AeroGrid 2D? Submit the first
              engineering review.
            </p>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="dashboard-mono border border-black bg-black px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-white hover:text-black"
            >
              [ + LOG FIRST REVIEW ]
            </button>
          </div>
        ) : visibleReviews.length === 0 ? (
          <div className="border border-[#E5E5E5] p-6 text-center dashboard-mono text-xs text-[#666666]">
            NO FIELD REPORTS MATCH FILTER: {filterClass}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleReviews.map((rev) => {
              const isLocal = localReviewIds.includes(rev.id);
              const hasVoted = votedReviewIds.includes(rev.id);
              const isConfirming = confirmDeleteId === rev.id;

              return (
                <article
                  key={rev.id}
                  className="border border-[#E5E5E5] bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="dashboard-mono text-xs tracking-wider">
                        {renderStars(rev.rating)}
                      </span>
                      <span className="dashboard-mono border border-black px-1.5 py-0.5 text-[9.5px] font-bold uppercase">
                        {rev.droneClass}
                      </span>
                    </div>

                    <p className="text-sm text-black leading-relaxed">
                      {rev.comment}
                    </p>
                  </div>

                  <div className="border-t border-[#E5E5E5] pt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="dashboard-mono text-[10px]">
                      <div className="font-bold text-black">
                        {rev.authorName}
                      </div>
                      <div className="text-[#666666]">
                        {rev.role} · {formatReviewDate(rev.createdAt)}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 dashboard-mono text-[10px]">
                      <button
                        type="button"
                        onClick={() => toggleHelpful(rev.id)}
                        className={`border border-black px-2 py-0.5 font-bold uppercase ${
                          hasVoted
                            ? 'bg-black text-white'
                            : 'bg-white text-black hover:bg-[#F5F5F5]'
                        }`}
                      >
                        [ HELPFUL ({rev.helpfulCount}) ]
                      </button>

                      {isLocal &&
                        (!isConfirming ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rev.id)}
                            className="border border-black bg-white px-2 py-0.5 font-bold uppercase hover:bg-black hover:text-white"
                          >
                            [ DEL ]
                          </button>
                        ) : (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                deleteLocalReview(rev.id);
                                setConfirmDeleteId(null);
                              }}
                              className="border border-black bg-black px-2 py-0.5 font-bold uppercase text-white"
                            >
                              [ CONFIRM ]
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="border border-black bg-white px-1.5 py-0.5 font-bold"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
