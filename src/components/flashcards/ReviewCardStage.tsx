"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Terminal,
} from "lucide-react";
import {
  normalizeMatchInput,
  scheduleNextReview,
  type RecallRating,
} from "@/lib/sm2";
import type {
  DailyReviewStats,
  Flashcard,
} from "@/lib/flashcards-store";

interface ReviewCardStageProps {
  card: Flashcard | null;
  queueIndex: number;
  queueTotal: number;
  isRelearning: boolean;
  revealed: boolean;
  matchInput: string;
  onMatchInputChange: (value: string) => void;
  onReveal: () => void;
  onRate: (rating: RecallRating) => void;
  onNavigate: (direction: -1 | 1) => void;
  todayStats: DailyReviewStats;
  totalMatchingCards: number;
  hasFilters: boolean;
  onClearFilters: () => void;
  onReviewAhead: () => void;
  onOpenAddCard: () => void;
}

const RATING_OPTIONS: Array<{
  rating: RecallRating;
  label: string;
  accentClass: string;
}> = [
  {
    rating: 1,
    label: "Again",
    accentClass: "hover:border-[var(--accent-aws)]",
  },
  {
    rating: 2,
    label: "Hard",
    accentClass: "hover:border-[var(--foreground)]",
  },
  {
    rating: 3,
    label: "Good",
    accentClass: "hover:border-[var(--accent-ccna)]",
  },
  {
    rating: 4,
    label: "Easy",
    accentClass: "hover:border-[var(--accent-drill)]",
  },
];

