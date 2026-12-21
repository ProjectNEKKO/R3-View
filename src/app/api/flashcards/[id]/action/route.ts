import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { DEFAULT_EASE_FACTOR, getStartOfTomorrow } from "@/lib/sm2";
import {
  apiError,
  serializeFlashcard,
  validateCardAction,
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

  const parsed = validateCardAction(body);
  if (!parsed.ok) {
    return apiError(422, "VALIDATION_ERROR", parsed.message);
  }

  try {
    const prisma = getPrisma();
    const existing = await prisma.flashcard.findUnique({ where: { id } });
    if (!existing) {
      return apiError(404, "NOT_FOUND", "Flashcard not found.");
    }

    const now = new Date();
    let data: {
      nextReviewAt?: Date;
      suspended?: boolean;
      intervalDays?: number;
      easeFactor?: number;
      repetitions?: number;
      lapses?: number;
    };

    switch (parsed.action) {
      case "bury":
        data = {
          nextReviewAt: new Date(
            Math.max(
              existing.nextReviewAt.getTime(),
              getStartOfTomorrow(now).getTime()
            )
          ),
        };
        break;
      case "suspend":
        data = { suspended: true };
        break;
      case "unsuspend":
        data = { suspended: false };
        break;
      case "reset":
        data = {
          intervalDays: 0,
          easeFactor: DEFAULT_EASE_FACTOR,
          repetitions: 0,
          lapses: 0,
          suspended: false,
          nextReviewAt: now,
        };
        break;
    }

    const updated = await prisma.flashcard.update({
      where: { id },
      data,
    });

    return NextResponse.json({ card: serializeFlashcard(updated) });
  } catch (error) {
    console.error("POST /api/flashcards/[id]/action error:", error);
    return apiError(500, "DB_ERROR", "Failed to apply card action.");
  }
}
