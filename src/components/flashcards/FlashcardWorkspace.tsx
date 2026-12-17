"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { isCardDue, scheduleNextReview, type RecallRating } from "@/lib/sm2";
import {
  createFlashcard,
  getTodayKey,
  loadCards,
  loadTodayStats,
  resetStarterDeck,
  saveCards,
  saveTodayStats,
  type CertTrack,
  type DailyReviewStats,
  type Flashcard,
  type FlashcardInput,
} from "@/lib/flashcards-store";
import { ReviewCardStage } from "@/components/flashcards/ReviewCardStage";
import { DeckManager } from "@/components/flashcards/DeckManager";

type TrackFilter = "ALL" | CertTrack;
type ViewMode = "review" | "manage";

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
    if (trackFilter !== "ALL" && card.track !== trackFilter) return false;
    if (domainFilter !== "ALL" && card.domain !== domainFilter) return false;
    return true;
  });

  const eligible = reviewAhead
    ? matching
    : matching.filter((card) =>
        isCardDue({ nextReviewAt: new Date(card.nextReviewAt) }, now)
      );

  // Due/reviewed cards sorted oldest-due first, then brand-new cards
  return [...eligible]
    .sort((a, b) => {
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
  const [nowMs, setNowMs] = useState(0);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [todayStats, setTodayStats] = useState<DailyReviewStats>({
    dateKey: "",
    reviewedCount: 0,
    againCount: 0,
  });

  const [trackFilter, setTrackFilter] = useState<TrackFilter>("ALL");
  const [domainFilter, setDomainFilter] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<ViewMode>("review");
  const [openCreateOnManage, setOpenCreateOnManage] = useState(false);
  const [reviewAhead, setReviewAhead] = useState(false);

  const [sessionQueue, setSessionQueue] = useState<string[]>([]);
  const [relearningIds, setRelearningIds] = useState<Set<string>>(
    () => new Set()
  );
  const [queueIndex, setQueueIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [matchInput, setMatchInput] = useState("");

  useEffect(() => {
    const now = new Date();
    const initialCards = loadCards();
    const initialStats = loadTodayStats(now);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNowMs(now.getTime());
    setCards(initialCards);
    setTodayStats(initialStats);
    setSessionQueue(buildQueueIds(initialCards, "ALL", "ALL", false, now));
    setMounted(true);
  }, []);

  const resetQueueState = useCallback(
    (
      nextCards: Flashcard[],
      nextTrack: TrackFilter,
      nextDomain: string,
      nextReviewAhead: boolean
    ) => {
      setSessionQueue(
        buildQueueIds(nextCards, nextTrack, nextDomain, nextReviewAhead)
      );
      setRelearningIds(new Set());
      setQueueIndex(0);
      setRevealed(false);
      setMatchInput("");
    },
    []
  );

  const availableDomains = useMemo(() => {
    const set = new Set<string>();
    for (const card of cards) {
      if (trackFilter === "ALL" || card.track === trackFilter) {
        set.add(card.domain);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cards, trackFilter]);

  const matchingCards = useMemo(() => {
    return cards.filter((card) => {
      if (trackFilter !== "ALL" && card.track !== trackFilter) return false;
      if (domainFilter !== "ALL" && card.domain !== domainFilter) return false;
      return true;
    });
  }, [cards, trackFilter, domainFilter]);

  const telemetry = useMemo(() => {
    if (!mounted) return { dueCount: 0, newCount: 0 };
    const now = new Date(nowMs);
    let dueCount = 0;
    let newCount = 0;
    for (const card of matchingCards) {
      if (card.repetitions === 0) {
        newCount += 1;
      }
      if (isCardDue({ nextReviewAt: new Date(card.nextReviewAt) }, now)) {
        dueCount += 1;
      }
    }
    return { dueCount, newCount };
  }, [matchingCards, mounted, nowMs]);

  const cardById = useMemo(
    () => new Map(cards.map((card) => [card.id, card])),
    [cards]
  );

  const validQueue = useMemo(
    () => sessionQueue.filter((id) => cardById.has(id)),
    [sessionQueue, cardById]
  );

  const safeIndex =
    validQueue.length === 0 ? 0 : Math.min(queueIndex, validQueue.length - 1);
  const activeCard =
    validQueue.length > 0 ? (cardById.get(validQueue[safeIndex]) ?? null) : null;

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
      setQueueIndex(
        (prev) => (prev + direction + validQueue.length) % validQueue.length
      );
      setRevealed(false);
      setMatchInput("");
    },
    [validQueue.length]
  );

  const handleRate = useCallback(
    (rating: RecallRating) => {
      if (!activeCard) return;

      const now = new Date();
      setNowMs(now.getTime());
      const result = scheduleNextReview(
        {
          intervalDays: activeCard.intervalDays,
          easeFactor: activeCard.easeFactor,
          repetitions: activeCard.repetitions,
          nextReviewAt: new Date(activeCard.nextReviewAt),
        },
        rating,
        now
      );

      const updatedCards = cards.map((card) =>
        card.id === activeCard.id
          ? {
              ...card,
              intervalDays: result.intervalDays,
              easeFactor: result.easeFactor,
              repetitions: result.repetitions,
              nextReviewAt: result.nextReviewAt.toISOString(),
            }
          : card
      );
      setCards(updatedCards);
      saveCards(updatedCards);

      const todayKey = getTodayKey(now);
      const nextStats: DailyReviewStats = {
        dateKey: todayKey,
        reviewedCount:
          (todayStats.dateKey === todayKey ? todayStats.reviewedCount : 0) + 1,
        againCount:
          (todayStats.dateKey === todayKey ? todayStats.againCount : 0) +
          (rating === 1 ? 1 : 0),
      };
      setTodayStats(nextStats);
      saveTodayStats(nextStats);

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

      setSessionQueue(nextQueue);
      setRelearningIds(nextRelearning);
      setQueueIndex(
        nextQueue.length === 0 ? 0 : Math.min(safeIndex, nextQueue.length - 1)
      );
      setRevealed(false);
      setMatchInput("");
    },
    [activeCard, cards, relearningIds, safeIndex, todayStats, validQueue]
  );

  // Keyboard-first study shortcuts: Space to reveal, 1-4 to rate, Left/Right to browse
  useEffect(() => {
    if (!mounted || viewMode !== "review" || !activeCard) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.code === "Space") {
        event.preventDefault();
        if (!revealed) {
          setRevealed(true);
        }
        return;
      }

      if (
        revealed &&
        (event.key === "1" ||
          event.key === "2" ||
          event.key === "3" ||
          event.key === "4")
      ) {
        event.preventDefault();
        handleRate(Number(event.key) as RecallRating);
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        handleNavigate(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleNavigate(-1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mounted, viewMode, activeCard, revealed, handleRate, handleNavigate]);

  const handleCreateCard = (input: FlashcardInput) => {
    const newCard = createFlashcard(input);
    const updated = [newCard, ...cards];
    setCards(updated);
    saveCards(updated);
    resetQueueState(updated, trackFilter, domainFilter, reviewAhead);
  };

  const handleUpdateCard = (id: string, input: FlashcardInput) => {
    const trimmedNote = input.note?.trim();
    const updated = cards.map((card) =>
      card.id === id
        ? {
            ...card,
            track: input.track,
            domain: input.domain.trim(),
            type: input.type,
            prompt: input.prompt.trim(),
            answer: input.answer.trim(),
            note: trimmedNote ? trimmedNote : undefined,
          }
        : card
    );
    setCards(updated);
    saveCards(updated);
  };

  const handleDeleteCard = (id: string) => {
    const updated = cards.filter((card) => card.id !== id);
    setCards(updated);
    saveCards(updated);
    setSessionQueue((prev) => prev.filter((item) => item !== id));
  };

  const handleResetDeck = () => {
    const fresh = resetStarterDeck();
    setCards(fresh);
    setTrackFilter("ALL");
    setDomainFilter("ALL");
    setReviewAhead(false);
    resetQueueState(fresh, "ALL", "ALL", false);
  };

  if (!mounted) {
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
      {/* Editorial Header + Telemetry */}
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-5 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--foreground)] sm:text-3xl">
            Spaced-Repetition Deck
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Anki-style SM-2 review queue for Cisco CCNA and AWS CLF-C02.
          </p>
        </div>

        <dl className="flex items-center gap-5 font-mono text-xs tabular-nums">
          <div>
            <dt className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
              Due
            </dt>
            <dd className="text-sm font-semibold text-[var(--foreground)]">
              {telemetry.dueCount}
            </dd>
          </div>
          <div className="h-6 w-px bg-[var(--border-subtle)]" />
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
              Done Today
            </dt>
            <dd className="text-sm font-semibold text-[var(--accent-drill)]">
              {todayStats.reviewedCount}
            </dd>
          </div>
        </dl>
      </section>

      {/* Control Strip: Track Tabs, Domain Filter, Mode Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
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

          {viewMode === "review" && (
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
          )}
        </div>

        <div className="inline-flex self-start rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5 sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setOpenCreateOnManage(false);
              setViewMode("review");
            }}
            className={`min-h-[36px] rounded px-3 text-xs font-medium transition-colors ${
              viewMode === "review"
                ? "bg-[var(--foreground)] text-[var(--surface)]"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Review
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenCreateOnManage(false);
              setViewMode("manage");
            }}
            className={`min-h-[36px] rounded px-3 text-xs font-medium transition-colors ${
              viewMode === "manage"
                ? "bg-[var(--foreground)] text-[var(--surface)]"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Manage Deck ({cards.length})
          </button>
        </div>
      </div>

      {/* Main Content */}
      {viewMode === "review" ? (
        <ReviewCardStage
          card={activeCard}
          queueIndex={safeIndex}
          queueTotal={validQueue.length}
          isRelearning={activeCard ? relearningIds.has(activeCard.id) : false}
          revealed={revealed}
          matchInput={matchInput}
          onMatchInputChange={setMatchInput}
          onReveal={() => setRevealed(true)}
          onRate={handleRate}
          onNavigate={handleNavigate}
          todayStats={todayStats}
          totalMatchingCards={matchingCards.length}
          hasFilters={trackFilter !== "ALL" || domainFilter !== "ALL"}
          onClearFilters={handleClearFilters}
          onReviewAhead={handleReviewAhead}
          onOpenAddCard={() => {
            setOpenCreateOnManage(true);
            setViewMode("manage");
          }}
        />
      ) : (
        <DeckManager
          cards={cards}
          nowMs={nowMs}
          initialCreateOpen={openCreateOnManage}
          onCreateCard={handleCreateCard}
          onUpdateCard={handleUpdateCard}
          onDeleteCard={handleDeleteCard}
          onResetDeck={handleResetDeck}
        />
      )}
    </div>
  );
}
