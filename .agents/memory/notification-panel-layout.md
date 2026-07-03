---
name: Notification bell panel layout
description: Follow-Ups bell panel overlap reports — how to verify, and what "missing user row" actually means
---

The Follow-Ups bell panel (dashboard header) is content-driven flex CSS (`bell-*` classes in the main app's index.css): 2-line clamped title, single-line ellipsis meta rows, fixed-height badge. Stress-tested (very long lead name + long handler name) on desktop dark/light and mobile bottom sheet — no overlap.

**Why:** Repeated bug reports claimed overlapping text "still broken"; reproduction with real stress data showed the layout was sound. A card showing no user line is data-driven — the user row only renders when the lead has a deal handler — not a layout bug.

**How to apply:** Before rewriting bell CSS on an overlap report, reproduce via the e2e testing subagent with a seeded long-name lead (login with the seed admin from the API server's seed.ts). Suspect stale browser cache or data-driven differences first.
