import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { unzipSync, type Unzipped } from "fflate";
import { decompress as zstdDecompress } from "fzstd";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import { extractClozeSummary, hasClozeTokens } from "@/lib/cloze";
import { DEFAULT_EASE_FACTOR, MIN_EASE_FACTOR } from "@/lib/sm2";
import type { CardType, CertTrack } from "@/lib/flashcards-store";

export const MAX_APKG_BYTES = 50 * 1024 * 1024;
export const MAX_UNCOMPRESSED_BYTES = 180 * 1024 * 1024;
export const MAX_APKG_CARDS = 5000;
export const MAX_SINGLE_MEDIA_BYTES = 8 * 1024 * 1024;
const MAX_DOMAIN_LENGTH = 120;
const MAX_TEXT_LENGTH = 10000;

export type ApkgFormat = "anki21b" | "anki21" | "anki2";
export type ApkgDomainMode = "subdecks" | "single";

export interface ApkgParseOptions {
  track: CertTrack;
  fallbackDomain: string;
  domainMode: ApkgDomainMode;
  preserveScheduling: boolean;
}

export interface ParsedApkgCard {
  track: CertTrack;
  domain: string;
  ankiDeck: string;
  type: CardType;
  prompt: string;
  answer: string;
  note?: string;
  suspended: boolean;
  lapses: number;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: Date;
  referencedMedia: string[];
}

export interface ExtractedMediaFile {
  filename: string;
  mimeType: string;
  data: Uint8Array;
  sha256: string;
}

export interface ApkgParseResult {
  format: ApkgFormat;
  suggestedTrack: CertTrack | null;
  cards: ParsedApkgCard[];
  mediaFiles: Map<string, ExtractedMediaFile>;
  decks: Array<{ ankiDeck: string; resolvedDomain: string; count: number }>;
  warnings: string[];
  skippedCount: number;
}

interface AnkiTemplate {
  name: string;
  qfmt: string;
  afmt: string;
}

interface AnkiModel {
  id: string;
  name: string;
  isCloze: boolean;
  fields: string[];
  templates: AnkiTemplate[];
}

const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd] as const;

// Private-use sentinels avoid colliding with real card text prior to DB media ID assignment.
const IMG_SENTINEL_RE = /\uE000IMG:([^\uE001|]*)(?:\|([^\uE001]*))?\uE001/g;
const AUDIO_SENTINEL_RE = /\uE000AUDIO:([^\uE001]*)\uE001/g;

const ALLOWED_MEDIA_MIMES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".webm": "audio/webm",
};

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rarr: "→",
  larr: "←",
  times: "×",
  middot: "·",
  bull: "•",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
};

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    sqlJsPromise = (async () => {
      const wasmPath = path.join(
        process.cwd(),
        "node_modules",
        "sql.js",
        "dist",
        "sql-wasm.wasm"
      );
      const wasmBuffer = fs.readFileSync(/*turbopackIgnore: true*/ wasmPath);
      const wasmBinary = wasmBuffer.buffer.slice(
        wasmBuffer.byteOffset,
        wasmBuffer.byteOffset + wasmBuffer.byteLength
      );
      return initSqlJs({ wasmBinary });
    })().catch((err) => {
      sqlJsPromise = null;
      throw err;
    });
  }
  return sqlJsPromise;
}

function isZstdCompressed(data: Uint8Array): boolean {
  return (
    data.length >= 4 &&
    data[0] === ZSTD_MAGIC[0] &&
    data[1] === ZSTD_MAGIC[1] &&
    data[2] === ZSTD_MAGIC[2] &&
    data[3] === ZSTD_MAGIC[3]
  );
}

function maybeDecompressZstd(data: Uint8Array): Uint8Array {
  return isZstdCompressed(data) ? zstdDecompress(data) : data;
}

interface ProtoField {
  fieldNumber: number;
  wireType: number;
  varint?: bigint;
  bytes?: Uint8Array;
}

