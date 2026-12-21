"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Terminal,
  Undo2,
} from "lucide-react";
import { CardContent } from "@/components/flashcards/CardContent";
import { extractClozeSummary, hasClozeTokens } from "@/lib/cloze";
import {
  normalizeMatchInput,
  scheduleNextReview,
  type RecallRating,
} from "@/lib/sm2";
import {
  DEFAULT_DOMAINS,
  type CardType,
  type CertTrack,
  type DailyReviewStats,
  type Flashcard,
  type FlashcardInput,
} from "@/lib/flashcards-store";

interface ReviewCardStageProps {
  card: Flashcard | null;
  queueIndex: number;
  queueTotal: number;
  isRelearning: boolean;
  revealed: boolean;
  isSubmitting: boolean;
  pendingRating: RecallRating | null;
  transitionDir: 1 | -1;
  cardTurnKey: number;
  matchInput: string;
  onMatchInputChange: (value: string) => void;
  onReveal: () => void;
  onRate: (rating: RecallRating) => void;
  onNavigate: (direction: -1 | 1) => void;
  onBury: () => void;
  onSuspend: () => void;
  quickEditOpen: boolean;
  onQuickEditToggle: (open: boolean) => void;
  onQuickEditSave: (id: string, input: FlashcardInput) => Promise<void>;
  lastUndoLabel: string | null;
  onUndo: () => void;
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
  selectedClass: string;
}> = [
  {
    rating: 1,
    label: "Again",
    accentClass: "hover:border-[var(--accent-aws)]",
    selectedClass: "border-[var(--accent-aws)] bg-[var(--surface-muted)]",
  },
  {
    rating: 2,
    label: "Hard",
    accentClass: "hover:border-[var(--foreground)]",
    selectedClass: "border-[var(--foreground)] bg-[var(--surface-muted)]",
  },
  {
    rating: 3,
    label: "Good",
    accentClass: "hover:border-[var(--accent-ccna)]",
    selectedClass: "border-[var(--accent-ccna)] bg-[var(--surface-muted)]",
  },
  {
    rating: 4,
    label: "Easy",
    accentClass: "hover:border-[var(--accent-drill)]",
    selectedClass: "border-[var(--accent-drill)] bg-[var(--surface-muted)]",
  },
];

