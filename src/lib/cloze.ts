export type ClozeSegment =
  | { kind: "text"; value: string }
  | { kind: "cloze"; answer: string; hint?: string };

// Supports Anki syntax ({{c1::answer}}, {{c1::answer::hint}}) and shorthand ({{answer}}, {{answer::hint}}).
const CLOZE_PATTERN = /\{\{(?:c\d+::)?([^{}:]+?)(?:::([^{}]+?))?\}\}/gi;

/** Parse a cloze prompt into alternating plain text and cloze blank segments. */
export function parseClozeSegments(text: string): ClozeSegment[] {
  const segments: ClozeSegment[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(CLOZE_PATTERN)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ kind: "text", value: text.slice(lastIndex, start) });
    }
    const answer = (match[1] ?? "").trim();
    const hint = match[2]?.trim();
    if (answer) {
      segments.push({
        kind: "cloze",
        answer,
        ...(hint ? { hint } : {}),
      });
    } else {
      segments.push({ kind: "text", value: match[0] });
    }
    lastIndex = start + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ kind: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

/** Return true if the text contains at least one valid cloze blank token. */
export function hasClozeTokens(text: string): boolean {
  return parseClozeSegments(text).some((seg) => seg.kind === "cloze");
}

/** Build a readable answer summary by joining all cloze answers. */
export function extractClozeSummary(text: string): string {
  return parseClozeSegments(text)
    .filter(
      (seg): seg is { kind: "cloze"; answer: string; hint?: string } =>
        seg.kind === "cloze"
    )
    .map((seg) => seg.answer)
    .join(" · ");
}