/** Minimal protobuf wire decoder for Anki v18 config & media manifests. */
function decodeProtoFields(buffer: Uint8Array): ProtoField[] {
  const fields: ProtoField[] = [];
  let offset = 0;

  const readVarint = (): bigint | null => {
    let result = BigInt(0);
    let shift = BigInt(0);
    while (offset < buffer.length) {
      const byte = buffer[offset++];
      result |= BigInt(byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return result;
      shift += BigInt(7);
      if (shift > BigInt(70)) return null;
    }
    return null;
  };

  while (offset < buffer.length) {
    const tag = readVarint();
    if (tag === null) break;
    const fieldNumber = Number(tag >> BigInt(3));
    const wireType = Number(tag & BigInt(7));
    if (fieldNumber <= 0) break;

    if (wireType === 0) {
      const varint = readVarint();
      if (varint === null) break;
      fields.push({ fieldNumber, wireType, varint });
    } else if (wireType === 1) {
      if (offset + 8 > buffer.length) break;
      offset += 8;
      fields.push({ fieldNumber, wireType });
    } else if (wireType === 2) {
      const lenBig = readVarint();
      if (lenBig === null) break;
      const len = Number(lenBig);
      if (!Number.isSafeInteger(len) || len < 0 || offset + len > buffer.length) {
        break;
      }
      fields.push({
        fieldNumber,
        wireType,
        bytes: buffer.subarray(offset, offset + len),
      });
      offset += len;
    } else if (wireType === 5) {
      if (offset + 4 > buffer.length) break;
      offset += 4;
      fields.push({ fieldNumber, wireType });
    } else {
      break;
    }
  }

  return fields;
}

const utf8Decoder = new TextDecoder("utf-8", { fatal: false });

function parseMediaManifest(raw: Uint8Array | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw || raw.length === 0) return map;

  const data = maybeDecompressZstd(raw);

  // Legacy JSON format: {"0": "image.png", ...}
  try {
    const text = utf8Decoder.decode(data).trim();
    if (text.startsWith("{")) {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === "string" && value.trim()) {
          map.set(key, value.trim());
        }
      }
      return map;
    }
  } catch {
    // Fall through to protobuf manifest decoder.
  }

  // Modern anki21b protobuf format: MediaEntries { repeated MediaEntry entries = 1 }
  // MediaEntry { string name = 1; uint32 size = 2; bytes sha1 = 3; }
  const outer = decodeProtoFields(data);
  let idx = 0;
  for (const entry of outer) {
    if (entry.fieldNumber !== 1 || !entry.bytes) continue;
    const inner = decodeProtoFields(entry.bytes);
    const nameField = inner.find((f) => f.fieldNumber === 1 && f.bytes);
    if (nameField?.bytes) {
      const name = utf8Decoder.decode(nameField.bytes).trim();
      if (name) {
        map.set(String(idx), name);
      }
    }
    idx += 1;
  }

  return map;
}

function decodeHtmlEntities(input: string): string {
  return input.replace(
    /&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g,
    (full, entity: string) => {
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        const code = Number.parseInt(entity.slice(2), 16);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : full;
      }
      if (entity.startsWith("#")) {
        const code = Number.parseInt(entity.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : full;
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? full;
    }
  );
}

function sanitizeMediaFilename(raw: string): string {
  let decoded = raw.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep original if percent-encoding is malformed.
  }
  decoded = decodeHtmlEntities(decoded).replace(/\\/g, "/");
  const base = path.posix.basename(decoded).trim();
  return base.replace(/[\uE000\uE001|[\]\r\n]/g, "");
}

function htmlToTextWithSentinels(
  html: string,
  referencedMedia: Set<string>,
  options?: { preserveCloze?: boolean }
): string {
  if (!html) return "";

  let s = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");

  // Convert [sound:file.mp3] tokens to audio sentinels.
  s = s.replace(/\[sound:([^\]]+)\]/gi, (_, rawName: string) => {
    const filename = sanitizeMediaFilename(rawName);
    if (!filename) return "";
    referencedMedia.add(filename);
    return `\n\uE000AUDIO:${filename}\uE001\n`;
  });

  // Convert <img src="..." alt="..."> tags to image sentinels.
  s = s.replace(/<img\b[^>]*>/gi, (tag) => {
    const srcMatch =
      tag.match(/\bsrc\s*=\s*"([^"]*)"/i) ??
      tag.match(/\bsrc\s*=\s*'([^']*)'/i) ??
      tag.match(/\bsrc\s*=\s*([^\s>]+)/i);
    if (!srcMatch) return "";
    const rawSrc = srcMatch[1].trim();
    if (/^(?:data:|https?:|javascript:)/i.test(rawSrc)) {
      return "";
    }
    const filename = sanitizeMediaFilename(rawSrc);
    if (!filename) return "";
    const altMatch =
      tag.match(/\balt\s*=\s*"([^"]*)"/i) ??
      tag.match(/\balt\s*=\s*'([^']*)'/i);
    const alt = altMatch
      ? decodeHtmlEntities(altMatch[1])
          .replace(/[\uE000\uE001|[\]\r\n]/g, " ")
          .trim()
      : "";
    referencedMedia.add(filename);
    return `\n\uE000IMG:${filename}|${alt}\uE001\n`;
  });

  // Preserve block structure as readable newlines.
  s = s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/(?:p|div|tr|h[1-6]|li|blockquote|pre|section|article)>/gi, "\n")
    .replace(/<hr\b[^>]*>/gi, "\n");

  // Strip remaining HTML tags.
  s = s.replace(/<[^>]+>/g, "");
  s = decodeHtmlEntities(s);

  // Strip stray template markers if any leaked through.
  if (!options?.preserveCloze) {
    s = s.replace(/\{\{[^}]+\}\}/g, "");
  }

  return normalizeMultiline(s);
}

