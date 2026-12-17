"use client";

import { useState } from "react";
import { Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { formatInterval, isCardDue } from "@/lib/sm2";
import {
  DEFAULT_DOMAINS,
  type CardType,
  type CertTrack,
  type Flashcard,
  type FlashcardInput,
} from "@/lib/flashcards-store";

interface DeckManagerProps {
  cards: Flashcard[];
  nowMs: number;
  initialCreateOpen?: boolean;
  onCreateCard: (input: FlashcardInput) => void;
  onUpdateCard: (id: string, input: FlashcardInput) => void;
  onDeleteCard: (id: string) => void;
  onResetDeck: () => void;
}

const EMPTY_FORM: FlashcardInput = {
  track: "CCNA",
  domain: DEFAULT_DOMAINS.CCNA[0],
  type: "standard",
  prompt: "",
  answer: "",
  note: "",
};

export function DeckManager({
  cards,
  nowMs,
  initialCreateOpen = false,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
  onResetDeck,
}: DeckManagerProps) {
  const [search, setSearch] = useState("");
  const [formOpen, setFormOpen] = useState(initialCreateOpen);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FlashcardInput>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const openNewForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setFormOpen(true);
  };

  const openEditForm = (card: Flashcard) => {
    setEditingId(card.id);
    setForm({
      track: card.track,
      domain: card.domain,
      type: card.type,
      prompt: card.prompt,
      answer: card.answer,
      note: card.note ?? "",
    });
    setError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.domain.trim() || !form.prompt.trim() || !form.answer.trim()) {
      setError("Domain, prompt, and answer are required.");
      return;
    }

    if (editingId) {
      onUpdateCard(editingId, form);
    } else {
      onCreateCard(form);
    }
    closeForm();
  };

  const handleDelete = (card: Flashcard) => {
    if (
      window.confirm(
        `Delete this ${card.track} card?\n\n"${card.prompt.slice(0, 80)}"`
      )
    ) {
      onDeleteCard(card.id);
      if (editingId === card.id) {
        closeForm();
      }
    }
  };

  const handleReset = () => {
    if (
      window.confirm(
        "Reset deck to the 16-card CCNA & AWS starter deck? Your custom cards and review progress will be replaced."
      )
    ) {
      onResetDeck();
      closeForm();
    }
  };

  const query = search.trim().toLowerCase();
  const filteredCards = cards.filter((card) => {
    if (!query) return true;
    return (
      card.prompt.toLowerCase().includes(query) ||
      card.answer.toLowerCase().includes(query) ||
      card.domain.toLowerCase().includes(query) ||
      card.track.toLowerCase().includes(query)
    );
  });

  const now = new Date(nowMs);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]"
          />
          <label htmlFor="deck-search" className="sr-only">
            Search cards
          </label>
          <input
            id="deck-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompt, answer, or domain..."
            className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] pl-9 pr-3 text-base text-[var(--foreground)] placeholder:text-[var(--muted)]/75 focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md bg-[var(--foreground)] px-3.5 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Card</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Starter Deck</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Inline Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <h2 className="text-sm font-semibold text-[var(--foreground)]">
              {editingId ? "Edit Flashcard" : "Add Flashcard"}
            </h2>
            <button
              type="button"
              onClick={closeForm}
              aria-label="Close form"
              className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="card-track"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Track
              </label>
              <select
                id="card-track"
                value={form.track}
                onChange={(e) => {
                  const nextTrack = e.target.value as CertTrack;
                  setForm((prev) => ({
                    ...prev,
                    track: nextTrack,
                    domain: DEFAULT_DOMAINS[nextTrack][0],
                  }));
                }}
                className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
              >
                <option value="CCNA">CCNA</option>
                <option value="AWS">AWS CLF-C02</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="card-domain"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Exam Domain
              </label>
              <input
                id="card-domain"
                type="text"
                list="domain-suggestions"
                value={form.domain}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, domain: e.target.value }))
                }
                placeholder="e.g. IP Connectivity"
                className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
              />
              <datalist id="domain-suggestions">
                {DEFAULT_DOMAINS[form.track].map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="card-type"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Mode
              </label>
              <select
                id="card-type"
                value={form.type}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    type: e.target.value as CardType,
                  }))
                }
                className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
              >
                <option value="standard">Standard Q&amp;A</option>
                <option value="match">Command / Service Match</option>
              </select>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="card-prompt"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Prompt
              </label>
              <textarea
                id="card-prompt"
                rows={3}
                value={form.prompt}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, prompt: e.target.value }))
                }
                placeholder="Question or CLI/AWS scenario..."
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="card-answer"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Answer {form.type === "match" ? "(Exact Command / Service)" : ""}
              </label>
              <textarea
                id="card-answer"
                rows={3}
                value={form.answer}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, answer: e.target.value }))
                }
                placeholder={
                  form.type === "match"
                    ? "e.g. show ip route"
                    : "Concise, testable answer..."
                }
                className={`w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm ${
                  form.type === "match" ? "font-mono" : ""
                }`}
              />
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <label
              htmlFor="card-note"
              className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
            >
              Optional Note
            </label>
            <input
              id="card-note"
              type="text"
              value={form.note ?? ""}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, note: e.target.value }))
              }
              placeholder="Exam tip, port number, or troubleshooting context..."
              className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
            />
          </div>

          {error && (
            <p role="alert" className="mt-3 text-xs font-medium text-[var(--accent-aws)]">
              {error}
            </p>
          )}

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90"
            >
              {editingId ? "Save Changes" : "Create Card"}
            </button>
            <button
              type="button"
              onClick={closeForm}
              className="inline-flex min-h-[42px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Card Index */}
      <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/55 px-4 py-2.5 text-xs text-[var(--muted)]">
          <span className="font-medium">Deck Index</span>
          <span className="font-mono tabular-nums">
            {filteredCards.length} / {cards.length} cards
          </span>
        </div>

        {filteredCards.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-[var(--muted)]">
            No cards match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {filteredCards.map((card) => {
              const due = isCardDue({ nextReviewAt: new Date(card.nextReviewAt) }, now);
              const trackColor =
                card.track === "CCNA"
                  ? "text-[var(--accent-ccna)]"
                  : "text-[var(--accent-aws)]";
              return (
                <li
                  key={card.id}
                  className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-mono font-medium ${trackColor}`}>
                        {card.track}
                      </span>
                      <span className="text-[var(--muted)]">{card.domain}</span>
                      <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                        {card.type === "match" ? "Match" : "Q&A"}
                      </span>
                    </div>
                    <p className="truncate text-sm font-medium text-[var(--foreground)]">
                      {card.prompt}
                    </p>
                    <p
                      className={`truncate text-xs text-[var(--muted)] ${
                        card.type === "match" ? "font-mono" : ""
                      }`}
                    >
                      {card.answer}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left font-mono text-[11px] tabular-nums sm:text-right">
                      <p
                        className={
                          due
                            ? "font-medium text-[var(--accent-drill)]"
                            : "text-[var(--muted)]"
                        }
                      >
                        {due
                          ? card.repetitions === 0
                            ? "New"
                            : "Due now"
                          : `In ${formatInterval(card.intervalDays)}`}
                      </p>
                      <p className="text-[var(--muted)]">
                        EF {card.easeFactor.toFixed(2)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditForm(card)}
                        aria-label={`Edit card: ${card.prompt}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(card)}
                        aria-label={`Delete card: ${card.prompt}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--muted)] transition-colors hover:border-[var(--accent-aws)] hover:text-[var(--accent-aws)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