export function ReviewCardStage({
  card,
  queueIndex,
  queueTotal,
  isRelearning,
  revealed,
  matchInput,
  onMatchInputChange,
  onReveal,
  onRate,
  onNavigate,
  todayStats,
  totalMatchingCards,
  hasFilters,
  onClearFilters,
  onReviewAhead,
  onOpenAddCard,
}: ReviewCardStageProps) {
  const prefersReduced = useReducedMotion();

  if (!card) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-6 sm:p-8">
        <div className="space-y-2">
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-drill)]">
            Queue Clear
          </p>
          <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
            {totalMatchingCards === 0
              ? "No cards match your current filters"
              : "All due cards reviewed for now"}
          </h2>
          <p className="text-sm text-[var(--muted)]">
            Completed{" "}
            <span className="font-mono tabular-nums text-[var(--foreground)]">
              {todayStats.reviewedCount}
            </span>{" "}
            {todayStats.reviewedCount === 1 ? "review" : "reviews"} today
            {todayStats.againCount > 0 && (
              <>
                {" "}
                (
                <span className="font-mono tabular-nums">
                  {todayStats.againCount}
                </span>{" "}
                relearned)
              </>
            )}
            .
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          {totalMatchingCards > 0 && (
            <button
              type="button"
              onClick={onReviewAhead}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Review Ahead ({totalMatchingCards})</span>
            </button>
          )}
          {hasFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex min-h-[44px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]"
            >
              Clear Filters
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddCard}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Card</span>
          </button>
        </div>
      </div>
    );
  }

  const trackDotColor =
    card.track === "CCNA"
      ? "bg-[var(--accent-ccna)]"
      : "bg-[var(--accent-aws)]";
  const trackTextColor =
    card.track === "CCNA"
      ? "text-[var(--accent-ccna)]"
      : "text-[var(--accent-aws)]";

  const trimmedInput = matchInput.trim();
  const hasTypedAttempt = card.type === "match" && trimmedInput.length > 0;
  const isExactMatch =
    hasTypedAttempt &&
    normalizeMatchInput(matchInput) === normalizeMatchInput(card.answer);

  const sm2State = {
    intervalDays: card.intervalDays,
    easeFactor: card.easeFactor,
    repetitions: card.repetitions,
    nextReviewAt: new Date(card.nextReviewAt),
  };

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <article className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
        {/* Card Metadata Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/55 px-4 py-2.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-mono font-medium">
              <span className={`h-2 w-2 rounded-full ${trackDotColor}`} />
              <span className={trackTextColor}>{card.track}</span>
            </span>
            <span className="text-[var(--border-subtle)]">/</span>
            <span className="font-medium text-[var(--foreground)]">
              {card.domain}
            </span>
            <span className="rounded border border-[var(--border-subtle)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
              {card.type === "match" ? "CLI / Service Match" : "Q&A"}
            </span>
            {isRelearning && (
              <span className="rounded border border-[var(--accent-aws)]/40 bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-aws)]">
                Relearning
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNavigate(-1)}
              disabled={queueTotal <= 1}
              aria-label="Previous card"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-[var(--muted)] transition-colors hover:border-[var(--border-subtle)] hover:text-[var(--foreground)] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[3.5rem] text-center font-mono text-xs tabular-nums text-[var(--muted)]">
              {queueIndex + 1} / {queueTotal}
            </span>
            <button
              type="button"
              onClick={() => onNavigate(1)}
              disabled={queueTotal <= 1}
              aria-label="Next card"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-[var(--muted)] transition-colors hover:border-[var(--border-subtle)] hover:text-[var(--foreground)] disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Prompt Sheet (always visible on top) */}
        <div className="space-y-5 px-4 py-6 sm:px-6 sm:py-7">
          <div className="space-y-2">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
              Prompt
            </p>
            <h2 className="text-base font-medium leading-relaxed text-[var(--foreground)] sm:text-lg">
              {card.prompt}
            </h2>
          </div>

          {!revealed && card.type === "match" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onReveal();
              }}
              className="space-y-3"
            >
              <label
                htmlFor="match-answer-input"
                className="flex items-center gap-1.5 font-mono text-xs text-[var(--muted)]"
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>Type Cisco IOS command or AWS service name</span>
              </label>
              <input
                id="match-answer-input"
                type="text"
                value={matchInput}
                onChange={(e) => onMatchInputChange(e.target.value)}
                placeholder={
                  card.track === "CCNA"
                    ? "e.g. show ip ospf neighbor"
                    : "e.g. Amazon DynamoDB"
                }
                autoFocus
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3.5 py-2.5 font-mono text-base text-[var(--foreground)] placeholder:text-[var(--muted)]/70 focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90"
                >
                  Check Answer
                </button>
                <button
                  type="button"
                  onClick={onReveal}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                >
                  Skip &amp; Reveal
                </button>
              </div>
            </form>
          )}

          {!revealed && card.type === "standard" && (
            <div>
              <button
                type="button"
                onClick={onReveal}
                className="flex min-h-[48px] w-full items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 px-4 py-3 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]"
              >
                <span>Reveal Answer</span>
                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--muted)]">
                  Space
                </kbd>
              </button>
            </div>
          )}
        </div>

        {/* Split-Sheet Answer Reveal */}
        <AnimatePresence initial={false}>
          {revealed && (
            <motion.div
              key={`${card.id}-reveal`}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="border-t border-[var(--border-subtle)] bg-[var(--surface-muted)]/35 px-4 py-5 sm:px-6 sm:py-6"
            >
              {hasTypedAttempt && (
                <div className="mb-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                      Your Input
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs font-medium ${
                        isExactMatch
                          ? "text-[var(--accent-drill)]"
                          : "text-[var(--accent-aws)]"
                      }`}
                    >
                      {isExactMatch && <Check className="h-3.5 w-3.5" />}
                      {isExactMatch ? "Exact Match" : "Review Diff"}
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-sm text-[var(--foreground)]">
                    {trimmedInput}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                  {card.type === "match" ? "Expected" : "Answer"}
                </p>
                <p
                  className={
                    card.type === "match"
                      ? "rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2.5 font-mono text-sm font-medium text-[var(--foreground)]"
                      : "text-base font-medium leading-relaxed text-[var(--foreground)]"
                  }
                >
                  {card.answer}
                </p>
              </div>

              {card.note && (
                <div className="mt-4 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--muted)]">
                  {card.note}
                </div>
              )}

              {/* 1–4 Anki Rating Dock */}
              <div className="mt-6 space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                  Rate Recall
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {RATING_OPTIONS.map(({ rating, label, accentClass }) => {
                    const preview = scheduleNextReview(sm2State, rating).label;
                    return (
                      <button
                        key={rating}
                        type="button"
                        onClick={() => onRate(rating)}
                        className={`flex min-h-[52px] flex-col items-start justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-left transition-colors hover:bg-[var(--surface-muted)]/60 ${accentClass}`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--foreground)]">
                            {label}
                          </span>
                          <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--surface-muted)]/70 px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                            {rating}
                          </kbd>
                        </div>
                        <span className="mt-1 font-mono text-[11px] tabular-nums text-[var(--muted)]">
                          {preview}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </article>

      {/* Keyboard Legend */}
      <p className="text-center font-mono text-[11px] text-[var(--muted)]">
        Shortcuts: <span className="text-[var(--foreground)]">Space</span> reveal
        {" · "}
        <span className="text-[var(--foreground)]">1–4</span> rate
        {" · "}
        <span className="text-[var(--foreground)]">← / →</span> browse queue
      </p>
    </div>
  );
}
