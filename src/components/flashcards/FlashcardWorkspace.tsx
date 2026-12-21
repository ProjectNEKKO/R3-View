"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { classifyCardBucket, isCardDue, type RecallRating } from "@/lib/sm2";
import {
  bulkImportFlashcardsRequest,
  cardActionRequest,
  createFlashcardRequest,
  deckActionRequest,
  deleteFlashcardRequest,
  fetchFlashcardsData,
  importApkgRequest,
  reviewFlashcardRequest,
  undoReviewRequest,
  updateFlashcardRequest,
  type ApkgImportOptions,
  type CardActionType,
  type CertTrack,
  type DailyReviewStats,
  type DeckActionPayload,
  type Flashcard,
  type FlashcardInput,
  type PreviousSm2Snapshot,
} from "@/lib/flashcards-store";
import { DeckOverview } from "@/components/flashcards/DeckOverview";
import { ReviewCardStage } from "@/components/flashcards/ReviewCardStage";
import { DeckManager } from "@/components/flashcards/DeckManager";

type TrackFilter = "ALL" | CertTrack;
type ViewMode = "decks" | "review" | "manage";

interface UndoEntry {
  cardId: string;
  reviewLogId: string;
  previousState: PreviousSm2Snapshot;
  wasRelearning: boolean;
  label: string;
}

const RATING_LABELS: Record<RecallRating, string> = {
  1: "Again",
  2: "Hard",
  3: "Good",
  4: "Easy",
};

const TRACK_TABS: Array<{ value: TrackFilter; label: string }> = [
  { value: "ALL", label: "All Tracks" },
  { value: "CCNA", label: "CCNA" },
  { value: "AWS", label: "AWS CLF-C02" },
];

function buildQueueIds(
  cards: Flashcard[],
  trackFilter: TrackFilter,
  domainFilter: string,
  reviewAhead: boolean,
  now = new Date()
): string[] {
  const matching = cards.filter((card) => {
    if (card.suspended) return false;
    if (trackFilter !== "ALL" && card.track !== trackFilter) return false;
    if (domainFilter !== "ALL" && card.domain !== domainFilter) return false;
    return true;
  });

  const eligible = reviewAhead
    ? matching
    : matching.filter((card) =>
        isCardDue({ nextReviewAt: new Date(card.nextReviewAt) }, now)
      );

  // Learning/relearning first, then due review cards oldest-first, then brand-new cards
  return [...eligible]
    .sort((a, b) => {
      const aLearn = a.repetitions === 0 && a.lapses > 0;
      const bLearn = b.repetitions === 0 && b.lapses > 0;
      if (aLearn !== bLearn) return aLearn ? -1 : 1;
      if (a.repetitions === 0 && b.repetitions > 0) return 1;
      if (a.repetitions > 0 && b.repetitions === 0) return -1;
      return (
        new Date(a.nextReviewAt).getTime() - new Date(b.nextReviewAt).getTime()
      );
    })
    .map((card) => card.id);
}

