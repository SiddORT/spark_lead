---
name: Notification bell panel layout
description: Follow-Ups bell panel overlap reports — how to verify, and what "missing user row" actually means
---

A missing handler line can be correct. Test the actual bell row, not the corresponding dashboard table row, with enough metadata to exceed the list scroll limit.

**Why:** The hosted browser can be a day behind India. A fixture due “today” there can disappear behind five older overdue items. A passing single-row hover does not check flex compression in a full list.

**How to apply:** Use a temporary fixture due before both local dates but newer than the other overdue dates. Verify its presence inside the panel before measuring hover, and include another fixture without a handler.

Project deadlines use Asia/Kolkata calendar days. Planned start and target completion in-app reminders are now explicitly authorised alongside existing follow-ups.

**Why:** The user confirmed On Hold does not pause unresolved obligations and the Overdue counter covers more than missed completion targets.

**How to apply:** Count each accessible filtered Ongoing or On Hold Project once for any missed unresolved start, target or follow-up. Count individual eligible reminders in the bell for the Project Owner (dates) or assignee (follow-ups) from the preceding IST calendar day. No broadcasts, unrelated Lead changes or external delivery.

Check the Projects notification panel and drawer on a fresh authenticated direct visit before opening Pipeline.

**Why:** A visit to Pipeline can populate shared styles for the rest of the session and hide a Projects cold-load styling regression. A zero document overflow measurement alone did not catch the cramped layout.

**How to apply:** After changing route loading, verify both the Projects page and its actual project drawer, not only the bell popover, on a fresh navigation.

Treat an inactivity run as inconclusive if the hosted browser loses the tab between observations.

**Why:** The observation context can disappear before the 13-minute warning. A new browser opening at sign-in does not establish that the old session expired naturally.

**How to apply:** Use a persistent browser for timed UAT, recording the warning, reason, and same-tab protected redirect. Do not reduce timers to obtain evidence.
