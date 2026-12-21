import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import {
  apiError,
  ensureStarterDeckIfEmpty,
  getTodayStats,
  serializeFlashcard,
  validateFlashcardInput,
} from "@/lib/flashcards-server";

export async function GET() {
  try {
    const prisma = getPrisma();
    const now = new Date();
    await ensureStarterDeckIfEmpty(prisma, now);

    const [rows, todayStats] = await Promise.all([
      prisma.flashcard.findMany({ orderBy: { createdAt: "desc" } }),
      getTodayStats(prisma, now),
    ]);

    return NextResponse.json({
      cards: rows.map(serializeFlashcard),
      todayStats,
    });
  } catch (error) {
    console.error("GET /api/flashcards error:", error);
    return apiError(500, "DB_ERROR", "Failed to load flashcards.");
  }
}

export async function POST(request: Request) {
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
    const created = await prisma.flashcard.create({
      data: {
        track: parsed.data.track,
        domain: parsed.data.domain,
        type: parsed.data.type,
        prompt: parsed.data.prompt,
        answer: parsed.data.answer,
        note: parsed.data.note ?? null,
      },
    });

    return NextResponse.json(
      { card: serializeFlashcard(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/flashcards error:", error);
    return apiError(500, "DB_ERROR", "Failed to create flashcard.");
  }
}
