import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import {
  apiError,
  getTodayStats,
  isRecordNotFoundError,
  serializeFlashcard,
  validateUndoPayload,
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

  const parsed = validateUndoPayload(body);
  if (!parsed.ok) {
    return apiError(422, "VALIDATION_ERROR", parsed.message);
  }

  try {
    const prisma = getPrisma();
    const { reviewLogId, previousState } = parsed.data;

    const [updated] = await prisma.$transaction([
      prisma.flashcard.update({
        where: { id },
        data: {
          intervalDays: previousState.intervalDays,
          easeFactor: previousState.easeFactor,
          repetitions: previousState.repetitions,
          lapses: previousState.lapses,
          nextReviewAt: new Date(previousState.nextReviewAt),
        },
      }),
      prisma.reviewLog.deleteMany({
        where: { id: reviewLogId, cardId: id },
      }),
    ]);

    const todayStats = await getTodayStats(prisma, new Date());

    return NextResponse.json({
      card: serializeFlashcard(updated),
      todayStats,
    });
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      return apiError(404, "NOT_FOUND", "Flashcard not found.");
    }
    console.error("POST /api/flashcards/[id]/undo error:", error);
    return apiError(500, "DB_ERROR", "Failed to undo review.");
  }
}
