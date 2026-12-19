---
name: Project conversion policy
description: Which won marker wins, who has access, and what may fill a historical snapshot.
---
Use the current pipeline status before the old outcome; fall back to closed only with no status. Fill missing final value and closure note once, within the original winning period only. Default access is admins and assigned managers (inherited owner or handler); pipeline configuration starts admin-only.

**Why:** The user confirmed these rules. An old closed outcome can coexist with a non-won status, and closure fields are normally entered after the status has already saved.

**How to apply:** Keep historical backfills and all closure entry points consistent. Do not infer closure actor or time from a last editor or last modified date. Keep lead and project lifecycles independent.

Project closure statuses are editable labels, not business triggers. Never infer completion, cancellation, archival or restrictions from a display name.

**Why:** The user requires completed, terminated and cancelled work to remain accessible and editable; outcome automation needs separate approval.

**How to apply:** Preserve deliberate configuration edits and deletions. Do not seed defaults on every startup or infer visits from stage order.

The final refinement brief treats independent ownership, delivery dates, project reminders and files, lifecycle rules, summaries, reverse navigation, expanded auditing, bulk conversion changes and financial automation as approval decisions, not implementation instructions.

**Why:** The user requires explicit approval before new business behaviour, and separate approval for production migration and publication. The historical dashboard is not evidence of which database serves the custom domain.

**How to apply:** Check which decisions have been explicitly approved before extending project behaviour. Do not initialise or backfill a database based on the historical screenshots.
