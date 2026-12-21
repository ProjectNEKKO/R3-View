import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import { apiError } from "@/lib/flashcards-server";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!id || !VALID_ID_PATTERN.test(id)) {
    return apiError(400, "INVALID_ID", "Invalid media ID.");
  }

  try {
    const prisma = getPrisma();
    const media = await prisma.flashcardMedia.findUnique({ where: { id } });
    if (!media) {
      return apiError(404, "NOT_FOUND", "Media file not found.");
    }

    const headers = new Headers({
      "Content-Type": media.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    });

    if (media.mimeType === "image/svg+xml") {
      headers.set("Content-Security-Policy", "default-src 'none'; sandbox");
    }

    return new NextResponse(new Uint8Array(media.data), {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("GET /api/flashcards/media/[id] error:", error);
    return apiError(500, "DB_ERROR", "Failed to load media file.");
  }
}
