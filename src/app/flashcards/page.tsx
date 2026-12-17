import type { Metadata } from "next";
import { FlashcardWorkspace } from "@/components/flashcards/FlashcardWorkspace";

export const metadata: Metadata = {
  title: "Flashcards — Cert Command Center",
  description:
    "Anki-style SM-2 spaced repetition deck for Cisco CCNA and AWS CLF-C02.",
};

export default function FlashcardsPage() {
  return <FlashcardWorkspace />;
}