function normalizeMultiline(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function clampText(input: string, maxLen = MAX_TEXT_LENGTH): string {
  if (input.length <= maxLen) return input;
  return `${input.slice(0, maxLen - 1).trimEnd()}…`;
}

function expandClozeForOrdinal(raw: string, targetOrd: number): string {
  return raw.replace(
    /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi,
    (_full, numStr: string, answer: string, hint?: string) => {
      const num = Number.parseInt(numStr, 10);
      const cleanAnswer = answer.replace(/<[^>]+>/g, "").trim();
      const cleanHint = hint?.replace(/<[^>]+>/g, "").trim();
      if (num === targetOrd) {
        if (!cleanAnswer) return "";
        const safeAnswer = cleanAnswer.replace(/[{}]/g, "");
        if (cleanHint) {
          const safeHint = cleanHint.replace(/[{}]/g, "");
          return `{{c${num}::${safeAnswer}::${safeHint}}}`;
        }
        return `{{c${num}::${safeAnswer}}}`;
      }
      return answer;
    }
  );
}

function stripTagsValue(val: string): string {
  return val
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(", ");
}

function renderAnkiTemplate(
  template: string,
  fieldMap: Map<string, string>,
  context: { deck: string; subdeck: string; tags: string; typeName: string }
): string {
  let out = template;

  const lookup = (rawName: string): string => {
    const clean = rawName
      .trim()
      .replace(/^(?:text|hint|type|cloze|kanji|kana|furigana|edit):/i, "")
      .trim();
    if (clean === "Deck") return context.deck;
    if (clean === "Subdeck") return context.subdeck;
    if (clean === "Tags") return context.tags;
    if (clean === "Type") return context.typeName;
    if (clean === "FrontSide") return "";
    return fieldMap.get(clean) ?? "";
  };

  const hasContent = (rawName: string): boolean => {
    const val = lookup(rawName);
    return val.replace(/<[^>]+>/g, "").trim().length > 0 || /<img\b|\[sound:/i.test(val);
  };

  // Evaluate conditional blocks inside-out (bounded iterations prevent runaway nesting).
  for (let pass = 0; pass < 5; pass += 1) {
    const prev = out;
    out = out.replace(
      /\{\{([#^])([^{}]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g,
      (_full, op: string, name: string, body: string) => {
        const present = hasContent(name);
        if (op === "#") return present ? body : "";
        return present ? "" : body;
      }
    );
    if (out === prev) break;
  }

  // Substitute field tokens.
  out = out.replace(/\{\{([^{}]+)\}\}/g, (_full, rawToken: string) => {
    const trimmed = rawToken.trim();
    if (trimmed === "FrontSide" || /^type:/i.test(trimmed)) return "";
    if (/^text:/i.test(trimmed)) {
      return lookup(trimmed).replace(/<[^>]+>/g, "");
    }
    return lookup(trimmed);
  });

  return out;
}

function tableExists(db: Database, name: string): boolean {
  const res = db.exec(
    `SELECT 1 FROM sqlite_master WHERE type='table' AND name='${name.replace(/'/g, "''")}' LIMIT 1`
  );
  return res.length > 0 && res[0].values.length > 0;
}

// Anki v18 schemas use custom collations (e.g. `COLLATE unicase`) absent in sql.js,
// causing "no query solution" on WITHOUT ROWID tables like `fields` and `templates`.
function patchUnknownCollations(db: Database): void {
  const res = db.exec(
    "SELECT rowid, sql FROM sqlite_master WHERE sql IS NOT NULL"
  );
  if (res.length === 0) return;

  const updates: Array<[string, number]> = [];
  for (const row of res[0].values) {
    const rowid = Number(row[0]);
    const sql = typeof row[1] === "string" ? row[1] : "";
    if (!sql || !Number.isFinite(rowid)) continue;
    const patched = sql.replace(
      /\bCOLLATE\s+["'`]?([a-zA-Z_][a-zA-Z0-9_]*)["'`]?/gi,
      (full, name: string) => {
        const upper = name.toUpperCase();
        return upper === "BINARY" || upper === "NOCASE" || upper === "RTRIM"
          ? full
          : "COLLATE NOCASE";
      }
    );
    if (patched !== sql) {
      updates.push([patched, rowid]);
    }
  }

  if (updates.length === 0) return;
  db.run("PRAGMA writable_schema = ON");
  try {
    for (const [sql, rowid] of updates) {
      db.run("UPDATE sqlite_master SET sql = ? WHERE rowid = ?", [sql, rowid]);
    }
  } finally {
    db.run("PRAGMA writable_schema = RESET");
  }
}

function readCollectionMeta(db: Database): {
  crtSeconds: number;
  decks: Map<string, string>;
  models: Map<string, AnkiModel>;
} {
  let crtSeconds = Math.floor(Date.now() / 1000);
  const decks = new Map<string, string>();
  const models = new Map<string, AnkiModel>();

  if (tableExists(db, "col")) {
    const colRes = db.exec("SELECT crt, models, decks FROM col LIMIT 1");
    if (colRes.length > 0 && colRes[0].values.length > 0) {
      const [crtVal, modelsRaw, decksRaw] = colRes[0].values[0];
      if (typeof crtVal === "number" && Number.isFinite(crtVal)) {
        crtSeconds = crtVal;
      }

      if (typeof decksRaw === "string" && decksRaw.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(decksRaw) as Record<
            string,
            { name?: unknown }
          >;
          for (const [id, deck] of Object.entries(parsed)) {
            if (typeof deck?.name === "string" && deck.name.trim()) {
              decks.set(id, deck.name.replace(/\x1f/g, "::").trim());
            }
          }
        } catch {
          // Ignore malformed legacy decks JSON if v18 tables exist.
        }
      }

      if (typeof modelsRaw === "string" && modelsRaw.trim().startsWith("{")) {
        try {
          const parsed = JSON.parse(modelsRaw) as Record<
            string,
            {
              name?: unknown;
              type?: unknown;
              flds?: Array<{ name?: unknown; ord?: unknown }>;
              tmpls?: Array<{
                name?: unknown;
                qfmt?: unknown;
                afmt?: unknown;
                ord?: unknown;
              }>;
            }
          >;
          for (const [id, model] of Object.entries(parsed)) {
            const flds = Array.isArray(model?.flds)
              ? [...model.flds]
                  .sort((a, b) => Number(a?.ord ?? 0) - Number(b?.ord ?? 0))
                  .map((f) => String(f?.name ?? ""))
              : [];
            const tmpls = Array.isArray(model?.tmpls)
              ? [...model.tmpls]
                  .sort((a, b) => Number(a?.ord ?? 0) - Number(b?.ord ?? 0))
                  .map((t) => ({
                    name: String(t?.name ?? "Card"),
                    qfmt: String(t?.qfmt ?? ""),
                    afmt: String(t?.afmt ?? ""),
                  }))
              : [];
            models.set(id, {
              id,
              name: String(model?.name ?? "Note"),
              isCloze: Number(model?.type ?? 0) === 1,
              fields: flds,
              templates: tmpls,
            });
          }
        } catch {
          // Ignore malformed legacy models JSON if v18 tables exist.
        }
      }
    }
  }

  // Schema v18 (anki21b) dedicated tables.
  if (tableExists(db, "decks")) {
    const res = db.exec("SELECT id, name FROM decks");
    if (res.length > 0) {
      for (const row of res[0].values) {
        const id = String(row[0]);
        const rawName = String(row[1] ?? "").replace(/\x1f/g, "::").trim();
        if (rawName) decks.set(id, rawName);
      }
    }
  }

  if (
    tableExists(db, "notetypes") &&
    tableExists(db, "fields") &&
    tableExists(db, "templates")
  ) {
    const ntRes = db.exec("SELECT id, name, config FROM notetypes");
    const fldRes = db.exec(
      "SELECT ntid, ord, name FROM fields ORDER BY ntid, ord"
    );
    const tmplRes = db.exec(
      "SELECT ntid, ord, name, config FROM templates ORDER BY ntid, ord"
    );

    const fieldsByNt = new Map<string, string[]>();
    if (fldRes.length > 0) {
      for (const row of fldRes[0].values) {
        const ntid = String(row[0]);
        const list = fieldsByNt.get(ntid) ?? [];
        list.push(String(row[2] ?? ""));
        fieldsByNt.set(ntid, list);
      }
    }

    const tmplsByNt = new Map<string, AnkiTemplate[]>();
    if (tmplRes.length > 0) {
      for (const row of tmplRes[0].values) {
        const ntid = String(row[0]);
        const name = String(row[2] ?? "Card");
        const cfg = row[3] instanceof Uint8Array ? row[3] : new Uint8Array();
        const cfgFields = decodeProtoFields(cfg);
        const qfmtBytes = cfgFields.find((f) => f.fieldNumber === 1 && f.bytes)?.bytes;
        const afmtBytes = cfgFields.find((f) => f.fieldNumber === 2 && f.bytes)?.bytes;
        const list = tmplsByNt.get(ntid) ?? [];
        list.push({
          name,
          qfmt: qfmtBytes ? utf8Decoder.decode(qfmtBytes) : "",
          afmt: afmtBytes ? utf8Decoder.decode(afmtBytes) : "",
        });
        tmplsByNt.set(ntid, list);
      }
    }

    if (ntRes.length > 0) {
      for (const row of ntRes[0].values) {
        const id = String(row[0]);
        const name = String(row[1] ?? "Note");
        const cfg = row[2] instanceof Uint8Array ? row[2] : new Uint8Array();
        const cfgFields = decodeProtoFields(cfg);
        const kindField = cfgFields.find((f) => f.fieldNumber === 1 && f.varint !== undefined);
        const isCloze = kindField?.varint === BigInt(1);
        models.set(id, {
          id,
          name,
          isCloze,
          fields: fieldsByNt.get(id) ?? [],
          templates: tmplsByNt.get(id) ?? [],
        });
      }
    }
  }

  return { crtSeconds, decks, models };
}

function inferSuggestedTrack(deckNames: Iterable<string>): CertTrack | null {
  const joined = Array.from(deckNames).join(" ").toLowerCase();
  const hasAws = /\b(aws|clf-?c02|cloud practitioner|s3|ec2|iam|vpc)\b/.test(
    joined
  );
  const hasCcna = /\b(ccna|cisco|ospf|eigrp|bgp|vlan|ios)\b/.test(joined);
  if (hasAws && !hasCcna) return "AWS";
  if (hasCcna && !hasAws) return "CCNA";
  return null;
}

function resolveDeckDomainMap(
  ankiDecks: Set<string>,
  options: ApkgParseOptions
): Map<string, string> {
  const resolved = new Map<string, string>();
  const fallback = options.fallbackDomain.trim().slice(0, MAX_DOMAIN_LENGTH) || "Imported";

  if (options.domainMode === "single") {
    for (const deck of ankiDecks) {
      resolved.set(deck, fallback);
    }
    return resolved;
  }

  const nonDefault = Array.from(ankiDecks).filter(
    (d) => d && d.toLowerCase() !== "default"
  );
  const partsList = nonDefault.map((d) =>
    d
      .split("::")
      .map((p) => p.trim())
      .filter(Boolean)
  );

  // Strip a shared root deck name when multiple subdecks share it.
  let sharedPrefix = 0;
  if (partsList.length > 1) {
    const first = partsList[0];
    while (
      sharedPrefix < first.length - 1 &&
      partsList.every((parts) => parts.length > sharedPrefix + 1 && parts[sharedPrefix] === first[sharedPrefix])
    ) {
      sharedPrefix += 1;
    }
  }

  for (const deck of ankiDecks) {
    if (!deck || deck.toLowerCase() === "default") {
      resolved.set(deck, fallback);
      continue;
    }
    const parts = deck
      .split("::")
      .map((p) => p.trim())
      .filter(Boolean);
    const trimmed =
      sharedPrefix > 0 && parts.length > sharedPrefix
        ? parts.slice(sharedPrefix).join(" / ")
        : parts.join(" / ");
    const safe = (trimmed || fallback).slice(0, MAX_DOMAIN_LENGTH).trim();
    resolved.set(deck, safe || fallback);
  }

  return resolved;
}

function extractArchive(zipBytes: Uint8Array): Unzipped {
  if (zipBytes.length < 4 || zipBytes[0] !== 0x50 || zipBytes[1] !== 0x4b) {
    throw new Error("File is not a valid .apkg (ZIP) archive.");
  }

  let totalUncompressed = 0;
  try {
    return unzipSync(zipBytes, {
      filter(file) {
        const size = file.originalSize ?? 0;
        totalUncompressed += size;
        if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
          throw new Error(
            "Archive exceeds the maximum uncompressed size limit (180 MB)."
          );
        }
        return true;
      },
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes("180 MB")) {
      throw err;
    }
    throw new Error("Unable to unpack .apkg archive. The file may be corrupted.");
  }
}

function pickDbEntry(files: Unzipped): { format: ApkgFormat; bytes: Uint8Array } {
  const candidates: Array<{ name: string; format: ApkgFormat }> = [
    { name: "collection.anki21b", format: "anki21b" },
    { name: "collection.anki21", format: "anki21" },
    { name: "collection.anki2", format: "anki2" },
  ];

  for (const candidate of candidates) {
    const entry = files[candidate.name];
    if (entry && entry.length > 0) {
      return { format: candidate.format, bytes: maybeDecompressZstd(entry) };
    }
  }

  throw new Error(
    "No Anki collection database found inside the .apkg archive."
  );
}

export async function parseApkgBuffer(
  zipBytes: Uint8Array,
  options: ApkgParseOptions
): Promise<ApkgParseResult> {
  const warnings: string[] = [];
  const files = extractArchive(zipBytes);
  const { format, bytes: dbBytes } = pickDbEntry(files);

  const SQL = await getSqlJs();
  const db = new SQL.Database(dbBytes);

  try {
    patchUnknownCollations(db);

    if (!tableExists(db, "notes") || !tableExists(db, "cards")) {
      throw new Error(
        "The .apkg database is missing required notes/cards tables."
      );
    }

    const { crtSeconds, decks, models } = readCollectionMeta(db);
    const mediaManifest = parseMediaManifest(files.media);
    const filenameToArchiveKey = new Map<string, string>();
    for (const [archiveKey, filename] of mediaManifest.entries()) {
      filenameToArchiveKey.set(filename, archiveKey);
    }

    const cardQuery = db.exec(
      `SELECT c.did, c.ord, c.type, c.queue, c.due, c.ivl, c.factor, c.reps, c.lapses,
              n.mid, n.flds, n.tags
       FROM cards c
       JOIN notes n ON n.id = c.nid
       ORDER BY c.did, c.nid, c.ord
       LIMIT ${MAX_APKG_CARDS + 1}`
    );

    const rows = cardQuery.length > 0 ? cardQuery[0].values : [];
    const hitLimit = rows.length > MAX_APKG_CARDS;
    const processRows = hitLimit ? rows.slice(0, MAX_APKG_CARDS) : rows;
    if (hitLimit) {
      warnings.push(
        `Archive contains more than ${MAX_APKG_CARDS} cards; only the first ${MAX_APKG_CARDS} were parsed.`
      );
    }

    const now = new Date();
    const usedDecks = new Set<string>();
    const rawParsed: Array<Omit<ParsedApkgCard, "domain">> = [];
    const allReferencedMedia = new Set<string>();
    let skippedCount = 0;

    for (const row of processRows) {
      const did = String(row[0] ?? "");
      const ord = Number(row[1] ?? 0);
      const cardTypeNum = Number(row[2] ?? 0);
      const queue = Number(row[3] ?? 0);
      const due = Number(row[4] ?? 0);
      const ivl = Number(row[5] ?? 0);
      const factor = Number(row[6] ?? 0);
      const reps = Number(row[7] ?? 0);
      const lapses = Number(row[8] ?? 0);
      const mid = String(row[9] ?? "");
      const fldsRaw = String(row[10] ?? "");
      const tagsRaw = String(row[11] ?? "");

      const fieldValues = fldsRaw.split("\x1f");
      if (
        fieldValues.some((v) =>
          /please update to the latest anki version/i.test(v)
        )
      ) {
        skippedCount += 1;
        continue;
      }

      const ankiDeck = decks.get(did) ?? "Default";
      const subdeck = ankiDeck.split("::").pop()?.trim() || ankiDeck;
      const model = models.get(mid);
      const fieldMap = new Map<string, string>();
      if (model) {
        model.fields.forEach((name, idx) => {
          fieldMap.set(name, fieldValues[idx] ?? "");
        });
      }

      const tagsText = stripTagsValue(tagsRaw);
      const template = model?.templates[ord] ?? model?.templates[0];
      const referencedMedia = new Set<string>();

      const isClozeModel =
        Boolean(model?.isCloze) ||
        Boolean(template && /\{\{cloze:/i.test(template.qfmt)) ||
        fieldValues.some((v) => /\{\{c\d+::/i.test(v));

      let cardType: CardType = "standard";
      let prompt = "";
      let answer = "";
      let note: string | undefined;

      if (isClozeModel) {
        const clozeIndex =
          fieldValues.findIndex((v) => /\{\{c\d+::/i.test(v)) >= 0
            ? fieldValues.findIndex((v) => /\{\{c\d+::/i.test(v))
            : 0;
        const rawCloze = fieldValues[clozeIndex] ?? "";
        const expanded = expandClozeForOrdinal(rawCloze, ord + 1);
        prompt = htmlToTextWithSentinels(expanded, referencedMedia, {
          preserveCloze: true,
        });

        if (!hasClozeTokens(prompt)) {
          skippedCount += 1;
          continue;
        }

        cardType = "cloze";
        answer = extractClozeSummary(prompt);

        const extraParts: string[] = [];
        fieldValues.forEach((val, idx) => {
          if (idx === clozeIndex || !val.trim()) return;
          const cleaned = htmlToTextWithSentinels(val, referencedMedia);
          if (cleaned) extraParts.push(cleaned);
        });
        if (tagsText) extraParts.push(`Tags: ${tagsText}`);
        if (extraParts.length > 0) {
          note = extraParts.join("\n\n");
        }
      } else {
        const typeMatch = template?.qfmt.match(/\{\{type:([^{}]+)\}\}/i);
        if (typeMatch) {
          const typedFieldName = typeMatch[1].trim();
          const typedRaw = fieldMap.get(typedFieldName) ?? fieldValues[1] ?? "";
          const typedClean = htmlToTextWithSentinels(typedRaw, referencedMedia);

          const rawPrompt = template
            ? renderAnkiTemplate(template.qfmt, fieldMap, {
                deck: ankiDeck,
                subdeck,
                tags: tagsText,
                typeName: model?.name ?? "Note",
              })
            : (fieldValues[0] ?? "");
          prompt = htmlToTextWithSentinels(rawPrompt, referencedMedia);
          answer = typedClean;
          cardType = typedClean ? "match" : "standard";

          if (template) {
            const afmtBody = template.afmt.includes("<hr id=answer>")
              ? template.afmt.split(/<hr\b[^>]*id\s*=\s*["']?answer["']?[^>]*>/i)[1] ?? ""
              : template.afmt.replace(/\{\{FrontSide\}\}/gi, "");
            const backExtra = htmlToTextWithSentinels(
              renderAnkiTemplate(afmtBody, fieldMap, {
                deck: ankiDeck,
                subdeck,
                tags: tagsText,
                typeName: model?.name ?? "Note",
              }),
              referencedMedia
            );
            const noteParts: string[] = [];
            if (backExtra && backExtra !== answer) noteParts.push(backExtra);
            if (tagsText) noteParts.push(`Tags: ${tagsText}`);
            if (noteParts.length > 0) note = noteParts.join("\n\n");
          }
        } else if (template && template.qfmt.trim()) {
          const rawFront = renderAnkiTemplate(template.qfmt, fieldMap, {
            deck: ankiDeck,
            subdeck,
            tags: tagsText,
            typeName: model?.name ?? "Note",
          });
          const rawAfmt = template.afmt.replace(/\{\{FrontSide\}\}/gi, "");
          const afmtBackPart = /<hr\b[^>]*id\s*=\s*["']?answer["']?[^>]*>/i.test(
            rawAfmt
          )
            ? rawAfmt
                .split(/<hr\b[^>]*id\s*=\s*["']?answer["']?[^>]*>/i)
                .slice(1)
                .join("\n")
            : rawAfmt;
          const rawBack = renderAnkiTemplate(afmtBackPart, fieldMap, {
            deck: ankiDeck,
            subdeck,
            tags: tagsText,
            typeName: model?.name ?? "Note",
          });

          prompt = htmlToTextWithSentinels(rawFront, referencedMedia);
          answer = htmlToTextWithSentinels(rawBack, referencedMedia);

          // Fall back to direct fields if custom template produced blank output.
          if (!prompt && fieldValues[0]) {
            prompt = htmlToTextWithSentinels(fieldValues[0], referencedMedia);
          }
          if (!answer && fieldValues[1]) {
            answer = htmlToTextWithSentinels(fieldValues[1], referencedMedia);
          }
          const extraNotes: string[] = [];
          if (fieldValues.length > 2) {
            for (let i = 2; i < fieldValues.length; i += 1) {
              const extra = htmlToTextWithSentinels(
                fieldValues[i],
                referencedMedia
              );
              if (extra && !answer.includes(extra) && !prompt.includes(extra)) {
                extraNotes.push(extra);
              }
            }
          }
          if (tagsText) extraNotes.push(`Tags: ${tagsText}`);
          if (extraNotes.length > 0) note = extraNotes.join("\n\n");
        } else {
          prompt = htmlToTextWithSentinels(fieldValues[0] ?? "", referencedMedia);
          answer = htmlToTextWithSentinels(fieldValues[1] ?? "", referencedMedia);
          const extraNotes: string[] = [];
          if (fieldValues.length > 2) {
            for (let i = 2; i < fieldValues.length; i += 1) {
              const extra = htmlToTextWithSentinels(
                fieldValues[i],
                referencedMedia
              );
              if (extra) extraNotes.push(extra);
            }
          }
          if (tagsText) extraNotes.push(`Tags: ${tagsText}`);
          if (extraNotes.length > 0) note = extraNotes.join("\n\n");
        }
      }

      prompt = clampText(prompt);
      answer = clampText(answer);
      note = note ? clampText(note) : undefined;

      if (!prompt || !answer) {
        skippedCount += 1;
        continue;
      }

      usedDecks.add(ankiDeck);
      for (const fname of referencedMedia) {
        allReferencedMedia.add(fname);
      }

      let suspended = false;
      let nextReviewAt = now;
      let intervalDays = 0;
      let easeFactor = DEFAULT_EASE_FACTOR;
      let repetitions = 0;
      let cardLapses = 0;

      if (options.preserveScheduling) {
        suspended = queue === -1;
        cardLapses = Math.max(0, Math.trunc(lapses));
        repetitions = Math.max(0, Math.trunc(reps));
        easeFactor =
          factor > 0
            ? Math.max(MIN_EASE_FACTOR, Number((factor / 1000).toFixed(2)))
            : DEFAULT_EASE_FACTOR;

        if (cardTypeNum === 2) {
          intervalDays = ivl > 0 ? Math.trunc(ivl) : 0;
          const dueMs = (crtSeconds + due * 86400) * 1000;
          if (Number.isFinite(dueMs)) {
            nextReviewAt = new Date(dueMs);
          }
        } else if (cardTypeNum === 1 || cardTypeNum === 3) {
          const dueMs = due > 1_000_000_000 ? due * 1000 : now.getTime();
          nextReviewAt = new Date(dueMs);
        }
      }

      rawParsed.push({
        track: options.track,
        ankiDeck,
        type: cardType,
        prompt,
        answer,
        ...(note ? { note } : {}),
        suspended,
        lapses: cardLapses,
        intervalDays,
        easeFactor,
        repetitions,
        nextReviewAt,
        referencedMedia: Array.from(referencedMedia),
      });
    }

    const domainMap = resolveDeckDomainMap(usedDecks, options);
    const deckCounts = new Map<string, number>();
    const cards: ParsedApkgCard[] = rawParsed.map((item) => {
      const domain =
        domainMap.get(item.ankiDeck) ??
        (options.fallbackDomain.trim() || "Imported");
      deckCounts.set(item.ankiDeck, (deckCounts.get(item.ankiDeck) ?? 0) + 1);
      return {
        ...item,
        domain,
      };
    });

    // Extract only media files referenced by parsed cards.
    const mediaFiles = new Map<string, ExtractedMediaFile>();
    let missingMediaCount = 0;
    let rejectedMediaCount = 0;

    for (const filename of allReferencedMedia) {
      const archiveKey = filenameToArchiveKey.get(filename);
      if (!archiveKey || !files[archiveKey]) {
        missingMediaCount += 1;
        continue;
      }

      const rawMedia = maybeDecompressZstd(files[archiveKey]);
      if (rawMedia.length === 0 || rawMedia.length > MAX_SINGLE_MEDIA_BYTES) {
        rejectedMediaCount += 1;
        continue;
      }

      const ext = path.posix.extname(filename).toLowerCase();
      const mimeType = ALLOWED_MEDIA_MIMES[ext];
      if (!mimeType) {
        rejectedMediaCount += 1;
        continue;
      }

      const sha256 = crypto
        .createHash("sha256")
        .update(rawMedia)
        .digest("hex");

      mediaFiles.set(filename, {
        filename,
        mimeType,
        data: rawMedia,
        sha256,
      });
    }

    if (missingMediaCount > 0) {
      warnings.push(
        `${missingMediaCount} referenced media ${missingMediaCount === 1 ? "file was" : "files were"} missing from the archive.`
      );
    }
    if (rejectedMediaCount > 0) {
      warnings.push(
        `${rejectedMediaCount} media ${rejectedMediaCount === 1 ? "file was" : "files were"} skipped (unsupported type or larger than 8 MB).`
      );
    }

    const deckSummaries = Array.from(deckCounts.entries())
      .map(([ankiDeck, count]) => ({
        ankiDeck,
        resolvedDomain: domainMap.get(ankiDeck) ?? options.fallbackDomain,
        count,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      format,
      suggestedTrack: inferSuggestedTrack(usedDecks),
      cards,
      mediaFiles,
      decks: deckSummaries,
      warnings,
      skippedCount,
    };
  } finally {
    db.close();
  }
}

/** Replace internal media sentinels with validated app media tokens. */
export function resolveMediaSentinels(
  text: string,
  filenameToMediaId: Map<string, string>
): string {
  return text
    .replace(
      IMG_SENTINEL_RE,
      (_full, filename: string, alt: string | undefined) => {
        const id = filenameToMediaId.get(filename);
        if (!id) return `[Missing image: ${filename}]`;
        const cleanAlt = (alt ?? "").replace(/[\]|]/g, " ").trim();
        return cleanAlt
          ? `[[img:/api/flashcards/media/${id}|${cleanAlt}]]`
          : `[[img:/api/flashcards/media/${id}]]`;
      }
    )
    .replace(AUDIO_SENTINEL_RE, (_full, filename: string) => {
      const id = filenameToMediaId.get(filename);
      if (!id) return `[Missing audio: ${filename}]`;
      const cleanLabel = filename.replace(/[\]|]/g, " ").trim();
      return cleanLabel
        ? `[[audio:/api/flashcards/media/${id}|${cleanLabel}]]`
        : `[[audio:/api/flashcards/media/${id}]]`;
    });
}

/** Replace internal media sentinels with readable placeholders for previews and dedupe checks. */
export function stripMediaSentinelsForPreview(text: string): string {
  return text
    .replace(IMG_SENTINEL_RE, "[Image]")
    .replace(AUDIO_SENTINEL_RE, "[Audio]")
    .replace(/\s+/g, " ")
    .trim();
}
