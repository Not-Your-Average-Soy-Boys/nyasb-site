---
catalogId: "04"
title: "ClipTailor"
tagline: "Native iPhone video editor with non-destructive timelines, motion presets, and AI-assisted editing workflows."
category: "app"
status: "shipping"
featured: true
order: 4
year: "2026"
cover: "/showcase/cliptailor/cover-wide.jpg"
coverTall: "/showcase/cliptailor/cover-tall.jpg"
stack: ["SwiftUI", "AVFoundation", "Cloudflare Workers", "D1"]
url: "https://cliptailor.app"
icon: "/showcase/cliptailor/icon.png"
theme:
  surface: "#EDF6F8"
  surfaceAlt: "#DCEEF2"
  ink: "#0D1B24"
  inkMuted: "#425B69"
  accent: "#0B7285"
  accentInk: "#FFFFFF"
  border: "rgba(11, 114, 133, 0.2)"
  dark: false
  serifTitle: false
screenshots:
  - src: "/showcase/cliptailor/card-carousel.jpg"
    alt: "ClipTailor card carousel motion graphics move preview"
    caption: "Card Carousel motion move"
    kind: "phone"
  - src: "/showcase/cliptailor/glass-stat.jpg"
    alt: "ClipTailor glass stat overlay move preview"
    caption: "Glass Stat callout move"
    kind: "phone"
  - src: "/showcase/cliptailor/live-chart.jpg"
    alt: "ClipTailor animated live chart overlay preview"
    caption: "Live Chart animation move"
    kind: "phone"
  - src: "/showcase/cliptailor/studio-sample-poster.jpg"
    alt: "ClipTailor iOS studio timeline sample preview"
    caption: "Native iPhone studio preview"
    kind: "phone"
highlights:
  - "Native SwiftUI + AVFoundation composition engine with preview-to-export parity"
  - "Curated motion-graphic 'Moves' (callouts, animated charts, carousels) rendered natively"
  - "Cloudflare Workers + D1 API for optional AI editing passes"
---

ClipTailor (built under `clipwise-studio`) is a personal iPhone video editor designed to make cutting, pacing, and polishing short-form clips feel native and instantaneous.

The core editing engine uses a single unified AVFoundation composition for both real-time preview and final export so what you scrub is always what renders. Optional AI-assisted passes run through a lightweight Cloudflare Workers backend while keeping source media intact on-device.
