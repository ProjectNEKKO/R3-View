"use client";

import { parseCardContent } from "@/lib/card-content";
import { parseClozeSegments } from "@/lib/cloze";

interface CardContentProps {
  text: string;
  cloze?: boolean;
  revealed?: boolean;
  className?: string;
}

export function CardContent({
  text,
  cloze = false,
  revealed = false,
  className,
}: CardContentProps) {
  const parts = parseCardContent(text);

  return (
    <span className={className ? `whitespace-pre-line ${className}` : "whitespace-pre-line"}>
      {parts.map((part, idx) => {
        if (part.kind === "image") {
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={idx}
              src={part.src}
              alt={part.alt}
              loading="lazy"
              className="my-2 block max-h-72 max-w-full rounded-md border border-[var(--border-subtle)] bg-[var(--background)] object-contain"
            />
          );
        }

        if (part.kind === "audio") {
          return (
            <audio
              key={idx}
              controls
              preload="none"
              src={part.src}
              aria-label={part.label}
              className="my-2 block h-9 w-full max-w-sm"
            />
          );
        }

        if (!cloze) {
          return <span key={idx}>{part.value}</span>;
        }

        return (
          <span key={idx}>
            {parseClozeSegments(part.value).map((seg, segIdx) =>
              seg.kind === "text" ? (
                <span key={segIdx}>{seg.value}</span>
              ) : revealed ? (
                <span
                  key={segIdx}
                  className="mx-0.5 inline-block rounded bg-[var(--accent-ccna)]/10 px-1.5 py-0.5 font-mono text-[0.92em] font-semibold text-[var(--accent-ccna)]"
                >
                  {seg.answer}
                </span>
              ) : (
                <span
                  key={segIdx}
                  className="mx-0.5 inline-block rounded border border-[var(--accent-ccna)]/40 bg-[var(--surface-muted)] px-2 py-0.5 font-mono text-[0.88em] text-[var(--accent-ccna)]"
                >
                  {seg.hint ? `[${seg.hint}]` : "[...]"}
                </span>
              )
            )}
          </span>
        );
      })}
    </span>
  );
}
