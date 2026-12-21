import { NextResponse } from "next/server";
import type { Flashcard as FlashcardRow, PrismaClient } from "@/generated/prisma/client";
import type { RecallRating } from "@/lib/sm2";
import {
  STARTER_DECK_SEEDS,
  getTodayKey,
  type CardType,
  type CertTrack,
  type DailyReviewStats,
  type Flashcard,
  type FlashcardInput,
} from "@/lib/flashcards-store";

const MAX_DOMAIN_LENGTH = 120;
const MAX_TEXT_LENGTH = 2000;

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
  const answer = typeof raw.answer === "string" ? raw.answer.trim() : "";
  const noteRaw = raw.note;

  if (track !== "CCNA" && track !== "AWS") {
    return { ok: false, message: "Track must be CCNA or AWS." };
  }
  if (type !== "standard" && type !== "match") {
    return { ok: false, message: "Mode must be standard or match." };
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
