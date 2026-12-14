---
catalogId: "PRJ-08"
title: "Review Bot (CrossCheck)"
tagline: "Statement-based automated PR reviewer running isolated agent sandboxes with a PR Deck review UI."
category: "tool"
status: "active"
featured: false
order: 8
year: "2026"
stack: ["Python", "Next.js 15", "React 19", "gVisor", "Postgres", "Redis"]
accent: "emerald"
highlights:
  - "Executes per-statement code verification inside isolated gVisor sandboxes"
  - "Generates interactive PR Decks for fast, structured human code review"
  - "Scoped per-run virtual LLM keys and ephemeral GitHub installation tokens"
---

Review Bot (CrossCheck) rethinks automated pull request review around concrete, verifiable statements rather than noisy nitpick comments.

GitHub PR webhooks enqueue isolated review jobs executed inside gVisor sandboxes via an Arq Redis worker, minting short-lived tokens per run and surfacing structured findings in a dark-first Next.js PR Deck viewer.
