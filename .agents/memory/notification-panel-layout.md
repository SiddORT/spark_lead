---
name: Notification bell panel layout
description: Follow-Ups bell panel overlap reports — how to verify, and what "missing user row" actually means
---

A missing handler line can be correct. Test the actual bell row, not the corresponding dashboard table row, with enough metadata to exceed the list scroll limit.

**Why:** The hosted browser can be a day behind India. A fixture due “today” there can disappear behind five older overdue items. A passing single-row hover does not check flex compression in a full list.

**How to apply:** Use a temporary fixture due before both local dates but newer than the other overdue dates. Verify its presence inside the panel before measuring hover, and include another fixture without a handler.

Project notifications: “Option 1 — Existing follow-ups only.”

**Why:** The user explicitly prohibited additional notification triggers, channels or business rules without approval.

**How to apply:** Keep the shared Lead reminder behavior. Do not introduce per-open read receipts, assignment, stage, lifecycle or target-date alerts without approval.

Check the Projects notification panel and drawer on a fresh authenticated direct visit before opening Pipeline.

**Why:** A visit to Pipeline can populate shared styles for the rest of the session and hide a Projects cold-load styling regression. A zero document overflow measurement alone did not catch the cramped layout.

**How to apply:** After changing route loading, verify both the Projects page and its actual project drawer, not only the bell popover, on a fresh navigation.
