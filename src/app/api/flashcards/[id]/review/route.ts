import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { scheduleNextReview } from "@/lib/sm2";
import {
  apiError,
  getTodayStats,
  serializeFlashcard,
  validateRating,
} from "@/lib/flashcards-server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!id) {
    return apiError(400, "INVALID_ID", "Flashcard ID is required.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Invalid JSON request body.");
  }

  const parsed = validateRating(body);
  if (!parsed.ok) {
    return apiError(422, "VALIDATION_ERROR", parsed.message);
  }

  try {
    const prisma = getPrisma();
    const existing = await prisma.flashcard.findUnique({ where: { id } });
    if (!existing) {
      return apiError(404, "NOT_FOUND", "Flashcard not found.");
    }

    const previousState = {
      intervalDays: existing.intervalDays,
      easeFactor: existing.easeFactor,
      repetitions: existing.repetitions,
      lapses: existing.lapses,
      nextReviewAt: existing.nextReviewAt.toISOString(),
    };

    const now = new Date();
    const result = scheduleNextReview(
      {
        intervalDays: existing.intervalDays,
        easeFactor: existing.easeFactor,
        repetitions: existing.repetitions,
        nextReviewAt: existing.nextReviewAt,
      },
      parsed.rating,
      now
    );

    const [updated, log] = await prisma.$transaction([
      prisma.flashcard.update({
        where: { id },
        data: {
          intervalDays: result.intervalDays,
          easeFactor: result.easeFactor,
          repetitions: result.repetitions,
          lapses: parsed.rating === 1 ? existing.lapses + 1 : existing.lapses,
          nextReviewAt: result.nextReviewAt,
        },
      }),
      prisma.reviewLog.create({
        data: {
          cardId: id,
          rating: parsed.rating,
          reviewedAt: now,
        },
      }),
    ]);

    const todayStats = await getTodayStats(prisma, now);

    return NextResponse.json({
      card: serializeFlashcard(updated),
      result: {
        ...result,
        nextReviewAt: result.nextReviewAt.toISOString(),
      },
      todayStats,
      reviewLogId: log.id,
      previousState,
    });
  } catch (error) {
    console.error("POST /api/flashcards/[id]/review error:", error);
    return apiError(500, "DB_ERROR", "Failed to save review.");
  }
}
