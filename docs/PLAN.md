# PLAN.md — Cert Command Center

Source of truth for project scope and incremental build order (see `Project_Initial_Structure.md`).

## Build Slices (Incremental)
1. **Scaffold & Navigation Shell** *(Done)* — Runnable Next.js App Router skeleton, routes, and `GEMINI.md` workflow.
2. **Database & Domain Models** *(Done — Flashcards; remaining models added per slice)* — PostgreSQL + Prisma 7 (`prisma/schema.prisma`, Docker Compose `postgres` + `migrate`) for flashcards and review logs.
3. **Interactive CCNA Drills** *(Next)* — Pure TypeScript `subnet.ts` math engine + timed `/drills/subnetting` UI + searchable `/drills/cheat-sheet`.
4. **Unified Spaced-Repetition Deck** *(Done)* — `sm2.ts` scheduler + `/flashcards` keyboard-first review queue + Command/Service Match mode (PostgreSQL-backed).
5. **Lab Runbook & AWS Hygiene Checklist** — `/labs` structured logger + persistent AWS teardown checklist.
6. **Weak-Area Mock Drill & Dashboard** — `/quiz` Quick 10-Question Drill + `/` Domain Readiness & Weekday/Weekend Study Heatmap.
