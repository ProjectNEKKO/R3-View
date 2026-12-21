import { extractClozeSummary, hasClozeTokens } from "@/lib/cloze";
import type {
  CardType,
  CertTrack,
  Flashcard,
  FlashcardInput,
} from "@/lib/flashcards-store";

export interface BulkParseError {
  line: number;
  text: string;
  reason: string;
}

export interface BulkParseResult {
  items: FlashcardInput[];
  errors: BulkParseError[];
}

export const MAX_BULK_IMPORT = 200;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function isHeaderRow(line: string): boolean {
  const normalized = line.trim().toLowerCase();
  return (
    /^(front|prompt|question)\s*[\t,]\s*(back|answer)/.test(normalized) ||
    /^track\s*\t\s*domain\s*\t\s*type/.test(normalized)
  );
}

function cleanTsvField(value: string): string {
  return value.replace(/[\t\r\n]+/g, " ").trim();
}

/**
 * Parse pasted TSV (Anki default), "Front :: Back :: Note", CSV, or Cloze lines
 * into validated FlashcardInput drafts with line-level error reporting.
 */
export function parseBulkCards(
  raw: string,
  defaults: { track: CertTrack; domain: string; type: CardType }
): BulkParseResult {
  const items: FlashcardInput[] = [];
  const errors: BulkParseError[] = [];
  const domain = defaults.domain.trim();

  const lines = raw.split(/\r?\n/);
  let sawContent = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNum = idx + 1;
    const trimmed = lines[idx].trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (!sawContent && isHeaderRow(trimmed)) {
      sawContent = true;
      continue;
    }
    sawContent = true;

    if (items.length >= MAX_BULK_IMPORT) {
      errors.push({
        line: lineNum,
        text: trimmed.slice(0, 80),
        reason: `Maximum of ${MAX_BULK_IMPORT} cards per import exceeded.`,
      });
      break;
    }

    if (defaults.type === "cloze") {
      const parts = trimmed.includes("\t")
        ? lines[idx].split("\t").map((s) => s.trim())
        : trimmed.includes("::")
          ? splitClozeNote(trimmed)
          : [trimmed];

      const prompt = parts[0] ?? "";
      const note = parts[1] || undefined;

      if (!hasClozeTokens(prompt)) {
        errors.push({
          line: lineNum,
          text: trimmed.slice(0, 80),
          reason: "Missing {{blank}} cloze token.",
        });
        continue;
      }

      const answer = extractClozeSummary(prompt);
      items.push({
        track: defaults.track,
        domain,
        type: "cloze",
        prompt,
        answer,
        ...(note ? { note } : {}),
      });
      continue;
    }

    let columns: string[];
    if (lines[idx].includes("\t")) {
      columns = lines[idx].split("\t").map((s) => s.trim());
    } else if (trimmed.includes("::")) {
      columns = trimmed.split("::").map((s) => s.trim());
    } else if (trimmed.includes(",")) {
      columns = parseCsvLine(trimmed);
    } else {
      errors.push({
        line: lineNum,
        text: trimmed.slice(0, 80),
        reason: 'Use Tab, "::", or comma to separate prompt and answer.',
      });
      continue;
    }

    const prompt = columns[0] ?? "";
    const answer = columns[1] ?? "";
    const note = columns[2] || undefined;

    if (!prompt || !answer) {
      errors.push({
        line: lineNum,
        text: trimmed.slice(0, 80),
        reason: "Both prompt and answer are required.",
      });
      continue;
    }

    items.push({
      track: defaults.track,
      domain,
      type: defaults.type,
      prompt,
      answer,
      ...(note ? { note } : {}),
    });
  }

  return { items, errors };
}

// Keep {{c1::answer}} intact when checking for a trailing " :: note" separator.
function splitClozeNote(line: string): [string, string?] {
  const withoutTokens = line.replace(/\{\{[^{}]*\}\}/g, (m) =>
    " ".repeat(m.length)
  );
  const sepIndex = withoutTokens.indexOf("::");
  if (sepIndex === -1) {
    return [line];
  }
  const prompt = line.slice(0, sepIndex).trim();
  const note = line.slice(sepIndex + 2).trim();
  return note ? [prompt, note] : [prompt];
}

/** Export flashcards as an Anki-friendly UTF-8 TSV string. */
export function exportCardsToTsv(cards: Flashcard[]): string {
  const header = ["Track", "Domain", "Type", "Prompt", "Answer", "Note"].join(
    "\t"
  );
  const rows = cards.map((card) =>
    [
      cleanTsvField(card.track),
      cleanTsvField(card.domain),
      cleanTsvField(card.type),
      cleanTsvField(card.prompt),
      cleanTsvField(card.answer),
      cleanTsvField(card.note ?? ""),
    ].join("\t")
  );
  return [header, ...rows].join("\n");
}
