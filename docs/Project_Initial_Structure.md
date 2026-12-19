# Cert Command Center — AWS & CCNA Review App

A unified study app to manage Cisco CCNA reviews, AWS CLF-C02 prep, interactive drills, and lab troubleshooting logs.

## 1. Tech Stack & Architecture
- **Frontend & Framework:** Next.js (App Router) + React + TypeScript
- **Styling & UI:** Tailwind CSS + shadcn/ui (customized tokens—no unmodified defaults) + Lucide Icons
- **Motion:** `motion` (motion.dev) for subtle transitions and spring physics
- **Database & ORM:** PostgreSQL via Drizzle ORM or Prisma

## 2. Core Modules

### A. Unified Spaced-Repetition Deck (CCNA + AWS)
- Single SM-2 review queue combining both certifications.
- Tag cards by exam domain (e.g., *CCNA: IP Connectivity*, *CCNA: Security*, *AWS: Billing*, *AWS: Core Services*).
- **Command / Service Match Mode:** Show a Cisco IOS CLI task or AWS scenario; require typed input before flipping.
- Keyboard-first controls (`Space` to flip, `1-4` to rate recall, arrow keys to navigate).

### B. Interactive CCNA Drills
- **Subnetting Speed Trainer:** Generates random IPv4/CIDR problems; times calculation of Network ID, Broadcast ID, Usable Range, and Wildcard Mask. Tracks average solve time.
- **CLI & Reference Cheat Sheet:** Searchable table for `show` commands, Administrative Distance (AD) values, port numbers, and wireless standards.

### C. Lab Runbook & Troubleshooting Logger
- Structured entry for Packet Tracer labs, AWS Free Tier labs, and real-world IT tickets:
  *Symptom / Objective → Topology / Diagram → Commands / Steps → Root Cause / Verification*
- **AWS Lab Hygiene Checklist:** Built-in toggle to verify region, check `aws sts get-caller-identity`, and confirm teardown of EC2 instances and Elastic IPs after each session.

### D. Domain Readiness & Study Heatmap
- Breakdown of weak vs. strong exam domains based on flashcard and quiz accuracy.
- Activity heatmap separating weekday CCNA sessions from weekend AWS study blocks.

### E. Weak-Area Mock Drill
- Store missed practice questions from Jeremy's IT Lab and Stephane Maarek.
- One-click **Quick 10-Question Drill** pulling strictly from missed or flagged items.

## 3. Suggested Folder Structure
```text
cert-command-center/
├── prisma/ (or drizzle/)      # PostgreSQL schema & migrations
├── src/
│   ├── app/
│   │   ├── page.tsx          # Dashboard (Heatmap + Domain Readiness + Quick Resume)
│   │   ├── flashcards/       # SM-2 review queue & card CRUD
│   │   ├── drills/
│   │   │   ├── subnetting/   # Timed IPv4/CIDR trainer
│   │   │   └── cheat-sheet/  # Searchable CLI / AD / Port reference
│   │   ├── labs/             # Runbook & troubleshooting logger + AWS checklist
│   │   ├── quiz/             # Missed-question bank & Quick 10 drill
│   │   └── api/              # Route handlers (cards, logs, drills, quiz)
│   ├── components/           # Custom UI components & layout shell
│   └── lib/
│       ├── sm2.ts            # Spaced-repetition scheduling logic
│       ├── subnet.ts         # IPv4/CIDR math generator & validator
│       └── db.ts             # PostgreSQL client
├── DESIGN.md                 # Visual direction, fonts, and color tokens
├── PLAN.md                   # This file
└── SKILLS.md                 # Gemini CLI skill stack & workflow