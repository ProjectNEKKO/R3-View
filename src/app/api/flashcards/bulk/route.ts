import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { MAX_BULK_IMPORT } from "@/lib/flashcards-import";
import {
  apiError,
  serializeFlashcard,
  validateFlashcardInput,
} from "@/lib/flashcards-server";
import type { FlashcardInput } from "@/lib/flashcards-store";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Invalid JSON request body.");
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !Array.isArray((body as { cards?: unknown }).cards)
  ) {
    return apiError(422, "VALIDATION_ERROR", "Request must include a cards array.");
  }

  const rawCards = (body as { cards: unknown[] }).cards;
  if (rawCards.length === 0) {
    return apiError(422, "VALIDATION_ERROR", "Provide at least one card to import.");
  }
  if (rawCards.length > MAX_BULK_IMPORT) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      `Maximum of ${MAX_BULK_IMPORT} cards per import.`
    );
  }

  const validItems: FlashcardInput[] = [];
  for (let i = 0; i < rawCards.length; i += 1) {
    const parsed = validateFlashcardInput(rawCards[i]);
    if (!parsed.ok) {
      return apiError(
        422,
        "VALIDATION_ERROR",
        `Card #${i + 1}: ${parsed.message}`
      );
    }
    validItems.push(parsed.data);
  }

  try {
    const prisma = getPrisma();
    const now = new Date();
    const created = await prisma.flashcard.createManyAndReturn({
      data: validItems.map((item) => ({
        track: item.track,
        domain: item.domain,
        type: item.type,
        prompt: item.prompt,
        answer: item.answer,
        note: item.note ?? null,
        nextReviewAt: now,
      })),
    });

    return NextResponse.json(
      {
        createdCount: created.length,
        cards: created.map(serializeFlashcard),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/flashcards/bulk error:", error);
    return apiError(500, "DB_ERROR", "Failed to bulk import flashcards.");
  }
}
