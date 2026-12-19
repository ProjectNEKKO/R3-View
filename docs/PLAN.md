# PLAN.md — Cert Command Center

Source of truth for project scope and incremental build order (see `Project_Initial_Structure.md`).

## Build Slices (Incremental)
1. **Scaffold & Navigation Shell** *(Current)* — Runnable Next.js App Router skeleton, routes, and `GEMINI.md` workflow.
2. **Database & Domain Models** — PostgreSQL schema (`prisma/schema.prisma`) for cards, review logs, lab runbooks, and missed quiz items.
3. **Interactive CCNA Drills** — Pure TypeScript `subnet.ts` math engine + timed `/drills/subnetting` UI + searchable `/drills/cheat-sheet`.
4. **Unified Spaced-Repetition Deck** — `sm2.ts` scheduler + `/flashcards` keyboard-first review queue + Command/Service Match mode.
5. **Lab Runbook & AWS Hygiene Checklist** — `/labs` structured logger + persistent AWS teardown checklist.
6. **Weak-Area Mock Drill & Dashboard** — `/quiz` Quick 10-Question Drill + `/` Domain Readiness & Weekday/Weekend Study Heatmap.
