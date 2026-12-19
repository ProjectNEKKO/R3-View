---

### 2. `SKILLS.md` (Gemini CLI Skill Stack & Setup)

```markdown
# Gemini CLI Skills & Anti-Slop Setup

Skill stack for building the **Cert Command Center** with high visual polish, minimal code bloat, and structured execution.

## 1. Installed Skills & Roles

| Skill / Extension | Source | Role |
| :--- | :--- | :--- |
| **`frontend-design`** | `anthropics/skills` | Enforces intentional aesthetic direction, typography tokens, and responsive layouts. |
| **`agent-skills`** | `addyosmani/agent-skills` | Provides `frontend-ui-engineering`, `spec-driven-development`, and `incremental-implementation` for structured builds. |
| **`ponytail`** | `DietrichGebert/ponytail` | Keeps diffs minimal, enforces YAGNI, reuses platform/existing code, and prevents unnecessary dependencies. |
| **`Anti-Slop-FrontEnd`** *(Option B)* | `vijay2411/Anti-Slop-FrontEnd` | 13-skill stack with a mega-router, slop blocklist, motion/font pickers, and rendered Playwright verification. |

## 2. Installation Commands

Run these once in your terminal:

```bash
# 1. Anthropic frontend-design
gemini skills install [https://github.com/anthropics/skills.git](https://github.com/anthropics/skills.git) --path skills/frontend-design --consent

# 2. Addy Osmani agent-skills (workspace-scoped to this repo)
gemini skills install [https://github.com/addyosmani/agent-skills.git](https://github.com/addyosmani/agent-skills.git) --path skills --scope workspace --consent

# 3. Ponytail (code minimalism extension)
gemini extensions install [https://github.com/DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)

# 4. Anti-Slop-FrontEnd (Option B — full 13-skill UI stack)
git clone [https://github.com/vijay2411/Anti-Slop-FrontEnd.git](https://github.com/vijay2411/Anti-Slop-FrontEnd.git)
cd Anti-Slop-FrontEnd
./install.sh --target gemini