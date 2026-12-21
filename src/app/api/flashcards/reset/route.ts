import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { STARTER_DECK_SEEDS, getTodayKey } from "@/lib/flashcards-store";
import { apiError, serializeFlashcard } from "@/lib/flashcards-server";

export async function POST() {
  try {
    const prisma = getPrisma();
    const now = new Date();

    await prisma.$transaction([
      prisma.flashcard.deleteMany(),
      prisma.flashcard.createMany({
        data: STARTER_DECK_SEEDS.map((seed) => ({
          track: seed.track,
          domain: seed.domain,
          type: seed.type,
          prompt: seed.prompt,
          answer: seed.answer,
          note: seed.note ?? null,
          nextReviewAt: now,
        })),
      }),
    ]);

    const rows = await prisma.flashcard.findMany({
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      cards: rows.map(serializeFlashcard),
      todayStats: {
        dateKey: getTodayKey(now),
        reviewedCount: 0,
        againCount: 0,
      },
    });
  } catch (error) {
    console.error("POST /api/flashcards/reset error:", error);
    return apiError(500, "DB_ERROR", "Failed to reset starter deck.");
  }
}
