---
name: Background-tab verification
description: Limits of hosted browser focus switching during long idle tests.
---
Check `document.visibilityState` and `document.hasFocus()` in both pages before starting a long idle test.

**Why:** The hosted browser reported both pages visible and focused even after selecting one. Its connection also expired before a full idle interval. Page selection alone is not evidence of background throttling.

**How to apply:** Use a persistent browser with a verified hidden page for scheduler measurements. Separate simulated visibility-event tests from claims about native browser scheduling.
