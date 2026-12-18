# SparkLead production database mapping

19 December 2026 (India) · Read-only Phase 2 investigation · **Migration target not verified**

Do not publish, initialize, migrate or backfill on this evidence. The live lead total, eligible wins, existing links and expected new projects are **unknown**, not zero. No settings, application code or database records were changed, and no recovery operation was attempted.

## What the evidence establishes

| Source | Finding | Limit |
|---|---|---|
| Supplied dashboard screenshot (18 December) | `leadms.officerepo.com`, admin, 26 total leads, 2 closed deals | Historical UI observation, not a current database count. |
| Workspace deployment metadata | Active public Autoscale deployment, successful build, `https://spark-lead-hub.replit.app`, no additional verified URLs returned | The screenshot hostname is not listed. An external proxy or a separate deployment is possible; neither is established. |
| Prior development report | The production read-only source then inspected returned zero leads. | Its association with the dashboard was not demonstrated. |
| Current production inspection | Both database classification and the read-only schema inquiry required an authenticated user. No production result set was returned. | Neither a repeat zero nor evidence of missing tables. No inference about the live schema, row visibility, or replica freshness. |
| Current development inspection | Default schema `public`, one visible `leads` table, row-level security off on that table. Lead statuses and all four project tables resolve. | Development only. No proof of matching production schema or physical instance. |

### Application binding

The repository routes `/` to the static frontend and `/api` to the API server. The server uses the shared PostgreSQL pool; no schema override or tenant-specific connection selection was found in that path. Repository configuration is not proof of the serving revision or its runtime overrides.

| Secret name | Classification | Connected to production app? |
|---|---|---|
| `DATABASE_URL` | Classification unavailable: authenticated access required | Required by this server's code; actual published target unclear. |

Replit normally supplies separate development and production connections for managed databases. Neither that default nor the matching variable name establishes where this domain sends API traffic. A publish-only override or external provider must be checked by the deployment owner. Managed production inspection would not cover an external database.

### Counts and scope

The new development aggregate joined leads to their current statuses and existing project links. Of **24** leads, **4** had a Won status, **0** qualified solely through a missing status and legacy closed outcome, and **0** eligible leads lacked a project. There were **4** projects with **4** distinct source leads. These numbers are not production estimates.

In this checkout, the lead list requires read permission. Managers and legacy lead owners see owned or handled leads; legacy handlers see handled leads. Admins have no such assignment filter. The dashboard filters the returned list and counts matching rows. No tenant predicate appeared in that list query. These filters can reduce a count but cannot turn zero rows into 26 from a fresh read of the same visible data. Different timestamps, roles at the database level, schemas, cached results or different targets remain unverified explanations.

The dashboard counts a deal as closed for a Won status **or** a legacy closed outcome. Conversion uses the legacy outcome **only when the status ID is absent**. The screenshot's two closed deals are not a safe backfill estimate. For the verified source, count qualifying leads without an existing project link, not all closed deals. If project tables are absent, first establish that no alternate project store exists.

## Evidence required before a release decision

1. **Trace both routes.** Obtain the deployment owner's redacted domain or reverse-proxy mapping for `leadms.officerepo.com` and its `/api` route, including the serving app and revision. If another workspace serves the API, perform the remaining checks there.
2. **Confirm the binding.** In an authenticated owner session, compare the production runtime database binding with the inspected database using non-secret provider/project, database or branch identifiers and effective schema. Check for publish-only overrides. Do not share credentials, connection strings or tokens.
3. **Reconcile at one timestamp.** Obtain authorized aggregate-only read access to that source, or a timestamped owner-run result. Verify replica freshness, search path, database role visibility, row policies and tenant scope. Compare a refreshed, unfiltered admin total with total leads, current Won, no-status legacy closed, unresolved status references, distinct existing links, duplicates and eligible leads without links.
4. **Check compatibility.** Compare the live catalog with the final development schema. Verify lead IDs, status flags, outcome and closure fields, history and audit dependencies. Check `project_stages`, `project_statuses`, `projects` and `project_events`, unique lead linkage, restricted source deletion, one initial status, matching stage/status keys, event revision uniqueness and assignment/history indexes. Inspect existing customization and progress before considering defaults. Do not apply changes during inspection.
5. **Confirm recovery.** For a managed source, check Database → Production → Settings → Advanced for the actual point-in-time recovery window and scheduled backup timestamps. PITR defaults to seven days and daily backups default to off; neither setting nor a usable recovery point was verified here. For an external source, obtain equivalent provider evidence. Record a recoverable pre-change timestamp, matching code revision, recovery owner and write-pause procedure. Rehearse separately; restoring can discard later valid writes. A development checkpoint does not restore production.
6. **Require explicit approval** of the verified target, reconciled counts, schema review, recovery evidence and migration sequence. An unresolved discrepancy keeps production blocked, not development testing.

## Evidence references

- Deployment routing: `artifacts/api-server/.replit-artifact/artifact.toml`, `artifacts/spark-lead-hub/.replit-artifact/artifact.toml`; database selection: `lib/db/src/index.ts`.
- Visibility and counts: `artifacts/api-server/src/routes/leads.ts`, `artifacts/spark-lead-hub/src/pages/dashboard.tsx`; eligibility and constraints: `artifacts/api-server/src/lib/conversion.ts`, `lib/db/src/schema/projects.ts`.
- Replit documentation: [Development and production databases](https://docs.replit.com/features/data-and-storage/development-and-production) and [Data recovery](https://docs.replit.com/features/data-and-storage/data-recovery).
