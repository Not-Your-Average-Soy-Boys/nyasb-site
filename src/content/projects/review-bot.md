---
catalogId: "07"
title: "Review Bot (CrossCheck)"
tagline: "Statement-based automated PR reviewer running isolated gVisor agent sandboxes with an interactive PR Deck review UI."
category: "tool"
status: "active"
featured: true
order: 7
year: "2026"
cover: "/showcase/review-bot/cover-wide.jpg"
coverTall: "/showcase/review-bot/cover-tall.jpg"
stack: ["Python", "Next.js 15", "React 19", "gVisor", "Postgres", "Redis"]
theme:
  surface: "#F1F7F4"
  surfaceAlt: "#E1EFE8"
  ink: "#112A22"
  inkMuted: "#47665B"
  accent: "#15803D"
  accentInk: "#FFFFFF"
  border: "rgba(21, 128, 61, 0.18)"
  dark: false
  serifTitle: false
screenshots:
  - src: "/showcase/review-bot/check-cited.png"
    alt: "CrossCheck cited PR verification check card"
    caption: "Cited statement-based PR check"
    kind: "wide"
  - src: "/showcase/review-bot/check-pass.png"
    alt: "CrossCheck passing code review check card"
    caption: "Deterministic pass/fail verification"
    kind: "wide"
  - src: "/showcase/review-bot/statements.png"
    alt: "CrossCheck PR statement band overview"
    caption: "Structured review statements"
    kind: "wide"
highlights:
  - "Executes per-statement code verification inside isolated gVisor sandboxes"
  - "Generates interactive PR Decks for fast, structured human code review"
  - "Scoped per-run virtual LLM keys and ephemeral GitHub installation tokens"
---

Review Bot (CrossCheck) rethinks automated pull request review around concrete, verifiable statements rather than noisy nitpick comments.

GitHub PR webhooks enqueue isolated review jobs executed inside gVisor sandboxes via an Arq Redis worker, minting short-lived tokens per run and surfacing structured findings in a Next.js PR Deck viewer.
