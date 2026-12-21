"use client";

import { ArrowRight, Plus, Upload } from "lucide-react";
import { classifyCardBucket } from "@/lib/sm2";
import type { CertTrack, Flashcard } from "@/lib/flashcards-store";

interface DeckOverviewProps {
  cards: Flashcard[];
  nowMs: number;
  relearningIds: Set<string>;
  onStudyDeck: (track: "ALL" | CertTrack, domain: string) => void;
  onOpenManage: (panel?: "none" | "create" | "apkg") => void;
}

interface BucketCounts {
  newCount: number;
  learningCount: number;
  dueCount: number;
  suspendedCount: number;
  totalCount: number;
}

function emptyCounts(): BucketCounts {
  return {
    newCount: 0,
    learningCount: 0,
    dueCount: 0,
    suspendedCount: 0,
    totalCount: 0,
  };
}

function addToCounts(counts: BucketCounts, bucket: ReturnType<typeof classifyCardBucket>) {
  counts.totalCount += 1;
  if (bucket === "new") counts.newCount += 1;
  else if (bucket === "learning") counts.learningCount += 1;
  else if (bucket === "due") counts.dueCount += 1;
  else if (bucket === "suspended") counts.suspendedCount += 1;
}

const TRACK_META: Array<{
  track: CertTrack;
  label: string;
  dotClass: string;
  textClass: string;
}> = [
  {
    track: "CCNA",
    label: "Cisco CCNA",
    dotClass: "bg-[var(--accent-ccna)]",
    textClass: "text-[var(--accent-ccna)]",
  },
  {
    track: "AWS",
    label: "AWS CLF-C02",
    dotClass: "bg-[var(--accent-aws)]",
    textClass: "text-[var(--accent-aws)]",
  },
];

export function DeckOverview({
  cards,
  nowMs,
  relearningIds,
  onStudyDeck,
  onOpenManage,
}: DeckOverviewProps) {
  const now = new Date(nowMs);

  const byTrack = new Map<
    CertTrack,
    { totals: BucketCounts; domains: Map<string, BucketCounts> }
  >();
  const grandTotal = emptyCounts();

  for (const meta of TRACK_META) {
    byTrack.set(meta.track, { totals: emptyCounts(), domains: new Map() });
  }

  for (const card of cards) {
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

    addToCounts(grandTotal, bucket);

    const group = byTrack.get(card.track);
    if (!group) continue;
    addToCounts(group.totals, bucket);

    const domainCounts = group.domains.get(card.domain) ?? emptyCounts();
    addToCounts(domainCounts, bucket);
    group.domains.set(card.domain, domainCounts);
  }

  const totalActionable =
    grandTotal.newCount + grandTotal.learningCount + grandTotal.dueCount;

  return (
    <div className="space-y-5">
      {/* Quick action strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--muted)]">
          Select a track or domain deck to begin reviewing.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onStudyDeck("ALL", "ALL")}
            disabled={grandTotal.totalCount === 0}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <span>
              {totalActionable > 0
                ? `Study All Due (${totalActionable})`
                : "Review All Cards"}
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onOpenManage("create")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Card</span>
          </button>
        </div>
      </div>

      {/* Deck tree table */}
      <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="grid grid-cols-12 items-center border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/55 px-4 py-2.5 text-[11px] font-medium text-[var(--muted)]">
          <span className="col-span-6 sm:col-span-7">Deck</span>
          <span className="col-span-2 text-right font-mono uppercase tracking-wider sm:col-span-1">
            New
          </span>
          <span className="col-span-2 text-right font-mono uppercase tracking-wider">
            Learn
          </span>
          <span className="col-span-2 text-right font-mono uppercase tracking-wider">
            Due
          </span>
        </div>

        {cards.length === 0 ? (
          <div className="space-y-4 px-4 py-10 text-center">
            <p className="text-sm text-[var(--muted)]">
              No flashcards yet. Import an Anki <span className="font-mono">.apkg</span> deck or create your first card.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onOpenManage("apkg")}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import .apkg</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenManage("create")}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Card</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {TRACK_META.map(({ track, label, dotClass, textClass }) => {
              const group = byTrack.get(track);
              if (!group || group.totals.totalCount === 0) return null;

              const sortedDomains = Array.from(group.domains.entries()).sort(
                ([a], [b]) => a.localeCompare(b)
              );

              return (
                <section key={track} aria-label={label}>
                  <button
                    type="button"
                    onClick={() => onStudyDeck(track, "ALL")}
                    className="grid w-full grid-cols-12 items-center bg-[var(--surface-muted)]/25 px-4 py-3 text-left transition-colors hover:bg-[var(--surface-muted)]/60"
                  >
                    <div className="col-span-6 flex min-w-0 items-center gap-2 sm:col-span-7">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                      <span className="truncate text-sm font-semibold text-[var(--foreground)]">
                        {label}
                      </span>
                      <span className={`hidden font-mono text-[11px] sm:inline ${textClass}`}>
                        {group.totals.totalCount} cards
                      </span>
                    </div>
                    <span className="col-span-2 text-right font-mono text-xs font-semibold tabular-nums text-[var(--accent-ccna)] sm:col-span-1">
                      {group.totals.newCount}
                    </span>
                    <span className="col-span-2 text-right font-mono text-xs font-semibold tabular-nums text-[var(--accent-aws)]">
                      {group.totals.learningCount}
                    </span>
                    <span className="col-span-2 text-right font-mono text-xs font-semibold tabular-nums text-[var(--accent-drill)]">
                      {group.totals.dueCount}
                    </span>
                  </button>

                  <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                    {sortedDomains.map(([domain, counts]) => (
                      <li key={`${track}-${domain}`}>
                        <button
                          type="button"
                          onClick={() => onStudyDeck(track, domain)}
                          className="grid min-h-[46px] w-full grid-cols-12 items-center px-4 py-2.5 text-left transition-colors hover:bg-[var(--surface-muted)]/40"
                        >
                          <div className="col-span-6 min-w-0 pl-4 sm:col-span-7">
                            <p className="truncate text-sm text-[var(--foreground)]">
                              {domain}
                            </p>
                            <p className="font-mono text-[10px] text-[var(--muted)]">
                              {counts.totalCount} total
                              {counts.suspendedCount > 0 &&
                                ` · ${counts.suspendedCount} suspended`}
                            </p>
                          </div>
                          <span
                            className={`col-span-2 text-right font-mono text-xs tabular-nums sm:col-span-1 ${
                              counts.newCount > 0
                                ? "font-medium text-[var(--accent-ccna)]"
                                : "text-[var(--muted)]/55"
                            }`}
                          >
                            {counts.newCount}
                          </span>
                          <span
                            className={`col-span-2 text-right font-mono text-xs tabular-nums ${
                              counts.learningCount > 0
                                ? "font-medium text-[var(--accent-aws)]"
                                : "text-[var(--muted)]/55"
                            }`}
                          >
                            {counts.learningCount}
                          </span>
                          <span
                            className={`col-span-2 text-right font-mono text-xs tabular-nums ${
                              counts.dueCount > 0
                                ? "font-medium text-[var(--accent-drill)]"
                                : "text-[var(--muted)]/55"
                            }`}
                          >
                            {counts.dueCount}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
