# GEMINI.md — Cert Command Center Workflow

Project-level instructions for building **Cert Command Center** (CCNA & AWS CLF-C02 study app).

## 1. Tech Stack & Architecture
- **Framework:** Next.js (App Router) + React + TypeScript (`src/app/`)
- **Styling & UI:** Tailwind CSS + customized shadcn/ui tokens + Lucide Icons
- **Motion:** `motion` (`motion.dev`)
- **Database:** PostgreSQL + Prisma (`prisma/schema.prisma`)
- **Reference Docs:** `docs/PLAN.md` (build order), `docs/DESIGN.md` (visual tokens), `SKILLS.md` (installed skills)

## 2. Skill-First Workflow (Mandatory)
- **Always Use Installed Skills:** Before planning, coding, or designing, read and follow the relevant `SKILL.md` files in `.agents/skills/` (see `SKILLS.md`).
- **Always Apply `ponytail`:** Use `ponytail` (and `ponytail-review` when reviewing) on every coding task to keep diffs minimal, enforce YAGNI, and avoid bloat or unnecessary dependencies.
- **Always Apply `Anti-Slop-FrontEnd`:** Before any UI/frontend task, activate `anti-slop-frontend` (and its routed specialists like `taste-skill`, `ui-ux-pro-max`, `motion-dev-animations`, `google-fonts-picker`) together with `frontend-design` and `frontend-ui-engineering`.
- **Incremental Delivery:** Build one slice at a time from `docs/PLAN.md` using `incremental-implementation`. Do not one-shot unrelated modules or speculative features.
- **Pure Logic First:** Keep core utilities (`src/lib/sm2.ts`, `src/lib/subnet.ts`) pure and strictly typed before wiring UI.

## 3. Code Minimalism (`ponytail`)
- Write the smallest clean diff that solves the current slice.
- Reuse existing components, utilities, and platform/Next.js primitives before adding dependencies.
- Avoid over-engineering, dead abstractions, or premature generalization.

## 4. Frontend & Anti-Slop Standards
- **Before UI Work:** Follow `anti-slop-frontend` and `frontend-design` alongside `docs/DESIGN.md`.
- **Typography & Tokens:** Keep `Plus Jakarta Sans` (`--font-sans`) and `JetBrains Mono` (`--font-mono`) with the light-first technical paper palette (`#f7f6f2` / `#ffffff` / `#111318`, cobalt `#1d4ed8`, amber `#b45309`, emerald `#047857`). Do not use dark mode or fall back to generic defaults.
- **Keyboard-First UX:** Study flows (flashcards, drills) must support keyboard navigation (`Space`, `1-4`, arrow keys) and accessible focus states.

## 5. Verification & Manual Testing
- **Agent Scope (`npm` checks only):** Never claim a slice is complete without running:
  - `npm run lint`
  - `npm run build`
- **No Automated Testing by Agent:** Do not write or run automated test suites or headless browser tests; all functional and UI testing is manual and conducted by the user.
- **Manual Test Case Required:** At the end of every slice, provide a clear **Manual Test Case** for the user covering:
  - Target route(s) / URL(s)
  - Step-by-step actions (including keyboard shortcuts where applicable)
  - Expected behavior and visual/state outcomes
