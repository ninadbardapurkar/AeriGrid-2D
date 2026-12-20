import { describe, expect, it } from 'vitest';
import {
  BuilderReview,
  computeReviewStats,
  filterAndSortReviews,
  validateReviewInput,
} from './reviews';

describe('reviews engine', () => {
  it('Test 1 (validateReviewInput): rejects invalid inputs and strips injected <script> tags', () => {
    const emptyName = validateReviewInput({
      authorName: ' ',
      role: 'UAV Club',
      droneClass: 'Y3 TRI',
      rating: 5,
      comment: 'Great CAD workflow and DXF export.',
    });
    expect(emptyName.valid).toBe(false);
    expect(emptyName.errors.authorName).toBeDefined();

    const shortComment = validateReviewInput({
      authorName: 'Aarav',
      role: 'Avionics',
      droneClass: 'QUAD-X',
      rating: 4,
      comment: 'Too short',
    });
    expect(shortComment.valid).toBe(false);
    expect(shortComment.errors.comment).toBeDefined();

    const badRating0 = validateReviewInput({
      authorName: 'Aarav',
      role: 'Avionics',
      droneClass: 'QUAD-X',
      rating: 0,
      comment: 'Valid length engineering review comment.',
    });
    expect(badRating0.valid).toBe(false);
    expect(badRating0.errors.rating).toBeDefined();

    const badRating6 = validateReviewInput({
      authorName: 'Aarav',
      role: 'Avionics',
      droneClass: 'QUAD-X',
      rating: 6,
      comment: 'Valid length engineering review comment.',
    });
    expect(badRating6.valid).toBe(false);
    expect(badRating6.errors.rating).toBeDefined();

    const xssAttempt = validateReviewInput({
      authorName: '<b>Rohan</b>',
      role: 'UAV Club · Avionics',
      droneClass: 'Y3 TRI',
      rating: 5,
      comment: '<script>alert(1)</script>Tested Y3-120 baseplate DXF in Onshape.',
    });
    expect(xssAttempt.valid).toBe(true);
    expect(xssAttempt.sanitized?.authorName).toBe('Rohan');
    expect(xssAttempt.sanitized?.comment).toBe(
      'Tested Y3-120 baseplate DXF in Onshape.'
    );
  });

  it('Test 2 (computeReviewStats): returns 0 averageRating (never NaN) for empty array and exact stats for populated reviews', () => {
    const empty = computeReviewStats([]);
    expect(empty.count).toBe(0);
    expect(empty.averageRating).toBe(0);
    expect(Number.isNaN(empty.averageRating)).toBe(false);

    const sample: BuilderReview[] = [
      {
        id: '1',
        authorName: 'A',
        role: 'Lead',
        droneClass: 'Y3 TRI',
        rating: 5,
        comment: 'Solid 1:1 DXF export and BOM.',
        helpfulCount: 2,
        verified: false,
        createdAt: '2026-12-20T10:00:00.000Z',
      },
      {
        id: '2',
        authorName: 'B',
        role: 'Pilot',
        droneClass: 'QUAD-X',
        rating: 4,
        comment: 'Vibration resonance check caught PETG flex.',
        helpfulCount: 5,
        verified: false,
        createdAt: '2026-12-20T11:00:00.000Z',
      },
    ];
    const stats = computeReviewStats(sample);
    expect(stats.count).toBe(2);
    expect(stats.averageRating).toBe(4.5);
    expect(stats.distribution[5]).toBe(1);
    expect(stats.distribution[4]).toBe(1);
    expect(stats.distribution[3]).toBe(0);
  });

  it('Test 3 (filterAndSortReviews): filters by droneClass and sorts by newest, highest, and helpful', () => {
    const list: BuilderReview[] = [
      {
        id: '1',
        authorName: 'A',
        role: 'R1',
        droneClass: 'Y3 TRI',
        rating: 3,
        comment: 'First review with high helpful count.',
        helpfulCount: 9,
        verified: false,
        createdAt: '2026-12-18T10:00:00.000Z',
      },
      {
        id: '2',
        authorName: 'B',
        role: 'R2',
        droneClass: 'QUAD-X',
        rating: 5,
        comment: 'Second review with highest rating.',
        helpfulCount: 1,
        verified: false,
        createdAt: '2026-12-19T10:00:00.000Z',
      },
      {
        id: '3',
        authorName: 'C',
        role: 'R3',
        droneClass: 'Y3 TRI',
        rating: 4,
        comment: 'Third review, newest timestamp.',
        helpfulCount: 4,
        verified: false,
        createdAt: '2026-12-20T10:00:00.000Z',
      },
    ];

    const y3Only = filterAndSortReviews(list, {
      droneClass: 'Y3 TRI',
      sortBy: 'newest',
    });
    expect(y3Only.map((r) => r.id)).toEqual(['3', '1']);

    const byHighest = filterAndSortReviews(list, {
      droneClass: 'ALL',
      sortBy: 'highest',
    });
    expect(byHighest.map((r) => r.id)).toEqual(['2', '3', '1']);

    const byHelpful = filterAndSortReviews(list, {
      droneClass: 'ALL',
      sortBy: 'helpful',
    });
    expect(byHelpful.map((r) => r.id)).toEqual(['1', '3', '2']);
  });
});