export function FlashcardWorkspace() {
  const prefersReduced = useReducedMotion();

  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const [cards, setCards] = useState<Flashcard[]>([]);
  const [todayStats, setTodayStats] = useState<DailyReviewStats>({
    dateKey: "",
    reviewedCount: 0,
    againCount: 0,
  });

  const [trackFilter, setTrackFilter] = useState<TrackFilter>("ALL");
  const [domainFilter, setDomainFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("decks");
  const [manageInitialPanel, setManageInitialPanel] = useState<
    "none" | "create" | "apkg"
  >("none");
  const [reviewAhead, setReviewAhead] = useState(false);

  const [sessionQueue, setSessionQueue] = useState<string[]>([]);
  const [relearningIds, setRelearningIds] = useState<Set<string>>(
    () => new Set()
  );
  const [queueIndex, setQueueIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [matchInput, setMatchInput] = useState("");
  const [quickEditOpen, setQuickEditOpen] = useState(false);
  const [lastUndo, setLastUndo] = useState<UndoEntry | null>(null);
  const [pendingRating, setPendingRating] = useState<RecallRating | null>(null);
  const [cardTransitionDir, setCardTransitionDir] = useState<1 | -1>(1);
  const [cardTurnKey, setCardTurnKey] = useState(0);

  const resetQueueState = useCallback(
    (
      nextCards: Flashcard[],
      nextTrack: TrackFilter,
      nextDomain: string,
      nextReviewAhead: boolean,
      now = new Date()
    ) => {
      setSessionQueue(
        buildQueueIds(nextCards, nextTrack, nextDomain, nextReviewAhead, now)
      );
      setRelearningIds(new Set());
      setQueueIndex(0);
      setRevealed(false);
      setMatchInput("");
      setQuickEditOpen(false);
      setLastUndo(null);
    },
    []
  );

  const loadFromServer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFlashcardsData();
      const now = new Date();
      setNowMs(now.getTime());
      setCards(data.cards);
      setTodayStats(data.todayStats);
      setSessionQueue(buildQueueIds(data.cards, "ALL", "ALL", false, now));
      setRelearningIds(new Set());
      setQueueIndex(0);
      setRevealed(false);
      setMatchInput("");
      setQuickEditOpen(false);
      setLastUndo(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load flashcards from database."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    void loadFromServer();
  }, [loadFromServer]);

  const availableDomains = useMemo(() => {
    const set = new Set<string>();
    for (const card of cards) {
      if (trackFilter === "ALL" || card.track === trackFilter) {
        set.add(card.domain);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cards, trackFilter]);

  const matchingActiveCards = useMemo(() => {
    return cards.filter((card) => {
      if (card.suspended) return false;
      if (trackFilter !== "ALL" && card.track !== trackFilter) return false;
      if (domainFilter !== "ALL" && card.domain !== domainFilter) return false;
      return true;
    });
  }, [cards, trackFilter, domainFilter]);

  const telemetry = useMemo(() => {
    if (!mounted || nowMs === 0) {
      return { newCount: 0, learningCount: 0, dueCount: 0 };
    }
    const now = new Date(nowMs);
    let newCount = 0;
    let learningCount = 0;
    let dueCount = 0;
    const scope = viewMode === "review" ? matchingActiveCards : cards;

    for (const card of scope) {
      const bucket = classifyCardBucket(
        {
          suspended: card.suspended,
          repetitions: card.repetitions,
          lapses: card.lapses,
          nextReviewAt: new Date(card.nextReviewAt),
        },
        now,
        relearningIds.has(card.id)
      );
      if (bucket === "new") newCount += 1;
      else if (bucket === "learning") learningCount += 1;
      else if (bucket === "due") dueCount += 1;
    }

    return { newCount, learningCount, dueCount };
  }, [cards, matchingActiveCards, mounted, nowMs, relearningIds, viewMode]);

  const cardById = useMemo(
    () => new Map(cards.map((card) => [card.id, card])),
    [cards]
  );

  const validQueue = useMemo(
    () =>
      sessionQueue.filter((id) => {
        const card = cardById.get(id);
        return Boolean(card && !card.suspended);
      }),
    [sessionQueue, cardById]
  );

  const safeIndex =
    validQueue.length === 0 ? 0 : Math.min(queueIndex, validQueue.length - 1);
  const activeCard =
    validQueue.length > 0 ? (cardById.get(validQueue[safeIndex]) ?? null) : null;

  const handleStudyDeck = (track: TrackFilter, domain: string) => {
    const now = new Date();
    setNowMs(now.getTime());
    const dueIds = buildQueueIds(cards, track, domain, false, now);
    const shouldReviewAhead = dueIds.length === 0;
    setTrackFilter(track);
    setDomainFilter(domain);
    setReviewAhead(shouldReviewAhead);
    setNotice(null);
    resetQueueState(cards, track, domain, shouldReviewAhead, now);
    setViewMode("review");
  };

  const handleTrackChange = (nextTrack: TrackFilter) => {
    setTrackFilter(nextTrack);
    setDomainFilter("ALL");
    setReviewAhead(false);
    resetQueueState(cards, nextTrack, "ALL", false);
  };

  const handleDomainChange = (nextDomain: string) => {
    setDomainFilter(nextDomain);
    setReviewAhead(false);
    resetQueueState(cards, trackFilter, nextDomain, false);
  };

  const handleClearFilters = () => {
    setTrackFilter("ALL");
    setDomainFilter("ALL");
    setReviewAhead(false);
    resetQueueState(cards, "ALL", "ALL", false);
  };

  const handleReviewAhead = () => {
    setReviewAhead(true);
    resetQueueState(cards, trackFilter, domainFilter, true);
  };

  const handleNavigate = useCallback(
    (direction: -1 | 1) => {
      if (validQueue.length <= 1) return;
      setCardTransitionDir(direction);
      setCardTurnKey((n) => n + 1);
      setQueueIndex(
        (prev) => (prev + direction + validQueue.length) % validQueue.length
      );
      setRevealed(false);
      setMatchInput("");
      setQuickEditOpen(false);
    },
    [validQueue.length]
  );

  const handleRate = useCallback(
    async (rating: RecallRating) => {
      if (!activeCard || isSubmitting) return;

      setIsSubmitting(true);
      setPendingRating(rating);
      setError(null);
      setNotice(null);
      const wasRelearning = relearningIds.has(activeCard.id);
      try {
        const {
          card: updatedCard,
          result,
          todayStats: nextStats,
          reviewLogId,
          previousState,
        } = await reviewFlashcardRequest(activeCard.id, rating);

        const now = new Date();
        setNowMs(now.getTime());
        setCards((prev) =>
          prev.map((card) => (card.id === updatedCard.id ? updatedCard : card))
        );
        setTodayStats(nextStats);
        setLastUndo({
          cardId: activeCard.id,
          reviewLogId,
          previousState,
          wasRelearning,
          label: `Rated ${RATING_LABELS[rating]} (${result.label})`,
        });

        // Update active session queue (Anki-style intra-session re-queue on Again)
        const nextQueue = validQueue.filter((_, idx) => idx !== safeIndex);
        const nextRelearning = new Set(relearningIds);
        if (result.relearnInSession) {
          nextRelearning.add(activeCard.id);
          const insertAt = Math.min(nextQueue.length, safeIndex + 2);
          nextQueue.splice(insertAt, 0, activeCard.id);
        } else {
          nextRelearning.delete(activeCard.id);
        }

        setCardTransitionDir(1);
        setCardTurnKey((n) => n + 1);
        setSessionQueue(nextQueue);
        setRelearningIds(nextRelearning);
        setQueueIndex(
          nextQueue.length === 0 ? 0 : Math.min(safeIndex, nextQueue.length - 1)
        );
        setRevealed(false);
        setMatchInput("");
        setQuickEditOpen(false);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to save review."
        );
      } finally {
        setIsSubmitting(false);
        setPendingRating(null);
      }
    },
    [activeCard, isSubmitting, relearningIds, safeIndex, validQueue]
  );

  const handleUndo = useCallback(async () => {
    if (!lastUndo || isSubmitting) return;

    setIsSubmitting(true);
    setError(null);
    try {
      const { card: restored, todayStats: nextStats } = await undoReviewRequest(
        lastUndo.cardId,
        {
          reviewLogId: lastUndo.reviewLogId,
          previousState: lastUndo.previousState,
        }
      );

      const now = new Date();
      setNowMs(now.getTime());
      setCards((prev) =>
        prev.map((card) => (card.id === restored.id ? restored : card))
      );
      setTodayStats(nextStats);

      const nextQueue = validQueue.filter((id) => id !== restored.id);
      const insertAt = Math.min(nextQueue.length, safeIndex);
      nextQueue.splice(insertAt, 0, restored.id);
      setCardTransitionDir(-1);
      setCardTurnKey((n) => n + 1);
      setSessionQueue(nextQueue);
      setQueueIndex(insertAt);

      setRelearningIds((prev) => {
        const next = new Set(prev);
        if (lastUndo.wasRelearning) next.add(restored.id);
        else next.delete(restored.id);
        return next;
      });

      setRevealed(false);
      setMatchInput("");
      setQuickEditOpen(false);
      setLastUndo(null);
      setNotice("Last review undone.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to undo review.");
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, lastUndo, safeIndex, validQueue]);

  const handleRemoveFromQueue = useCallback(
    (cardId: string) => {
      const nextQueue = validQueue.filter((id) => id !== cardId);
      setCardTransitionDir(1);
      setCardTurnKey((n) => n + 1);
      setSessionQueue(nextQueue);
      setRelearningIds((prev) => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
      setQueueIndex(
        nextQueue.length === 0 ? 0 : Math.min(safeIndex, nextQueue.length - 1)
      );
      setRevealed(false);
      setMatchInput("");
      setQuickEditOpen(false);
    },
    [safeIndex, validQueue]
  );

  const handleCardAction = useCallback(
    async (id: string, action: CardActionType) => {
      if (isSubmitting) return;
      setIsSubmitting(true);
      setError(null);
      setNotice(null);
      try {
        const updated = await cardActionRequest(id, action);
        const now = new Date();
        setNowMs(now.getTime());
        setCards((prev) =>
          prev.map((card) => (card.id === updated.id ? updated : card))
        );
        if (action === "bury") {
          handleRemoveFromQueue(id);
          setNotice("Card buried until tomorrow.");
        } else if (action === "suspend") {
          handleRemoveFromQueue(id);
          setNotice("Card suspended. Restore it anytime in Manage Deck.");
        } else if (action === "unsuspend") {
          setNotice("Card unsuspended.");
        } else if (action === "reset") {
          setNotice("Card progress reset to New.");
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to update card."
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [handleRemoveFromQueue, isSubmitting]
  );

  // Keyboard-first study shortcuts
  useEffect(() => {
    if (!mounted || loading || viewMode !== "review") return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && quickEditOpen) {
        event.preventDefault();
        setQuickEditOpen(false);
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (isTyping || quickEditOpen) return;

      const lower = event.key.toLowerCase();
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        lower === "z" &&
        lastUndo
      ) {
        event.preventDefault();
        void handleUndo();
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (lower === "z" && lastUndo) {
        event.preventDefault();
        void handleUndo();
        return;
      }

      if (!activeCard) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (!revealed) {
          setRevealed(true);
        }
        return;
      }

      if (
        revealed &&
        !isSubmitting &&
        (event.key === "1" ||
          event.key === "2" ||
          event.key === "3" ||
          event.key === "4")
      ) {
        event.preventDefault();
        void handleRate(Number(event.key) as RecallRating);
        return;
      }

      if (lower === "b" && !isSubmitting) {
        event.preventDefault();
        void handleCardAction(activeCard.id, "bury");
      } else if (lower === "s" && !isSubmitting) {
        event.preventDefault();
        void handleCardAction(activeCard.id, "suspend");
      } else if (lower === "e") {
        event.preventDefault();
        setQuickEditOpen(true);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNavigate(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleNavigate(-1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    mounted,
    loading,
    viewMode,
    activeCard,
    revealed,
    quickEditOpen,
    isSubmitting,
    lastUndo,
    handleRate,
    handleUndo,
    handleCardAction,
    handleNavigate,
  ]);

  const handleCreateCard = async (input: FlashcardInput) => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const created = await createFlashcardRequest(input);
      const updated = [created, ...cards];
      const now = new Date();
      setNowMs(now.getTime());
      setCards(updated);
      resetQueueState(updated, trackFilter, domainFilter, reviewAhead, now);
      setNotice("Card created.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create flashcard."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateCard = async (id: string, input: FlashcardInput) => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const updatedCard = await updateFlashcardRequest(id, input);
      setCards((prev) =>
        prev.map((card) => (card.id === id ? updatedCard : card))
      );
      setQuickEditOpen(false);
      setNotice("Card updated.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update flashcard."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCard = async (id: string) => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      await deleteFlashcardRequest(id);
      setCards((prev) => prev.filter((card) => card.id !== id));
      setSessionQueue((prev) => prev.filter((item) => item !== id));
      setNotice("Card deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete flashcard."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBulkImport = async (items: FlashcardInput[]): Promise<boolean> => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const { createdCount, cards: createdCards } =
        await bulkImportFlashcardsRequest(items);
      const updated = [...createdCards, ...cards];
      const now = new Date();
      setNowMs(now.getTime());
      setCards(updated);
      resetQueueState(updated, trackFilter, domainFilter, reviewAhead, now);
      setNotice(`Imported ${createdCount} ${createdCount === 1 ? "card" : "cards"}.`);
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to bulk import flashcards."
      );
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApkgImport = async (
    file: File,
    options: ApkgImportOptions
  ): Promise<boolean> => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const result = await importApkgRequest(file, options);
      const updated = [...result.cards, ...cards];
      const now = new Date();
      setNowMs(now.getTime());
      setCards(updated);
      resetQueueState(updated, trackFilter, domainFilter, reviewAhead, now);
      const details: string[] = [];
      if (result.mediaUploaded > 0) {
        details.push(
          `${result.mediaUploaded} media ${result.mediaUploaded === 1 ? "file" : "files"}`
        );
      }
      if (result.skippedDuplicates > 0) {
        details.push(`${result.skippedDuplicates} duplicates skipped`);
      }
      const suffix = details.length > 0 ? ` (${details.join(", ")})` : "";
      setNotice(
        `Imported ${result.createdCount} ${result.createdCount === 1 ? "card" : "cards"}${suffix}.`
      );
      return true;
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to import .apkg archive."
      );
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeckAction = async (payload: DeckActionPayload) => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);
    try {
      const data = await deckActionRequest(payload);
      const now = new Date();
      setNowMs(now.getTime());
      setCards(data.cards);
      setTodayStats(data.todayStats);

      let nextTrack = trackFilter;
      let nextDomain = domainFilter;
      let nextReviewAhead = reviewAhead;

      if (payload.action === "clear-all") {
        nextTrack = "ALL";
        nextDomain = "ALL";
        nextReviewAhead = false;
      } else if (
        payload.action === "delete-domain" &&
        trackFilter === payload.track &&
        domainFilter === payload.domain
      ) {
        nextDomain = "ALL";
      }

      setTrackFilter(nextTrack);
      setDomainFilter(nextDomain);
      setReviewAhead(nextReviewAhead);
      resetQueueState(data.cards, nextTrack, nextDomain, nextReviewAhead, now);

      const label = data.affectedCount === 1 ? "card" : "cards";
      if (payload.action === "clear-all") {
        setNotice(`Cleared all ${data.affectedCount} ${label}.`);
      } else if (payload.action === "delete-domain") {
        setNotice(
          `Deleted ${payload.domain} (${data.affectedCount} ${label}).`
        );
      } else {
        setNotice(
          `Reset progress for ${payload.domain} (${data.affectedCount} ${label}).`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update deck."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!mounted || loading) {
    return (
      <div className="space-y-6">
        <div className="h-16 border-b border-[var(--border-subtle)] pb-4">
          <div className="h-6 w-48 rounded bg-[var(--surface-muted)]" />
        </div>
        <div className="mx-auto h-64 max-w-2xl rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]" />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Editorial Header + Anki Telemetry */}
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Spaced-Repetition Deck
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Anki-style SM-2 review queue for Cisco CCNA and AWS CLF-C02.
          </p>
        </div>

        <dl className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums sm:gap-5">
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              New
            </dt>
            <dd className="text-sm font-semibold text-[var(--accent-ccna)]">
              {telemetry.newCount}
            </dd>
          </div>
          <div className="h-6 w-px bg-[var(--border-subtle)]" />
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Learn
            </dt>
            <dd className="text-sm font-semibold text-[var(--accent-aws)]">
              {telemetry.learningCount}
            </dd>
          </div>
          <div className="h-6 w-px bg-[var(--border-subtle)]" />
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Due
            </dt>
            <dd className="text-sm font-semibold text-[var(--accent-drill)]">
              {telemetry.dueCount}
            </dd>
          </div>
          <div className="h-6 w-px bg-[var(--border-subtle)]" />
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Done Today
            </dt>
            <dd className="text-sm font-semibold text-[var(--foreground)]">
              {todayStats.reviewedCount}
            </dd>
          </div>
        </dl>
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--accent-aws)]/40 bg-[var(--surface)] px-4 py-3 text-xs text-[var(--foreground)]"
        >
          <span>{error}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadFromServer()}
              className="rounded border border-[var(--border-subtle)] px-2.5 py-1 font-medium hover:bg-[var(--surface-muted)]"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {notice && !error && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)]/45 px-4 py-2 text-xs text-[var(--muted)]"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="hover:text-[var(--foreground)]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Control Strip: Track/Domain Filters (Review) + Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {viewMode === "review" ? (
            <>
              <div
                role="tablist"
                aria-label="Filter by certification track"
                className="flex items-center border-b border-[var(--border-subtle)]"
              >
                {TRACK_TABS.map(({ value, label }) => {
                  const active = trackFilter === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleTrackChange(value)}
                      className={`relative px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? "text-[var(--foreground)]"
                          : "text-[var(--muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      <span>{label}</span>
                      {active && (
                        <motion.span
                          layoutId="flashcard-track-underline"
                          transition={
                            prefersReduced
                              ? { duration: 0 }
                              : { type: "spring", stiffness: 420, damping: 34 }
                          }
                          className="absolute inset-x-1 -bottom-px h-0.5 bg-[var(--foreground)]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="domain-filter" className="sr-only">
                  Filter by exam domain
                </label>
                <select
                  id="domain-filter"
                  value={domainFilter}
                  onChange={(e) => handleDomainChange(e.target.value)}
                  className="min-h-[38px] rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-2.5 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-xs"
                >
                  <option value="ALL">All Domains</option>
                  {availableDomains.map((domain) => (
                    <option key={domain} value={domain}>
                      {domain}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <p className="font-mono text-xs text-[var(--muted)]">
              {viewMode === "decks"
                ? "Deck Overview"
                : `Browser & Import · ${cards.length} total`}
            </p>
          )}
        </div>

        <div className="inline-flex self-start rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 sm:self-auto">
          {(
            [
              { value: "decks", label: "Decks" },
              { value: "review", label: "Review" },
              { value: "manage", label: `Manage Deck (${cards.length})` },
            ] as const
          ).map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => {
                setManageInitialPanel("none");
                setQuickEditOpen(false);
                setViewMode(mode.value);
              }}
              className={`min-h-[36px] rounded px-3 text-xs font-medium transition-colors ${
                viewMode === mode.value
                  ? "bg-[var(--foreground)] text-[var(--surface)]"
                  : "text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      {viewMode === "decks" && (
        <DeckOverview
          cards={cards}
          nowMs={nowMs}
          relearningIds={relearningIds}
          onStudyDeck={handleStudyDeck}
          onOpenManage={(panel) => {
            setManageInitialPanel(panel ?? "none");
            setViewMode("manage");
          }}
        />
      )}

      {viewMode === "review" && (
        <ReviewCardStage
          card={activeCard}
          queueIndex={safeIndex}
          queueTotal={validQueue.length}
          isRelearning={activeCard ? relearningIds.has(activeCard.id) : false}
          revealed={revealed}
          isSubmitting={isSubmitting}
          pendingRating={pendingRating}
          transitionDir={cardTransitionDir}
          cardTurnKey={cardTurnKey}
          matchInput={matchInput}
          onMatchInputChange={setMatchInput}
          onReveal={() => setRevealed(true)}
          onRate={(rating) => void handleRate(rating)}
          onNavigate={handleNavigate}
          onBury={() =>
            activeCard && void handleCardAction(activeCard.id, "bury")
          }
          onSuspend={() =>
            activeCard && void handleCardAction(activeCard.id, "suspend")
          }
          quickEditOpen={quickEditOpen}
          onQuickEditToggle={setQuickEditOpen}
          onQuickEditSave={handleUpdateCard}
          lastUndoLabel={lastUndo?.label ?? null}
          onUndo={() => void handleUndo()}
          todayStats={todayStats}
          totalMatchingCards={matchingActiveCards.length}
          hasFilters={trackFilter !== "ALL" || domainFilter !== "ALL"}
          onClearFilters={handleClearFilters}
          onReviewAhead={handleReviewAhead}
          onOpenAddCard={() => {
            setManageInitialPanel("create");
            setViewMode("manage");
          }}
        />
      )}

      {viewMode === "manage" && (
        <DeckManager
          cards={cards}
          nowMs={nowMs}
          isSubmitting={isSubmitting}
          initialPanel={manageInitialPanel}
          onCreateCard={handleCreateCard}
          onUpdateCard={handleUpdateCard}
          onDeleteCard={handleDeleteCard}
          onCardAction={handleCardAction}
          onBulkImport={handleBulkImport}
          onApkgImport={handleApkgImport}
          onDeckAction={handleDeckAction}
        />
      )}
    </div>
  );
}
