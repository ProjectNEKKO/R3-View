"use client";

import { useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  Download,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { extractClozeSummary, hasClozeTokens } from "@/lib/cloze";
import { exportCardsToTsv, parseBulkCards } from "@/lib/flashcards-import";
import { formatInterval, isCardDue } from "@/lib/sm2";
import {
  DEFAULT_DOMAINS,
  type CardActionType,
  type CardType,
  type CertTrack,
  type Flashcard,
  type FlashcardInput,
} from "@/lib/flashcards-store";

interface DeckManagerProps {
  cards: Flashcard[];
  nowMs: number;
  isSubmitting: boolean;
  initialCreateOpen?: boolean;
  onCreateCard: (input: FlashcardInput) => Promise<void>;
  onUpdateCard: (id: string, input: FlashcardInput) => Promise<void>;
  onDeleteCard: (id: string) => Promise<void>;
  onCardAction: (id: string, action: CardActionType) => Promise<void>;
  onBulkImport: (items: FlashcardInput[]) => Promise<boolean>;
  onResetDeck: () => Promise<void>;
}

type StatusFilter = "all" | "active" | "suspended";

const EMPTY_FORM: FlashcardInput = {
  track: "CCNA",
  domain: DEFAULT_DOMAINS.CCNA[0],
  type: "standard",
  prompt: "",
  answer: "",
  note: "",
};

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

function domainKey(track: CertTrack, domain: string): string {
  return `${track}::${domain}`;
}

function modeBadge(type: CardType): string {
  if (type === "match") return "Match";
  if (type === "cloze") return "Cloze";
  return "Q&A";
}

export function DeckManager({
  cards,
  nowMs,
  isSubmitting,
  initialCreateOpen = false,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
  onCardAction,
  onBulkImport,
  onResetDeck,
}: DeckManagerProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [formOpen, setFormOpen] = useState(initialCreateOpen);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FlashcardInput>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [expandedDomains, setExpandedDomains] = useState<Set<string>>(
    () => new Set()
  );
  const formRef = useRef<HTMLFormElement | null>(null);

  const [importOpen, setImportOpen] = useState(false);
  const [importTrack, setImportTrack] = useState<CertTrack>("CCNA");
  const [importDomain, setImportDomain] = useState(DEFAULT_DOMAINS.CCNA[0]);
  const [importType, setImportType] = useState<CardType>("standard");
  const [importText, setImportText] = useState("");

  const parsedImport = useMemo(
    () =>
      importOpen && importText.trim()
        ? parseBulkCards(importText, {
            track: importTrack,
            domain: importDomain,
            type: importType,
          })
        : { items: [], errors: [] },
    [importOpen, importText, importTrack, importDomain, importType]
  );

  const scrollToForm = () => {
    window.requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };

  const openNewForm = () => {
    openNewFormFor();
  };

  const openNewFormFor = (track?: CertTrack, domain?: string) => {
    setImportOpen(false);
    setEditingId(null);
    setForm(
      track && domain
        ? { ...EMPTY_FORM, track, domain }
        : EMPTY_FORM
    );
    setError(null);
    setFormOpen(true);
    scrollToForm();
  };

  const openEditForm = (card: Flashcard) => {
    setImportOpen(false);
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
    scrollToForm();
  };

  const toggleDomain = (key: string) => {
    setExpandedDomains((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const domain = form.domain.trim();
    const prompt = form.prompt.trim();
    let answer = form.answer.trim();

    if (!domain || !prompt) {
      setError("Domain and prompt are required.");
      return;
    }

    if (form.type === "cloze") {
      if (!hasClozeTokens(prompt)) {
        setError("Cloze prompt must include at least one {{answer}} blank.");
        return;
      }
      if (!answer) {
        answer = extractClozeSummary(prompt);
      }
    } else if (!answer) {
      setError("Answer is required.");
      return;
    }

    const payload: FlashcardInput = { ...form, domain, prompt, answer };
    if (editingId) {
      await onUpdateCard(editingId, payload);
    } else {
      await onCreateCard(payload);
    }
    closeForm();
  };

  const handleDelete = (card: Flashcard) => {
    if (
      window.confirm(
        `Delete this ${card.track} card?\n\n"${card.prompt.slice(0, 80)}"`
      )
    ) {
      void onDeleteCard(card.id);
      if (editingId === card.id) {
        closeForm();
      }
    }
  };

  const handleResetProgress = (card: Flashcard) => {
    if (
      window.confirm(
        `Reset review progress for this ${card.track} card back to New?`
      )
    ) {
      void onCardAction(card.id, "reset");
    }
  };

  const handleReset = () => {
    if (
      window.confirm(
        "Reset deck to the starter CCNA & AWS deck? Your custom cards and review progress will be replaced."
      )
    ) {
      void onResetDeck();
      closeForm();
      setImportOpen(false);
    }
  };

  const handleExportTsv = () => {
    const tsv = exportCardsToTsv(cards);
    const blob = new Blob([tsv], { type: "text/tab-separated-values;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "r3-view-flashcards.tsv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importDomain.trim() || parsedImport.items.length === 0) return;
    const ok = await onBulkImport(parsedImport.items);
    if (ok) {
      setImportText("");
      setImportOpen(false);
    }
  };

  const query = search.trim().toLowerCase();
  const suspendedCount = cards.filter((c) => c.suspended).length;
  const filteredCards = cards.filter((card) => {
    if (statusFilter === "active" && card.suspended) return false;
    if (statusFilter === "suspended" && !card.suspended) return false;
    if (!query) return true;
    return (
      card.prompt.toLowerCase().includes(query) ||
      card.answer.toLowerCase().includes(query) ||
      card.domain.toLowerCase().includes(query) ||
      card.track.toLowerCase().includes(query)
    );
  });

  const now = new Date(nowMs);

  const groupedTracks = useMemo(() => {
    const map = new Map<CertTrack, Map<string, Flashcard[]>>();
    for (const meta of TRACK_META) {
      map.set(meta.track, new Map());
    }
    for (const card of filteredCards) {
      const domains = map.get(card.track);
      if (!domains) continue;
      const list = domains.get(card.domain) ?? [];
      list.push(card);
      domains.set(card.domain, list);
    }

    return TRACK_META.map((meta) => {
      const domainMap = map.get(meta.track) ?? new Map<string, Flashcard[]>();
      const domains = Array.from(domainMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([domain, items]) => ({
          domain,
          key: domainKey(meta.track, domain),
          items,
        }));
      const total = domains.reduce((sum, d) => sum + d.items.length, 0);
      return { ...meta, total, domains };
    }).filter((group) => group.total > 0);
  }, [filteredCards]);

  const allDomainKeys = useMemo(
    () => groupedTracks.flatMap((group) => group.domains.map((d) => d.key)),
    [groupedTracks]
  );

  const allExpanded =
    allDomainKeys.length > 0 &&
    allDomainKeys.every((key) => expandedDomains.has(key));

  const handleToggleAllDomains = () => {
    if (allExpanded) {
      setExpandedDomains(new Set());
    } else {
      setExpandedDomains(new Set(allDomainKeys));
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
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

          <div className="inline-flex self-start rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] p-0.5">
            {(
              [
                { value: "all", label: "All" },
                { value: "active", label: "Active" },
                {
                  value: "suspended",
                  label: `Suspended${suspendedCount > 0 ? ` (${suspendedCount})` : ""}`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`min-h-[34px] rounded px-2.5 text-xs font-medium transition-colors ${
                  statusFilter === opt.value
                    ? "bg-[var(--surface-muted)] text-[var(--foreground)]"
                    : "text-[var(--muted)] hover:text-[var(--foreground)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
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
            onClick={() => {
              closeForm();
              setImportOpen((prev) => !prev);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Bulk Import</span>
          </button>
          <button
            type="button"
            onClick={handleExportTsv}
            disabled={cards.length === 0}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export TSV</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={isSubmitting}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Starter</span>
          </button>
        </div>
      </div>

      {/* Bulk Import Panel */}
      {importOpen && (
        <form
          onSubmit={(e) => void handleImportSubmit(e)}
          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5"
        >
          <div className="mb-4 flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--foreground)]">
                Bulk Import
              </h2>
              <p className="text-xs text-[var(--muted)]">
                Paste Anki TSV (Tab), <span className="font-mono">Front :: Back :: Note</span>, CSV, or Cloze lines (max 200 per import).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              aria-label="Close bulk import"
              className="inline-flex h-8 w-8 items-center justify-center rounded text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label
                htmlFor="import-track"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Track
              </label>
              <select
                id="import-track"
                value={importTrack}
                onChange={(e) => {
                  const next = e.target.value as CertTrack;
                  setImportTrack(next);
                  setImportDomain(DEFAULT_DOMAINS[next][0]);
                }}
                className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] sm:text-sm"
              >
                <option value="CCNA">CCNA</option>
                <option value="AWS">AWS CLF-C02</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="import-domain"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Exam Domain
              </label>
              <input
                id="import-domain"
                type="text"
                list="import-domain-suggestions"
                value={importDomain}
                onChange={(e) => setImportDomain(e.target.value)}
                className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] sm:text-sm"
              />
              <datalist id="import-domain-suggestions">
                {DEFAULT_DOMAINS[importTrack].map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="import-type"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Mode
              </label>
              <select
                id="import-type"
                value={importType}
                onChange={(e) => setImportType(e.target.value as CardType)}
                className="min-h-[42px] w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 text-base text-[var(--foreground)] sm:text-sm"
              >
                <option value="standard">Standard Q&amp;A</option>
                <option value="match">Command / Service Match</option>
                <option value="cloze">Cloze Deletion</option>
              </select>
            </div>
          </div>

          <div className="mt-4 space-y-1.5">
            <label
              htmlFor="import-textarea"
              className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
            >
              Cards (one per line)
            </label>
            <textarea
              id="import-textarea"
              rows={6}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={
                importType === "cloze"
                  ? "Port {{c1::22}} is used by SSH.\nPort {{c1::443}} is used by HTTPS. :: TLS encrypted"
                  : "Default AD for OSPF? :: 110 :: Lower AD wins\nDefault AD for eBGP? :: 20"
              }
              className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 font-mono text-base text-[var(--foreground)] placeholder:text-[var(--muted)]/60 sm:text-xs"
            />
          </div>

          {/* Live preview & line errors */}
          {(parsedImport.items.length > 0 || parsedImport.errors.length > 0) && (
            <div className="mt-4 space-y-3 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-muted)]/35 p-3">
              <p className="font-mono text-xs text-[var(--foreground)]">
                Ready to import{" "}
                <span className="font-semibold text-[var(--accent-drill)]">
                  {parsedImport.items.length}
                </span>{" "}
                {parsedImport.items.length === 1 ? "card" : "cards"}
                {parsedImport.errors.length > 0 && (
                  <span className="text-[var(--accent-aws)]">
                    {" "}
                    · {parsedImport.errors.length} skipped
                  </span>
                )}
              </p>

              {parsedImport.items.length > 0 && (
                <ul className="divide-y divide-[var(--border-subtle)] text-xs">
                  {parsedImport.items.slice(0, 5).map((item, idx) => (
                    <li key={idx} className="py-1.5">
                      <span className="font-medium text-[var(--foreground)]">
                        {item.prompt}
                      </span>
                      <span className="mx-2 text-[var(--muted)]">→</span>
                      <span className="font-mono text-[var(--muted)]">
                        {item.answer}
                      </span>
                    </li>
                  ))}
                  {parsedImport.items.length > 5 && (
                    <li className="pt-1.5 font-mono text-[11px] text-[var(--muted)]">
                      + {parsedImport.items.length - 5} more...
                    </li>
                  )}
                </ul>
              )}

              {parsedImport.errors.length > 0 && (
                <ul className="space-y-1 text-xs text-[var(--accent-aws)]">
                  {parsedImport.errors.slice(0, 5).map((err) => (
                    <li key={err.line} className="font-mono">
                      Line {err.line}: {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-4 flex items-center gap-2.5">
            <button
              type="submit"
              disabled={
                isSubmitting ||
                !importDomain.trim() ||
                parsedImport.items.length === 0
              }
              className="inline-flex min-h-[42px] items-center rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              Import {parsedImport.items.length}{" "}
              {parsedImport.items.length === 1 ? "Card" : "Cards"}
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="inline-flex min-h-[42px] items-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Inline Form */}
      {formOpen && (
        <form
          ref={formRef}
          onSubmit={(e) => void handleSubmit(e)}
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
                <option value="cloze">Cloze Deletion</option>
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
                placeholder={
                  form.type === "cloze"
                    ? "Wrap blanks in {{answer}} or {{c1::answer::hint}}"
                    : "Question or CLI/AWS scenario..."
                }
                className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] px-3 py-2 text-base text-[var(--foreground)] focus:border-[var(--accent-ccna)] focus:outline-none sm:text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="card-answer"
                className="block font-mono text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Answer{" "}
                {form.type === "match"
                  ? "(Exact Command / Service)"
                  : form.type === "cloze"
                    ? "(Optional — auto-extracted)"
                    : ""}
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
                    : form.type === "cloze"
                      ? "Leave blank to extract from {{...}} tokens"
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
              disabled={isSubmitting}
              className="inline-flex min-h-[42px] items-center rounded-md bg-[var(--foreground)] px-4 py-2 text-xs font-medium text-[var(--surface)] transition-opacity hover:opacity-90 disabled:opacity-50"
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

      {/* Grouped Deck Index */}
      <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--surface)]">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-muted)]/55 px-4 py-2.5 text-xs text-[var(--muted)]">
          <span className="font-medium">Deck Index</span>
          <div className="flex items-center gap-3">
            {allDomainKeys.length > 0 && !query && (
              <button
                type="button"
                onClick={handleToggleAllDomains}
                className="font-mono text-[11px] text-[var(--muted)] transition-colors hover:text-[var(--foreground)]"
              >
                {allExpanded ? "Collapse all" : "Expand all"}
              </button>
            )}
            <span className="font-mono tabular-nums">
              {filteredCards.length} / {cards.length} cards
            </span>
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-[var(--muted)]">
            {search
              ? `No cards match "${search}".`
              : "No cards in this view."}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {groupedTracks.map((group) => (
              <section key={group.track} aria-label={group.label}>
                {/* Track Header */}
                <div className="flex items-center justify-between bg-[var(--surface-muted)]/35 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${group.dotClass}`}
                    />
                    <span className="text-sm font-semibold text-[var(--foreground)]">
                      {group.label}
                    </span>
                  </div>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${group.textClass}`}
                  >
                    {group.total} {group.total === 1 ? "card" : "cards"}
                  </span>
                </div>

                {/* Domain Folders */}
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {group.domains.map(({ domain, key, items }) => {
                    const isExpanded = Boolean(query) || expandedDomains.has(key);
                    const dueInDomain = items.filter(
                      (c) =>
                        !c.suspended &&
                        isCardDue({ nextReviewAt: new Date(c.nextReviewAt) }, now)
                    ).length;
                    const suspendedInDomain = items.filter(
                      (c) => c.suspended
                    ).length;

                    return (
                      <div key={key}>
                        <div className="flex items-center justify-between gap-2 px-4 py-2.5 transition-colors hover:bg-[var(--surface-muted)]/35">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => toggleDomain(key)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                            )}
                            <span className="truncate text-sm font-medium text-[var(--foreground)]">
                              {domain}
                            </span>
                            <span className="hidden shrink-0 font-mono text-[11px] tabular-nums text-[var(--muted)] sm:inline">
                              {items.length}{" "}
                              {items.length === 1 ? "card" : "cards"}
                              {dueInDomain > 0 && (
                                <span className="text-[var(--accent-drill)]">
                                  {" "}
                                  · {dueInDomain} due
                                </span>
                              )}
                              {suspendedInDomain > 0 && (
                                <span className="text-[var(--accent-aws)]">
                                  {" "}
                                  · {suspendedInDomain} suspended
                                </span>
                              )}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openNewFormFor(group.track, domain)}
                            aria-label={`Add card to ${group.track} / ${domain}`}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                          >
                            <Plus className="h-3 w-3" />
                            <span>Add</span>
                          </button>
                        </div>

                        {isExpanded && (
                          <ul className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                            {items.map((card) => {
                              const due = isCardDue(
                                { nextReviewAt: new Date(card.nextReviewAt) },
                                now
                              );
                              return (
                                <li
                                  key={card.id}
                                  className={`flex flex-col gap-3 py-3 pr-4 pl-8 sm:flex-row sm:items-center sm:justify-between sm:pl-10 ${
                                    card.suspended ? "opacity-65" : ""
                                  }`}
                                >
                                  <div className="min-w-0 flex-1 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                                        {modeBadge(card.type)}
                                      </span>
                                      {card.suspended && (
                                        <span className="rounded border border-[var(--accent-aws)]/40 px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-aws)]">
                                          Suspended
                                        </span>
                                      )}
                                      {card.lapses > 0 && (
                                        <span className="font-mono text-[10px] text-[var(--muted)]">
                                          {card.lapses}{" "}
                                          {card.lapses === 1
                                            ? "lapse"
                                            : "lapses"}
                                        </span>
                                      )}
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
                                          card.suspended
                                            ? "text-[var(--accent-aws)]"
                                            : due
                                              ? card.repetitions === 0 &&
                                                card.lapses === 0
                                                ? "font-medium text-[var(--accent-ccna)]"
                                                : card.repetitions === 0
                                                  ? "font-medium text-[var(--accent-aws)]"
                                                  : "font-medium text-[var(--accent-drill)]"
                                              : "text-[var(--muted)]"
                                        }
                                      >
                                        {card.suspended
                                          ? "Suspended"
                                          : due
                                            ? card.repetitions === 0 &&
                                              card.lapses === 0
                                              ? "New"
                                              : card.repetitions === 0
                                                ? "Learning"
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
                                        title="Edit"
                                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() =>
                                          void onCardAction(
                                            card.id,
                                            card.suspended
                                              ? "unsuspend"
                                              : "suspend"
                                          )
                                        }
                                        aria-label={
                                          card.suspended
                                            ? `Unsuspend card: ${card.prompt}`
                                            : `Suspend card: ${card.prompt}`
                                        }
                                        title={
                                          card.suspended
                                            ? "Unsuspend"
                                            : "Suspend"
                                        }
                                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-40"
                                      >
                                        {card.suspended ? (
                                          <ArchiveRestore className="h-3.5 w-3.5" />
                                        ) : (
                                          <Archive className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() =>
                                          handleResetProgress(card)
                                        }
                                        aria-label={`Reset progress: ${card.prompt}`}
                                        title="Reset progress to New"
                                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-40"
                                      >
                                        <History className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isSubmitting}
                                        onClick={() => handleDelete(card)}
                                        aria-label={`Delete card: ${card.prompt}`}
                                        title="Delete"
                                        className="inline-flex h-9 w-9 items-center justify-center rounded border border-[var(--border-subtle)] text-[var(--muted)] transition-colors hover:border-[var(--accent-aws)] hover:text-[var(--accent-aws)] disabled:opacity-40"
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
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
