# DESIGN.md — Cert Command Center

Visual direction, typography, and color tokens for **Cert Command Center** (CCNA & AWS CLF-C02 prep).

## Aesthetic Direction: Monochrome Editorial / Swiss Technical
Inspired by monochrome editorial & architectural web design:
- **Light-First Monochrome:** Stark, high-contrast off-white/bone canvas paired with deep charcoal/black ink and crisp `1px` hairline rules. No dark mode, no soft gradients, no drop shadows, and no multi-color SaaS pastel badges.
- **One Signal Accent:** Restraint is the default—keep the UI 95% monochrome (black, white, warm stone, neutral greys) and reserve a single sharp signal accent (vermilion `#e1391b` / cobalt `#1d4ed8` only where state/domain distinction is functionally required).
- **Editorial Typography & Hierarchy:**
  - Bold, tight-tracked display headings (`Plus Jakarta Sans`) paired with crisp `JetBrains Mono` for CLI commands, IPv4/CIDR math, and tabular metrics.
  - Generous whitespace, asymmetric columns, and clean `1px` grid dividers instead of floating rounded card kits.
- **Controls & Chrome:** Flat surfaces, sharp or lightly rounded (`4px`–`6px`) hairline-bordered buttons and pill CTAs (`Start Drill ↗`), and tabular numerals for counters/timers.

## Color Tokens
- **Canvas:** `#f6f5f2` (Warm Paper / Bone)
- **Surface:** `#ffffff` (Pure Paper)
- **Surface Muted:** `#eceae4` (Stone Tint)
- **Hairline Border:** `#d8d5cd`
- **Ink Primary:** `#111111` (Stark Charcoal)
- **Ink Muted:** `#5e6068`
- **Signal Accent:** `#e1391b` (Vermilion — active errors, timers, primary focus)
- **Track Indicators (Minimal Text/Dot Only):**
  - CCNA: `#111111` / `#1d4ed8`
  - AWS CLF-C02: `#b45309`

## UI & Motion Rules
- Use `motion` (`motion.dev`) sparingly for crisp, tactile state changes (underline tab indicator, card flip, drawer reveal), always respecting `useReducedMotion()`.
- Keyboard-first ergonomics (`Space`, `1-4`, arrow keys) with high-contrast `:focus-visible` outlines.
