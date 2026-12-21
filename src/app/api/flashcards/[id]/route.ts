import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import {
  apiError,
  isRecordNotFoundError,
  serializeFlashcard,
  validateFlashcardInput,
} from "@/lib/flashcards-server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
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

  const parsed = validateFlashcardInput(body);
  if (!parsed.ok) {
    return apiError(422, "VALIDATION_ERROR", parsed.message);
  }

  try {
    const prisma = getPrisma();
    const updated = await prisma.flashcard.update({
      where: { id },
      data: {
        track: parsed.data.track,
        domain: parsed.data.domain,
        type: parsed.data.type,
        prompt: parsed.data.prompt,
        answer: parsed.data.answer,
        note: parsed.data.note ?? null,
      },
    });

    return NextResponse.json({ card: serializeFlashcard(updated) });
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      return apiError(404, "NOT_FOUND", "Flashcard not found.");
    }
    console.error("PATCH /api/flashcards/[id] error:", error);
    return apiError(500, "DB_ERROR", "Failed to update flashcard.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!id) {
    return apiError(400, "INVALID_ID", "Flashcard ID is required.");
  }

  try {
    const prisma = getPrisma();
    await prisma.flashcard.delete({ where: { id } });
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      return apiError(404, "NOT_FOUND", "Flashcard not found.");
    }
    console.error("DELETE /api/flashcards/[id] error:", error);
    return apiError(500, "DB_ERROR", "Failed to delete flashcard.");
  }
}
