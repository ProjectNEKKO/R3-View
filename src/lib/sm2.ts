export type RecallRating = 1 | 2 | 3 | 4;

export const DEFAULT_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;
export const RELEARN_MINUTES = 10;

export interface Sm2State {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: Date;
}

export interface Sm2Result extends Sm2State {
  relearnInSession: boolean;
  label: string;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

/** Create default SM-2 scheduling state for a new flashcard. */
export function createInitialSm2State(now = new Date()): Sm2State {
  return {
    intervalDays: 0,
    easeFactor: DEFAULT_EASE_FACTOR,
    repetitions: 0,
    nextReviewAt: now,
  };
}

/** Format an interval in days (or intra-session relearning) for rating previews. */
export function formatInterval(
  intervalDays: number,
  relearnInSession = false
): string {
  if (relearnInSession || intervalDays <= 0) {
    return `< ${RELEARN_MINUTES}m`;
  }
  if (intervalDays < 30) {
    return `${intervalDays}d`;
  }
  if (intervalDays < 365) {
    return `${Number((intervalDays / 30).toFixed(1))}mo`;
  }
  return `${Number((intervalDays / 365).toFixed(1))}y`;
}

/** Compute the next Anki-style SM-2 state for a 1–4 recall rating. */
export function scheduleNextReview(
  state: Sm2State,
  rating: RecallRating,
  now = new Date()
): Sm2Result {
  const ease = Number.isFinite(state.easeFactor)
    ? Math.max(MIN_EASE_FACTOR, state.easeFactor)
    : DEFAULT_EASE_FACTOR;

  let intervalDays = 0;
  let easeFactor = ease;
  let repetitions = state.repetitions;
  let nextReviewAt: Date;
  let relearnInSession = false;

  switch (rating) {
    case 1: {
      repetitions = 0;
      intervalDays = 0;
      easeFactor = Math.max(MIN_EASE_FACTOR, Number((ease - 0.2).toFixed(2)));
      nextReviewAt = new Date(now.getTime() + RELEARN_MINUTES * 60_000);
      relearnInSession = true;
      break;
    }
    case 2: {
      repetitions = state.repetitions === 0 ? 1 : state.repetitions;
      intervalDays =
        state.repetitions === 0
          ? 1
          : Math.max(1, Math.round(state.intervalDays * 1.2));
      easeFactor = Math.max(MIN_EASE_FACTOR, Number((ease - 0.15).toFixed(2)));
      nextReviewAt = addDays(now, intervalDays);
      break;
    }
    case 3: {
      repetitions = state.repetitions + 1;
      intervalDays =
        repetitions === 1
          ? 1
          : repetitions === 2
            ? 6
            : Math.max(1, Math.round(state.intervalDays * ease));
      easeFactor = Number(ease.toFixed(2));
      nextReviewAt = addDays(now, intervalDays);
      break;
    }
    case 4: {
      repetitions = state.repetitions + 1;
      intervalDays =
        state.repetitions === 0
          ? 4
          : Math.max(1, Math.round(state.intervalDays * ease * 1.3));
      easeFactor = Number((ease + 0.15).toFixed(2));
      nextReviewAt = addDays(now, intervalDays);
      break;
    }
  }

  return {
    intervalDays,
    easeFactor,
    repetitions,
    nextReviewAt,
    relearnInSession,
    label: formatInterval(intervalDays, relearnInSession),
  };
}

/** Return true if a card is due for review at or before `now`. */
export function isCardDue(
  state: Pick<Sm2State, "nextReviewAt">,
  now = new Date()
): boolean {
  return state.nextReviewAt.getTime() <= now.getTime();
}

export type CardBucket =
  | "new"
  | "learning"
  | "due"
  | "scheduled"
  | "suspended";

/** Classify a card into Anki-style review buckets for counters and deck trees. */
export function classifyCardBucket(
  card: {
    suspended?: boolean;
    repetitions: number;
    lapses?: number;
    nextReviewAt: Date;
  },
  now = new Date(),
  isRelearningInSession = false
): CardBucket {
  if (card.suspended) return "suspended";
  if (
    isRelearningInSession ||
    (card.repetitions === 0 && (card.lapses ?? 0) > 0)
  ) {
    return "learning";
  }
  if (card.repetitions === 0) return "new";
  if (isCardDue({ nextReviewAt: card.nextReviewAt }, now)) return "due";
  return "scheduled";
}

/** Return local start of tomorrow (00:00:00.000) for burying cards. */
export function getStartOfTomorrow(now = new Date()): Date {
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    0
  );
}

/** Normalize typed CLI or service input for forgiving comparison. */
export function normalizeMatchInput(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}
