export type ReviewDroneClass = 'Y3 TRI' | 'QUAD-X' | 'HEXA' | 'OCTA' | 'CUSTOM';

export type ReviewRating = 1 | 2 | 3 | 4 | 5;

export interface BuilderReview {
  id: string;
  authorName: string;
  role: string;
  droneClass: ReviewDroneClass;
  rating: ReviewRating;
  comment: string;
  helpfulCount: number;
  verified: boolean;
  createdAt: string;
}

export interface ReviewInput {
  authorName: string;
  role: string;
  droneClass: ReviewDroneClass;
  rating: number;
  comment: string;
}

export interface ReviewValidationResult {
  valid: boolean;
  errors: Partial<Record<'authorName' | 'role' | 'rating' | 'comment', string>>;
  sanitized?: {
    authorName: string;
    role: string;
    droneClass: ReviewDroneClass;
    rating: ReviewRating;
    comment: string;
  };
}

export interface ReviewStats {
  count: number;
  averageRating: number;
  distribution: Record<ReviewRating, number>;
}

export interface ReviewFilterOptions {
  droneClass: 'ALL' | ReviewDroneClass;
  sortBy: 'newest' | 'highest' | 'helpful';
}

export function sanitizePlainText(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function validateReviewInput(input: ReviewInput): ReviewValidationResult {
  const errors: ReviewValidationResult['errors'] = {};

  const authorName = sanitizePlainText(input.authorName);
  const role = sanitizePlainText(input.role);
  const comment = sanitizePlainText(input.comment);
  const ratingNum = input.rating;

  if (authorName.length < 2 || authorName.length > 50) {
    errors.authorName = 'Name must be 2–50 characters.';
  }
  if (role.length < 2 || role.length > 50) {
    errors.role = 'Role / Team must be 2–50 characters.';
  }
  if (
    !Number.isInteger(ratingNum) ||
    ratingNum < 1 ||
    ratingNum > 5
  ) {
    errors.rating = 'Select a rating from 1 to 5 stars.';
  }
  if (comment.length < 10 || comment.length > 500) {
    errors.comment = 'Field report must be 10–500 characters.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      authorName,
      role,
      droneClass: input.droneClass,
      rating: ratingNum as ReviewRating,
      comment,
    },
  };
}

export function computeReviewStats(reviews: BuilderReview[]): ReviewStats {
  const distribution: Record<ReviewRating, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  if (reviews.length === 0) {
    return {
      count: 0,
      averageRating: 0,
      distribution,
    };
  }

  let sum = 0;
  for (const r of reviews) {
    sum += r.rating;
    if (r.rating >= 1 && r.rating <= 5) {
      distribution[r.rating] += 1;
    }
  }

  return {
    count: reviews.length,
    averageRating: Math.round((sum / reviews.length) * 10) / 10,
    distribution,
  };
}

export function filterAndSortReviews(
  reviews: BuilderReview[],
  options: ReviewFilterOptions
): BuilderReview[] {
  const filtered =
    options.droneClass === 'ALL'
      ? [...reviews]
      : reviews.filter((r) => r.droneClass === options.droneClass);

  filtered.sort((a, b) => {
    if (options.sortBy === 'highest') {
      if (b.rating !== a.rating) return b.rating - a.rating;
    } else if (options.sortBy === 'helpful') {
      if (b.helpfulCount !== a.helpfulCount) {
        return b.helpfulCount - a.helpfulCount;
      }
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  return filtered;
}
