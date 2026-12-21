import type { RecallRating, Sm2Result } from "@/lib/sm2";

export type CertTrack = "CCNA" | "AWS";
export type CardType = "standard" | "match" | "cloze";
export type CardActionType = "bury" | "suspend" | "unsuspend" | "reset";

export interface Flashcard {
  id: string;
  track: CertTrack;
  domain: string;
  type: CardType;
  prompt: string;
  answer: string;
  note?: string;
  suspended: boolean;
  lapses: number;
  createdAt: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: string;
}

export interface FlashcardInput {
  track: CertTrack;
  domain: string;
  type: CardType;
  prompt: string;
  answer: string;
  note?: string;
}

export interface DailyReviewStats {
  dateKey: string;
  reviewedCount: number;
  againCount: number;
}

export interface PreviousSm2Snapshot {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: string;
}

export interface FlashcardsPayload {
  cards: Flashcard[];
  todayStats: DailyReviewStats;
}

export interface ReviewResponsePayload {
  card: Flashcard;
  result: Omit<Sm2Result, "nextReviewAt"> & { nextReviewAt: string };
  todayStats: DailyReviewStats;
  reviewLogId: string;
  previousState: PreviousSm2Snapshot;
}

export const DEFAULT_DOMAINS: Record<CertTrack, string[]> = {
  CCNA: [
    "IP Connectivity",
    "Network Access",
    "Security Fundamentals",
    "IP Services",
  ],
  AWS: [
    "Cloud Concepts",
    "Security & Compliance",
    "Cloud Technology & Services",
    "Billing, Pricing & Support",
  ],
};

/** Return local calendar date key in YYYY-MM-DD format. */
export function getTodayKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function readApiJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string } })
    | null;

  if (!response.ok) {
    const message =
      data && typeof data === "object" && data.error?.message
        ? data.error.message
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }

  if (data === null) {
    throw new Error("Unexpected empty response from server.");
  }

  return data;
}

export async function fetchFlashcardsData(): Promise<FlashcardsPayload> {
  const res = await fetch("/api/flashcards", { cache: "no-store" });
  return readApiJson<FlashcardsPayload>(res);
}

export async function createFlashcardRequest(
  input: FlashcardInput
): Promise<Flashcard> {
  const res = await fetch("/api/flashcards", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await readApiJson<{ card: Flashcard }>(res);
  return data.card;
}

export async function updateFlashcardRequest(
  id: string,
  input: FlashcardInput
): Promise<Flashcard> {
  const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = await readApiJson<{ card: Flashcard }>(res);
  return data.card;
}

export async function deleteFlashcardRequest(id: string): Promise<void> {
  const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  await readApiJson<{ deleted: true; id: string }>(res);
}

export async function reviewFlashcardRequest(
  id: string,
  rating: RecallRating
): Promise<ReviewResponsePayload> {
  const res = await fetch(
    `/api/flashcards/${encodeURIComponent(id)}/review`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    }
  );
  return readApiJson<ReviewResponsePayload>(res);
}

export type DeckActionPayload =
  | { action: "clear-all" }
  | { action: "delete-domain" | "reset-domain"; track: CertTrack; domain: string };

export async function deckActionRequest(
  payload: DeckActionPayload
): Promise<FlashcardsPayload & { affectedCount: number }> {
  const res = await fetch("/api/flashcards/deck-action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return readApiJson<FlashcardsPayload & { affectedCount: number }>(res);
}

export async function undoReviewRequest(
  id: string,
  payload: { reviewLogId: string; previousState: PreviousSm2Snapshot }
): Promise<{ card: Flashcard; todayStats: DailyReviewStats }> {
  const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}/undo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return readApiJson<{ card: Flashcard; todayStats: DailyReviewStats }>(res);
}

export async function cardActionRequest(
  id: string,
  action: CardActionType
): Promise<Flashcard> {
  const res = await fetch(
    `/api/flashcards/${encodeURIComponent(id)}/action`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }
  );
  const data = await readApiJson<{ card: Flashcard }>(res);
  return data.card;
}

export async function bulkImportFlashcardsRequest(
  cards: FlashcardInput[]
): Promise<{ createdCount: number; cards: Flashcard[] }> {
  const res = await fetch("/api/flashcards/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cards }),
  });
  return readApiJson<{ createdCount: number; cards: Flashcard[] }>(res);
}

export type ApkgDomainMode = "subdecks" | "single";

export interface ApkgImportOptions {
  track: CertTrack;
  domain: string;
  domainMode: ApkgDomainMode;
  preserveScheduling: boolean;
  skipDuplicates: boolean;
}

export interface ApkgPreviewPayload {
  format: "anki21b" | "anki21" | "anki2";
  suggestedTrack: CertTrack | null;
  totalParsed: number;
  importableCount: number;
  duplicateCount: number;
  skippedCount: number;
  mediaCount: number;
  countsByType: { standard: number; match: number; cloze: number };
  decks: Array<{ ankiDeck: string; resolvedDomain: string; count: number }>;
  sampleCards: Array<{
    domain: string;
    type: CardType;
    prompt: string;
    answer: string;
  }>;
  warnings: string[];
}

export interface ApkgImportResponse {
  createdCount: number;
  skippedDuplicates: number;
  mediaUploaded: number;
  warnings: string[];
  cards: Flashcard[];
}

function buildApkgFormData(
  file: File,
  mode: "preview" | "import",
  options: ApkgImportOptions
): FormData {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("mode", mode);
  formData.append("track", options.track);
  formData.append("domain", options.domain);
  formData.append("domainMode", options.domainMode);
  formData.append("preserveScheduling", String(options.preserveScheduling));
  formData.append("skipDuplicates", String(options.skipDuplicates));
  return formData;
}

export async function previewApkgRequest(
  file: File,
  options: ApkgImportOptions
): Promise<ApkgPreviewPayload> {
  const res = await fetch("/api/flashcards/import-apkg", {
    method: "POST",
    body: buildApkgFormData(file, "preview", options),
  });
  return readApiJson<ApkgPreviewPayload>(res);
}

export async function importApkgRequest(
  file: File,
  options: ApkgImportOptions
): Promise<ApkgImportResponse> {
  const res = await fetch("/api/flashcards/import-apkg", {
    method: "POST",
    body: buildApkgFormData(file, "import", options),
  });
  return readApiJson<ApkgImportResponse>(res);
}
