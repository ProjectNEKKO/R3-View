import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/db";
import {
  MAX_APKG_BYTES,
  parseApkgBuffer,
  resolveMediaSentinels,
  stripMediaSentinelsForPreview,
  type ApkgDomainMode,
} from "@/lib/apkg-parser";
import { stripMediaTokens } from "@/lib/card-content";
import { hasClozeTokens } from "@/lib/cloze";
import { apiError, serializeFlashcard } from "@/lib/flashcards-server";
import type { CertTrack } from "@/lib/flashcards-store";

const INSERT_BATCH_SIZE = 500;

function normalizeDedupeKey(prompt: string, answer: string): string {
  return `${prompt.toLowerCase().replace(/\s+/g, " ").trim()}\u0000${answer
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()}`;
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError(400, "INVALID_FORM", "Invalid multipart form request.");
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return apiError(422, "VALIDATION_ERROR", "Please select an .apkg file.");
  }
  if (file.size === 0) {
    return apiError(422, "VALIDATION_ERROR", "The selected file is empty.");
  }
  if (file.size > MAX_APKG_BYTES) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Maximum .apkg file size is 50 MB."
    );
  }

  const mode = formData.get("mode");
  if (mode !== "preview" && mode !== "import") {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Mode must be preview or import."
    );
  }

  const track = formData.get("track");
  if (track !== "CCNA" && track !== "AWS") {
    return apiError(422, "VALIDATION_ERROR", "Track must be CCNA or AWS.");
  }

  const domainRaw = formData.get("domain");
  const fallbackDomain = typeof domainRaw === "string" ? domainRaw.trim() : "";
  if (!fallbackDomain || fallbackDomain.length > 120) {
    return apiError(
      422,
      "VALIDATION_ERROR",
      "Domain is required (max 120 characters)."
    );
  }

  const domainModeRaw = formData.get("domainMode");
  const domainMode: ApkgDomainMode =
    domainModeRaw === "single" ? "single" : "subdecks";
  const preserveScheduling = formData.get("preserveScheduling") === "true";
  const skipDuplicates = formData.get("skipDuplicates") !== "false";

  let parsed;
  try {
    const zipBytes = new Uint8Array(await file.arrayBuffer());
    parsed = await parseApkgBuffer(zipBytes, {
      track: track as CertTrack,
      fallbackDomain,
      domainMode,
      preserveScheduling,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to parse .apkg archive.";
    return apiError(422, "APKG_PARSE_ERROR", message);
  }

  try {
    const prisma = getPrisma();
    const existingKeys = new Set<string>();
    if (skipDuplicates && parsed.cards.length > 0) {
      const existingRows = await prisma.flashcard.findMany({
        where: { track: track as CertTrack },
        select: { prompt: true, answer: true },
      });
      for (const row of existingRows) {
        existingKeys.add(
          normalizeDedupeKey(
            stripMediaTokens(row.prompt),
            stripMediaTokens(row.answer)
          )
        );
      }
    }

    const importableCards = [];
    let duplicateCount = 0;

    for (const card of parsed.cards) {
      const key = normalizeDedupeKey(
        stripMediaSentinelsForPreview(card.prompt),
        stripMediaSentinelsForPreview(card.answer)
      );
      if (skipDuplicates && existingKeys.has(key)) {
        duplicateCount += 1;
        continue;
      }
      if (skipDuplicates) {
        existingKeys.add(key);
      }
      importableCards.push(card);
    }

    if (mode === "preview") {
      const countsByType = { standard: 0, match: 0, cloze: 0 };
      for (const card of importableCards) {
        countsByType[card.type] += 1;
      }

      return NextResponse.json({
        format: parsed.format,
        suggestedTrack: parsed.suggestedTrack,
        totalParsed: parsed.cards.length,
        importableCount: importableCards.length,
        duplicateCount,
        skippedCount: parsed.skippedCount,
        mediaCount: parsed.mediaFiles.size,
        countsByType,
        decks: parsed.decks,
        sampleCards: importableCards.slice(0, 5).map((card) => ({
          domain: card.domain,
          type: card.type,
          prompt: stripMediaSentinelsForPreview(card.prompt).slice(0, 180),
          answer: stripMediaSentinelsForPreview(card.answer).slice(0, 140),
        })),
        warnings: parsed.warnings,
      });
    }

    // Import mode: persist referenced media deduplicated by sha256.
    const referencedNames = new Set<string>();
    for (const card of importableCards) {
      for (const name of card.referencedMedia) {
        referencedNames.add(name);
      }
    }

    const mediaToStore = Array.from(referencedNames)
      .map((name) => parsed.mediaFiles.get(name))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    const hashToId = new Map<string, string>();
    let mediaUploaded = 0;

    if (mediaToStore.length > 0) {
      const hashes = Array.from(new Set(mediaToStore.map((m) => m.sha256)));
      const existingMedia = await prisma.flashcardMedia.findMany({
        where: { sha256: { in: hashes } },
        select: { id: true, sha256: true },
      });
      for (const row of existingMedia) {
        hashToId.set(row.sha256, row.id);
      }

      const seenNew = new Set<string>();
      for (const media of mediaToStore) {
        if (hashToId.has(media.sha256) || seenNew.has(media.sha256)) continue;
        seenNew.add(media.sha256);
        // Copy into a fresh ArrayBuffer so Prisma 7 strict Bytes typing accepts it cleanly.
        const byteCopy = new Uint8Array(media.data.byteLength);
        byteCopy.set(media.data);
        const createdMedia = await prisma.flashcardMedia.upsert({
          where: { sha256: media.sha256 },
          update: {},
          create: {
            sha256: media.sha256,
            filename: media.filename,
            mimeType: media.mimeType,
            data: byteCopy,
          },
          select: { id: true, sha256: true },
        });
        hashToId.set(createdMedia.sha256, createdMedia.id);
        mediaUploaded += 1;
      }
    }

    const filenameToMediaId = new Map<string, string>();
    for (const [filename, media] of parsed.mediaFiles.entries()) {
      const id = hashToId.get(media.sha256);
      if (id) filenameToMediaId.set(filename, id);
    }

    const rowsToInsert = importableCards
      .map((card) => {
        const prompt = resolveMediaSentinels(card.prompt, filenameToMediaId).slice(
          0,
          10000
        );
        const answer = resolveMediaSentinels(card.answer, filenameToMediaId).slice(
          0,
          10000
        );
        const note = card.note
          ? resolveMediaSentinels(card.note, filenameToMediaId).slice(0, 10000)
          : null;

        if (!prompt || !answer) return null;
        if (card.type === "cloze" && !hasClozeTokens(prompt)) return null;

        return {
          track: card.track,
          domain: card.domain,
          type: card.type,
          prompt,
          answer,
          note,
          suspended: card.suspended,
          lapses: card.lapses,
          intervalDays: card.intervalDays,
          easeFactor: card.easeFactor,
          repetitions: card.repetitions,
          nextReviewAt: card.nextReviewAt,
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const createdRows = [];
    for (let i = 0; i < rowsToInsert.length; i += INSERT_BATCH_SIZE) {
      const batch = rowsToInsert.slice(i, i + INSERT_BATCH_SIZE);
      const inserted = await prisma.flashcard.createManyAndReturn({
        data: batch,
      });
      createdRows.push(...inserted);
    }

    return NextResponse.json(
      {
        createdCount: createdRows.length,
        skippedDuplicates: duplicateCount,
        mediaUploaded,
        warnings: parsed.warnings,
        cards: createdRows.map(serializeFlashcard),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/flashcards/import-apkg error:", error);
    return apiError(500, "DB_ERROR", "Failed to import .apkg flashcards.");
  }
}
