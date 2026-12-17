/**
 * Placeholder types and stub for SM-2 spaced-repetition scheduling.
 * Full algorithm to be implemented in the Flashcards module slice.
 */
export type RecallRating = 1 | 2 | 3 | 4;

export interface Sm2State {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: Date;
}

export function scheduleNextReview(state: Sm2State, rating: RecallRating): Sm2State {
  // TODO: Implement SM-2 interval & ease factor update using `rating`
  void rating;
  return state;
}
