import { NextResponse } from "next/server";
import type {
  Flashcard as FlashcardRow,
  PrismaClient,
} from "@/generated/prisma/client";
import { extractClozeSummary, hasClozeTokens } from "@/lib/cloze";
import { MIN_EASE_FACTOR, type RecallRating } from "@/lib/sm2";
import {
  STARTER_DECK_SEEDS,
  getTodayKey,
  type CardActionType,
  type CardType,
  type CertTrack,
  type DailyReviewStats,
  type Flashcard,
  type FlashcardInput,
  type PreviousSm2Snapshot,
} from "@/lib/flashcards-store";

const MAX_DOMAIN_LENGTH = 120;
const MAX_TEXT_LENGTH = 10000;
const VALID_ACTIONS = new Set<CardActionType>([
  "bury",
  "suspend",
  "unsuspend",
  "reset",
]);

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2025"
  );
}

export function serializeFlashcard(row: FlashcardRow): Flashcard {
  return {
    id: row.id,
    track: row.track,
    domain: row.domain,
    type: row.type,
    prompt: row.prompt,
    answer: row.answer,
    ...(row.note ? { note: row.note } : {}),
    suspended: row.suspended,
    lapses: row.lapses,
    createdAt: row.createdAt.toISOString(),
    intervalDays: row.intervalDays,
    easeFactor: row.easeFactor,
    repetitions: row.repetitions,
    nextReviewAt: row.nextReviewAt.toISOString(),
  };
}

export function validateFlashcardInput(
  body: unknown
): { ok: true; data: FlashcardInput } | { ok: false; message: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "Request body must be a JSON object." };
  }

  const raw = body as Record<string, unknown>;
  const track = raw.track;
  const type = raw.type;
  const domain = typeof raw.domain === "string" ? raw.domain.trim() : "";
  const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
  const answerRaw = typeof raw.answer === "string" ? raw.answer.trim() : "";
  const noteRaw = raw.note;

  if (track !== "CCNA" && track !== "AWS") {
    return { ok: false, message: "Track must be CCNA or AWS." };
  }
  if (type !== "standard" && type !== "match" && type !== "cloze") {
    return { ok: false, message: "Mode must be standard, match, or cloze." };
  }
  if (!domain || domain.length > MAX_DOMAIN_LENGTH) {
    return {
      ok: false,
      message: `Domain is required (max ${MAX_DOMAIN_LENGTH} characters).`,
    };
  }
  if (!prompt || prompt.length > MAX_TEXT_LENGTH) {
    return {
      ok: false,
      message: `Prompt is required (max ${MAX_TEXT_LENGTH} characters).`,
    };
  }

  let answer = answerRaw;
  if (type === "cloze") {
    if (!hasClozeTokens(prompt)) {
      return {
        ok: false,
        message: "Cloze prompt must include at least one {{answer}} blank.",
      };
    }
    if (!answer) {
      answer = extractClozeSummary(prompt);
    }
  }

  if (!answer || answer.length > MAX_TEXT_LENGTH) {
    return {
      ok: false,
      message: `Answer is required (max ${MAX_TEXT_LENGTH} characters).`,
    };
  }

  let note: string | undefined;
  if (noteRaw !== undefined && noteRaw !== null) {
    if (typeof noteRaw !== "string") {
      return { ok: false, message: "Note must be a string." };
    }
    const trimmed = noteRaw.trim();
    if (trimmed.length > MAX_TEXT_LENGTH) {
      return {
        ok: false,
        message: `Note must be at most ${MAX_TEXT_LENGTH} characters.`,
      };
    }
    if (trimmed) {
      note = trimmed;
    }
  }

  return {
    ok: true,
    data: {
      track: track as CertTrack,
      domain,
      type: type as CardType,
      prompt,
      answer,
      ...(note ? { note } : {}),
    },
  };
}

