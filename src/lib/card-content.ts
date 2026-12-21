export type CardContentPart =
  | { kind: "text"; value: string }
  | { kind: "image"; src: string; alt: string }
  | { kind: "audio"; src: string; label: string };

// Strict token format: only internal /api/flashcards/media/<id> URLs are parsed.
const MEDIA_TOKEN_PATTERN =
  /\[\[(img|audio):(\/api\/flashcards\/media\/[a-zA-Z0-9_-]+)(?:\|([^\]]*))?\]\]/g;

/** Parse text into alternating plain text and validated image/audio media parts. */
export function parseCardContent(text: string): CardContentPart[] {
  const parts: CardContentPart[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(MEDIA_TOKEN_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      parts.push({ kind: "text", value: text.slice(lastIndex, start) });
    }

    const mediaKind = match[1];
    const src = match[2];
    const label = (match[3] ?? "").trim();

    if (mediaKind === "img") {
      parts.push({ kind: "image", src, alt: label || "Flashcard image" });
    } else {
      parts.push({ kind: "audio", src, label: label || "Flashcard audio" });
    }

    lastIndex = start + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return parts;
}

/** Return true if text contains at least one embedded media token. */
export function hasMediaTokens(text: string): boolean {
  return /\[\[(?:img|audio):\/api\/flashcards\/media\/[a-zA-Z0-9_-]+(?:\|[^\]]*)?\]\]/.test(
    text
  );
}

/** Replace embedded media tokens with compact placeholders for list previews. */
export function stripMediaTokens(text: string): string {
  return text
    .replace(MEDIA_TOKEN_PATTERN, (_, kind: string) =>
      kind === "img" ? "[Image]" : "[Audio]"
    )
    .replace(/\s+/g, " ")
    .trim();
}
