import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { DEFAULT_EASE_FACTOR } from "@/lib/sm2";
import {
  apiError,
  getTodayStats,
  serializeFlashcard,
} from "@/lib/flashcards-server";

const MAX_DOMAIN_LENGTH = 120;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "Invalid JSON request body.");
  }

  if (typeof body !== "object" || body === null) {
    return apiError(422, "VALIDATION_ERROR", "Request body must be a JSON object.");
  }

  const raw = body as Record<string, unknown>;
  const action = raw.action;

  if (
    action !== "delete-domain" &&
    action !== "reset-domain" &&
    action !== "clear-all"
  ) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Action must be delete-domain, reset-domain, or clear-all."
    );
  }

  try {
    const prisma = getPrisma();
    const now = new Date();
    let affectedCount = 0;

    if (action === "clear-all") {
      const [deleted] = await prisma.$transaction([
        prisma.flashcard.deleteMany(),
        prisma.flashcardMedia.deleteMany(),
      ]);
      affectedCount = deleted.count;
    } else {
      const track = raw.track;
      const domain = typeof raw.domain === "string" ? raw.domain.trim() : "";

      if (track !== "CCNA" && track !== "AWS") {
        return apiError(422, "VALIDATION_ERROR", "Track must be CCNA or AWS.");
      }
      if (!domain || domain.length > MAX_DOMAIN_LENGTH) {
        return apiError(
          422,
          "VALIDATION_ERROR",
          `Domain is required (max ${MAX_DOMAIN_LENGTH} characters).`
        );
      }

      if (action === "delete-domain") {
        const res = await prisma.flashcard.deleteMany({
          where: { track, domain },
        });
        affectedCount = res.count;
      } else {
        const res = await prisma.flashcard.updateMany({
          where: { track, domain },
          data: {
            intervalDays: 0,
            easeFactor: DEFAULT_EASE_FACTOR,
            repetitions: 0,
            lapses: 0,
            suspended: false,
            nextReviewAt: now,
          },
        });
        affectedCount = res.count;
      }
    }

    const [rows, todayStats] = await Promise.all([
      prisma.flashcard.findMany({ orderBy: { createdAt: "desc" } }),
      getTodayStats(prisma, now),
    ]);

    return NextResponse.json({
      affectedCount,
      cards: rows.map(serializeFlashcard),
      todayStats,
    });
  } catch (error) {
    console.error("POST /api/flashcards/deck-action error:", error);
    return apiError(500, "DB_ERROR", "Failed to apply deck action.");
  }
}