export function validateRating(
  body: unknown
): { ok: true; rating: RecallRating } | { ok: false; message: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "Request body must be a JSON object." };
  }

  const rating = (body as Record<string, unknown>).rating;
  if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) {
    return { ok: false, message: "Rating must be an integer between 1 and 4." };
  }

  return { ok: true, rating };
}

export function validateUndoPayload(
  body: unknown
):
  | {
      ok: true;
      data: { reviewLogId: string; previousState: PreviousSm2Snapshot };
    }
  | { ok: false; message: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "Request body must be a JSON object." };
  }

  const raw = body as Record<string, unknown>;
  const reviewLogId =
    typeof raw.reviewLogId === "string" ? raw.reviewLogId.trim() : "";
  if (!reviewLogId) {
    return { ok: false, message: "reviewLogId is required." };
  }

  const prev = raw.previousState;
  if (typeof prev !== "object" || prev === null) {
    return { ok: false, message: "previousState is required." };
  }

  const p = prev as Record<string, unknown>;
  const intervalDays = p.intervalDays;
  const easeFactor = p.easeFactor;
  const repetitions = p.repetitions;
  const lapses = p.lapses;
  const nextReviewAt = p.nextReviewAt;

  if (
    typeof intervalDays !== "number" ||
    !Number.isInteger(intervalDays) ||
    intervalDays < 0
  ) {
    return { ok: false, message: "Invalid intervalDays in previousState." };
  }
  if (
    typeof easeFactor !== "number" ||
    !Number.isFinite(easeFactor) ||
    easeFactor < MIN_EASE_FACTOR
  ) {
    return { ok: false, message: "Invalid easeFactor in previousState." };
  }
  if (
    typeof repetitions !== "number" ||
    !Number.isInteger(repetitions) ||
    repetitions < 0
  ) {
    return { ok: false, message: "Invalid repetitions in previousState." };
  }
  if (typeof lapses !== "number" || !Number.isInteger(lapses) || lapses < 0) {
    return { ok: false, message: "Invalid lapses in previousState." };
  }
  if (
    typeof nextReviewAt !== "string" ||
    Number.isNaN(new Date(nextReviewAt).getTime())
  ) {
    return { ok: false, message: "Invalid nextReviewAt in previousState." };
  }

  return {
    ok: true,
    data: {
      reviewLogId,
      previousState: {
        intervalDays,
        easeFactor,
        repetitions,
        lapses,
        nextReviewAt,
      },
    },
  };
}

export function validateCardAction(
  body: unknown
): { ok: true; action: CardActionType } | { ok: false; message: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, message: "Request body must be a JSON object." };
  }
  const action = (body as Record<string, unknown>).action;
  if (typeof action !== "string" || !VALID_ACTIONS.has(action as CardActionType)) {
    return {
      ok: false,
      message: "Action must be bury, suspend, unsuspend, or reset.",
    };
  }
  return { ok: true, action: action as CardActionType };
}

export async function getTodayStats(
  prisma: PrismaClient,
  now = new Date()
): Promise<DailyReviewStats> {
  const startOfDay = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  );

  const [reviewedCount, againCount] = await Promise.all([
    prisma.reviewLog.count({
      where: { reviewedAt: { gte: startOfDay } },
    }),
    prisma.reviewLog.count({
      where: { reviewedAt: { gte: startOfDay }, rating: 1 },
    }),
  ]);

  return {
    dateKey: getTodayKey(now),
    reviewedCount,
    againCount,
  };
}

export async function ensureStarterDeckIfEmpty(
  prisma: PrismaClient,
  now = new Date()
): Promise<void> {
  const [cardCount, reviewCount] = await Promise.all([
    prisma.flashcard.count(),
    prisma.reviewLog.count(),
  ]);

  if (cardCount === 0 && reviewCount === 0) {
    await prisma.flashcard.createMany({
      data: STARTER_DECK_SEEDS.map((seed) => ({
        track: seed.track,
        domain: seed.domain,
        type: seed.type,
        prompt: seed.prompt,
        answer: seed.answer,
        note: seed.note ?? null,
        nextReviewAt: now,
      })),
    });
  }
}
