---
catalogId: "PRJ-02"
title: "ClipTailor"
tagline: "Native iPhone video editor with non-destructive timelines and optional AI-assisted editing workflows."
category: "app"
status: "shipping"
featured: true
order: 2
year: "2026"
stack: ["SwiftUI", "AVFoundation", "Cloudflare Workers", "D1"]
url: "https://cliptailor.app"
accent: "amber"
highlights:
  - "Native SwiftUI + AVFoundation composition engine for preview and export parity"
  - "Non-destructive source media preservation with validated edit pipelines"
  - "Cloudflare Workers + D1 API for optional AI editing passes"
---

ClipTailor (built under `clipwise-studio`) is a personal iPhone video editor designed to make cutting, pacing, and polishing short-form clips feel native and instantaneous.

The core editing engine uses a single unified AVFoundation composition for both real-time preview and final export so what you scrub is always what renders. Optional AI-assisted passes run through a lightweight Cloudflare Workers backend while keeping source media intact on-device.
