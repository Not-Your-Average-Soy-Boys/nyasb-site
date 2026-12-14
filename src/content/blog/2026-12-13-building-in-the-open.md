---
title: "Week 01: Retiring WordPress and Opening the Lab Notebook"
description: "Why we're replacing our old WordPress site with a static GitHub Pages portfolio and starting a weekly devlog of everything we build together."
pubDate: 2026-12-13
author: "both"
week: "2026-W50"
tags: ["meta", "studio", "astro", "cloudflare"]
projects: ["cadence", "cliptailor", "pirate-battle-race", "partisan-warfare", "boards"]
draft: false
---

For almost three years, most of the fun stuff we build together has lived quietly inside our private GitHub organization. One weekend it's a native SwiftUI iPhone editor or a meeting recorder with an MCP connector; the next week it's a Unity pirate racing game, an Unreal Engine 5.9 multiplayer shooter prototype, or an internal communication board for AI coding agents.

Meanwhile, `nyasb.com` was a dusty self-hosted WordPress container running MariaDB whose entire job was hosting a privacy policy, terms of service, and a contact page.

So this week we finally pulled the plug on WordPress and rebuilt `nyasb.com` as a proper studio portfolio and weekly devlog on **Astro + GitHub Pages**.

## What we're documenting here

We have a ridiculously good time building software together, and writing down what we tried each week is half memory bank, half show-and-tell. Expect short, concrete notes on:

- **Mobile & desktop apps** — shipping [Cadence](/projects/cadence/), [ClipTailor](/projects/cliptailor/), [Kitwise](/projects/kitwise/), and [Current Care](/projects/evident/) from rough sketches to the App Store.
- **Multiplayer games** — playtest logs, relay networking experiments, and visual polish passes on [Pirate Battle Race](/projects/pirate-battle-race/) and [Partisan Warfare](/projects/partisan-warfare/).
- **Developer & agent tooling** — internal tools like [Boards](/projects/boards/) and [Review Bot](/projects/review-bot/) that let two engineers move like a much bigger team.

## How this site works

Keeping the friction to publish close to zero was the main goal:

1. **Pure static Astro 5 on GitHub Pages.** Every project dossier and weekly devlog is just a Markdown file in git. Push to `main`, GitHub Actions builds and deploys in ~30 seconds.
2. **All existing legal and App Store support routes preserved verbatim.** Moving off WordPress meant making sure `/privacy-policy/` (including `#cadence-privacy`), `/cadence-terms/`, `/connect-cadence/`, `/connect-cadence/demo.mp4`, and `/contact-us/` never missed a beat — including behind `support.cadence.nyasb.com`.
3. **A tiny Cloudflare Worker for `/contact-us/`.** Replaces WPForms Lite with a minimal Worker + D1 inbox so studio messages and Cadence support requests keep working without PHP or a database container.
4. **Cookieless self-hosted Umami analytics.** Already running for our apps, zero third-party ad trackers.

More soon — next week we'll break down what we've been shipping across Pirate Battle Race's iOS port and our latest iOS app releases.