const CARD_VARIANTS = {
  enter: (dir: 1 | -1) => ({ opacity: 0, x: dir * 18 }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: (dir: 1 | -1) => ({
    opacity: 0,
    x: dir * -18,
    transition: { duration: 0.11, ease: [0.4, 0, 1, 1] as const },
  }),
};

const REDUCED_CARD_VARIANTS = {
  enter: { opacity: 0 },
  center: { opacity: 1, transition: { duration: 0.1 } },
  exit: { opacity: 0, transition: { duration: 0.08 } },
};

function cardTypeLabel(type: CardType): string {
  if (type === "match") return "CLI / Service Match";
  if (type === "cloze") return "Cloze";
  return "Q&A";
}

function QuickEditPanel({
  card,
  isSubmitting,
  onSave,
  onCancel,
}: {
  card: Flashcard;
  isSubmitting: boolean;
  onSave: (id: string, input: FlashcardInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FlashcardInput>({
    track: card.track,
    domain: card.domain,
    type: card.type,
    prompt: card.prompt,
    answer: card.answer,
    note: card.note ?? "",
  });
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPrompt = form.prompt.trim();
    const trimmedDomain = form.domain.trim();
    let trimmedAnswer = form.answer.trim();

    if (!trimmedDomain || !trimmedPrompt) {
      setError("Domain and prompt are required.");
      return;
    }
    if (form.type === "cloze") {
      if (!hasClozeTokens(trimmedPrompt)) {
        setError("Cloze prompt must include at least one {{answer}} blank.");
        return;
      }
      if (!trimmedAnswer) {
        trimmedAnswer = extractClozeSummary(trimmedPrompt);
      }
    } else if (!trimmedAnswer) {
      setError("Answer is required.");
      return;
    }

    setError(null);
    await onSave(card.id, {
      ...form,
      domain: trimmedDomain,
      prompt: trimmedPrompt,
      answer: trimmedAnswer,
    });
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-4 px-4 py-5 sm:px-6"
    >
      <div className="flex items-center justify-between">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
          Quick Edit
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
        >
          Cancel (Esc)
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor="qe-track"
            className="block font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]"
          >
            Track
          </label>
          <select
            id="qe-track"
            value={form.track}
            onChange={(e) => {
              const nextTrack = e.target.value as CertTrack;
              setForm((prev) => ({
                ...prev,
                track: nextTrack,
                domain: DEFAULT_DOMAINS[nextTrack][0],
              }));
            }}
            className="min-h-[38px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-2.5 text-base text-[var(--foreground)] sm:text-xs"
          >
            <option value="CCNA">CCNA</option>
            <option value="AWS">AWS CLF-C02</option>
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="qe-domain"
            className="block font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]"
          >
            Domain
          </label>
          <input
            id="qe-domain"
            type="text"
            list="qe-domain-list"
            value={form.domain}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, domain: e.target.value }))
            }
            className="min-h-[38px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-2.5 text-base text-[var(--foreground)] sm:text-xs"
          />
          <datalist id="qe-domain-list">
            {DEFAULT_DOMAINS[form.track].map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>

        <div className="space-y-1">
          <label
            htmlFor="qe-type"
            className="block font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]"
          >
            Mode
          </label>
          <select
            id="qe-type"
            value={form.type}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, type: e.target.value as CardType }))
            }
            className="min-h-[38px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-2.5 text-base text-[var(--foreground)] sm:text-xs"
          >
            <option value="standard">Standard Q&amp;A</option>
            <option value="match">Command / Service Match</option>
            <option value="cloze">Cloze Deletion</option>
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label
          htmlFor="qe-prompt"
          className="block font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]"
        >
          Prompt{" "}
          {form.type === "cloze" && "(use {{answer}} or {{c1::answer::hint}})"}
        </label>
        <textarea
          id="qe-prompt"
          rows={3}
          value={form.prompt}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, prompt: e.target.value }))
          }
          autoFocus
          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-base text-[var(--foreground)] sm:text-sm"
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="qe-answer"
          className="block font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]"
        >
          Answer {form.type === "cloze" && "(optional — auto-extracted)"}
        </label>
        <textarea
          id="qe-answer"
          rows={2}
          value={form.answer}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, answer: e.target.value }))
          }
          className={`w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-base text-[var(--foreground)] sm:text-sm ${
            form.type === "match" ? "font-mono" : ""
          }`}
        />
      </div>

      <div className="space-y-1">
        <label
          htmlFor="qe-note"
          className="block font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]"
        >
          Optional Note
        </label>
        <input
          id="qe-note"
          type="text"
          value={form.note ?? ""}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, note: e.target.value }))
          }
          className="min-h-[38px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] sm:text-xs"
        />
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--accent-aws)]">
          {error}
        </p>
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex min-h-[40px] items-center rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          Save Card
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-[40px] items-center rounded-md border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function ReviewCardStage({
  card,
  queueIndex,
  queueTotal,
  isRelearning,
  revealed,
  isSubmitting,
  pendingRating,
  transitionDir,
  cardTurnKey,
  matchInput,
  onMatchInputChange,
  onReveal,
  onRate,
  onNavigate,
  onBury,
  onSuspend,
  quickEditOpen,
  onQuickEditToggle,
  onQuickEditSave,
  lastUndoLabel,
  onUndo,
  todayStats,
  totalMatchingCards,
  hasFilters,
  onClearFilters,
  onReviewAhead,
  onOpenAddCard,
}: ReviewCardStageProps) {
  const prefersReduced = useReducedMotion();

  const undoSlot = (
    <div className="mx-auto flex min-h-[38px] max-w-2xl items-center">
      <AnimatePresence initial={false}>
        {lastUndoLabel && (
          <motion.div
            key="undo-banner"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="flex w-full items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs"
          >
            <span className="truncate text-[var(--muted)]">{lastUndoLabel}</span>
            <button
              type="button"
              onClick={onUndo}
              disabled={isSubmitting}
              className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[var(--border-subtle)] px-2.5 py-1 font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
              <kbd className="font-mono text-[10px] text-[var(--muted)]">Z</kbd>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (!card) {
    return (
      <div className="space-y-3">
        {undoSlot}
        <div className="mx-auto max-w-2xl rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-wider text-[var(--accent-drill)]">
              Queue Clear
            </p>
            <h2 className="text-lg font-semibold tracking-tight text-[var(--foreground)]">
              {totalMatchingCards === 0
                ? "No active cards match your current filters"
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

  const isCloze = card.type === "cloze";
  const showSeparateClozeAnswer =
    isCloze &&
    card.answer.trim() !== extractClozeSummary(card.prompt).trim();

  const sm2State = {
    intervalDays: card.intervalDays,
    easeFactor: card.easeFactor,
    repetitions: card.repetitions,
    nextReviewAt: new Date(card.nextReviewAt),
  };

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {undoSlot}

      <AnimatePresence mode="wait" initial={false} custom={transitionDir}>
        <motion.article
          key={`${card.id}-${cardTurnKey}`}
          custom={transitionDir}
          variants={prefersReduced ? REDUCED_CARD_VARIANTS : CARD_VARIANTS}
          initial="enter"
          animate="center"
          exit="exit"
          className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]"
        >
        {/* Card Metadata & Anki Actions Bar */}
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
              {cardTypeLabel(card.type)}
            </span>
            {(isRelearning || (card.repetitions === 0 && card.lapses > 0)) && (
              <span className="rounded border border-[var(--accent-aws)]/40 bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-aws)]">
                Relearning
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onQuickEditToggle(!quickEditOpen)}
              disabled={isSubmitting}
              aria-label="Quick edit card (E)"
              title="Edit (E)"
              className={`inline-flex h-8 w-8 items-center justify-center rounded border text-[var(--muted)] transition-colors hover:border-[var(--border-subtle)] hover:text-[var(--foreground)] disabled:opacity-40 ${
                quickEditOpen
                  ? "border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--foreground)]"
                  : "border-transparent"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onBury}
              disabled={isSubmitting}
              aria-label="Bury card until tomorrow (B)"
              title="Bury until tomorrow (B)"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-[var(--muted)] transition-colors hover:border-[var(--border-subtle)] hover:text-[var(--foreground)] disabled:opacity-40"
            >
              <Clock className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onSuspend}
              disabled={isSubmitting}
              aria-label="Suspend card (S)"
              title="Suspend (S)"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-[var(--muted)] transition-colors hover:border-[var(--accent-aws)]/50 hover:text-[var(--accent-aws)] disabled:opacity-40"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>

            <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

            <button
              type="button"
              onClick={() => onNavigate(-1)}
              disabled={queueTotal <= 1}
              aria-label="Previous card"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-transparent text-[var(--muted)] transition-colors hover:border-[var(--border-subtle)] hover:text-[var(--foreground)] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[3.25rem] text-center font-mono text-xs tabular-nums text-[var(--muted)]">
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

        {quickEditOpen ? (
          <QuickEditPanel
            key={card.id}
            card={card}
            isSubmitting={isSubmitting}
            onSave={onQuickEditSave}
            onCancel={() => onQuickEditToggle(false)}
          />
        ) : (
          <>
            {/* Prompt Sheet (always visible on top) */}
            <div className="space-y-5 px-4 py-6 sm:px-6 sm:py-7">
              <div className="space-y-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                  Prompt
                </p>
                <h2 className="text-base font-medium leading-relaxed text-[var(--foreground)] sm:text-lg">
                  <CardContent
                    text={card.prompt}
                    cloze={isCloze}
                    revealed={revealed}
                  />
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

              {!revealed && card.type !== "match" && (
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
            {revealed && (
              <motion.div
                key={`${card.id}-${cardTurnKey}-reveal`}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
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

                  {(!isCloze || showSeparateClozeAnswer) && (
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
                        {card.type === "match" ? (
                          card.answer
                        ) : (
                          <CardContent text={card.answer} />
                        )}
                      </p>
                    </div>
                  )}

                  {card.note && (
                    <div
                      className={`${
                        !isCloze || showSeparateClozeAnswer ? "mt-4" : ""
                      } rounded-md border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--muted)]`}
                    >
                      <CardContent text={card.note} />
                    </div>
                  )}

                  {/* 1–4 Anki Rating Dock */}
                  <div className="mt-6 space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]">
                      Rate Recall
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {RATING_OPTIONS.map(
                        ({ rating, label, accentClass, selectedClass }) => {
                          const preview = scheduleNextReview(
                            sm2State,
                            rating
                          ).label;
                          const isSelected = pendingRating === rating;
                          const isDimmed =
                            pendingRating !== null && !isSelected;
                          return (
                            <button
                              key={rating}
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => onRate(rating)}
                              className={`flex min-h-[52px] flex-col items-start justify-between rounded-md border bg-[var(--surface)] px-3 py-2 text-left transition-[transform,colors,opacity] duration-150 active:scale-[0.98] ${
                                isSelected
                                  ? selectedClass
                                  : `border-[var(--border-subtle)] hover:bg-[var(--surface-muted)]/60 ${accentClass}`
                              } ${
                                isDimmed
                                  ? "opacity-45"
                                  : pendingRating === null
                                    ? "disabled:opacity-50"
                                    : ""
                              }`}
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
                        }
                      )}
                    </div>
                  </div>
                </motion.div>
            )}
          </>
        )}
        </motion.article>
      </AnimatePresence>

      {/* Keyboard Legend */}
      <p className="text-center font-mono text-[11px] text-[var(--muted)]">
        <span className="text-[var(--foreground)]">Space</span> reveal
        {" · "}
        <span className="text-[var(--foreground)]">1–4</span> rate
        {" · "}
        <span className="text-[var(--foreground)]">Z</span> undo
        {" · "}
        <span className="text-[var(--foreground)]">B</span> bury
        {" · "}
        <span className="text-[var(--foreground)]">S</span> suspend
        {" · "}
        <span className="text-[var(--foreground)]">E</span> edit
        {" · "}
        <span className="text-[var(--foreground)]">←/→</span> browse
      </p>
    </div>
  );
}
