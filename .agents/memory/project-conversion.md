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

The later Complete Missing Project Management Functionality brief approves independent ownership, delivery dates, project reminders and files, lifecycle rules, compact summaries, reverse navigation, expanded auditing and bulk conversion safeguards in development. Financial automation remains excluded.

**Why:** The user explicitly approved these enhancements, but requires clarification on unresolved permission policy and separate approval for production migration and publication. The historical dashboard is not evidence of which database serves the custom domain.

**How to apply:** Check which decisions have been explicitly approved before extending project behaviour. Do not initialise or backfill a database based on the historical screenshots.

Delivery owner and team must be active existing project readers; unassigned until explicitly set. Preserve prior legitimate project access. No assignment grants originating lead access. New project actions default to admins and must each remain role-configurable.

**Why:** The user confirmed these rules; independent delivery assignments must not implicitly grant privileges or rewrite sales history.

**How to apply:** Check project read and scope before individual actions and check Lead permissions separately. Do not infer delivery ownership from a sales assignment.
