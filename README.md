# nyasb.com

Portfolio, project archive, and weekly engineering devlog for **NYASB (Not Your Average Soy Boys)** — Spencer Rhodes & Sam Richards in Boston, MA.

Built with [Astro 5](https://astro.build), Markdown Content Collections, custom WebGL2 shaders, and deployed via **GitHub Pages** (`www.nyasb.com`).

## Commands

```bash
npm run dev      # Local dev server (includes draft blog posts)
npm run build    # Static production build -> dist/
npm run preview  # Preview dist/ locally
npm run scout    # Summarize last 7 days of org repo pushes for weekly devlog drafts
```

## Adding a Weekly Devlog Post

Create a Markdown file in `src/content/blog/YYYY-MM-DD-slug.md`:

```markdown
---
title: "Week 02: Shipping Title"
description: "One-line summary."
pubDate: 2026-12-20
author: "both" # spencer | sam | both
week: "2026-W51"
tags: ["games", "ios"]
projects: ["pirate-battle-race"]
draft: false
---
```

Push to `main` and `.github/workflows/deploy.yml` publishes to GitHub Pages automatically.

## Preserved Routes

The following routes are referenced by App Store / Google Play listings, Cadence clients, and `support.cadence.nyasb.com`:

- `/privacy-policy/` (includes `#cadence-privacy`)
- `/contact-us/` (includes `#cadence-support` + Cloudflare Worker contact form)
- `/cadence-terms/`
- `/connect-cadence/` and `/connect-cadence/demo.mp4`
- `/terms-of-use/`

## Contact Form Worker

`worker/` contains the lightweight Cloudflare Worker (`nyasb-contact`) deployed on the NYASB company Cloudflare account (`nyasb.devs`).

## Private Downloads & Playtest Portal (`downloads-worker/`)

`downloads-worker/` contains the strictly gated Cloudflare Worker (`nyasb-downloads`, backed by D1 `nyasb-downloads-db` and private R2 `nyasb-private-downloads`) for distributing internal apps (e.g., Boards macOS + signed Tauri auto-updates) and private game playtest builds before public launch. It is intentionally unlinked from the public Astro site, returns `noindex` headers, and requires Google OAuth or Resend Email OTP against a D1 email allowlist. Secrets live in OpenBao at `bao://apps/nyasb-site/prod/downloads`.
