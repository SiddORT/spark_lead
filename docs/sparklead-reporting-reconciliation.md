# Dashboard and Analytics reconciliation — 19 December 2026

Scope: development, unfiltered administrator view, excluding all disposable test rows. No change to either calculation, sales records, pipeline configuration or project links. Short references below are unique lead ID prefixes, not contact details.

| Existing measure | Dashboard | Analytics |
|---|---:|---:|
| Leads | 25 | 25 |
| Closed Deals / current Won | 6 | 5 |
| Lost | 2 | 2 |
| Active | 17 | 18 |

**Dashboard** (`pages/dashboard.tsx`, `isWon`, `isLost`, `filteredLeads`, `closedCount`, `activePipeline`): the lead list is scoped to the viewer. Search, service, company, type, stage and outcome filters apply before counting. `statusIsWon === true || outcome === "closed"` counts a row once, even if both are true. Lost uses `statusIsLost === true || outcome === "lost"`. Active excludes either terminal condition.

**Analytics** (`routes/analytics.ts`, `/stats`, `/closure-breakdown`, `pages/analytics.tsx`): reports.read permits the aggregate across all leads. It does not inherit the Dashboard's filters or its per-user list scope. Status IDs reference the configured Won and Lost flags, not display labels or legacy outcome. A missing or non-terminal status counts as active. Current Won divided by all leads gives 5/25 = 20%; the API rounds percentage to one decimal, then the card rounds to an integer. Closure breakdown groups by terminal status ID. The time-series charts are separate period-based measures, not the source of this comparison.

| Lead reference | Status | Legacy outcome | Dashboard | Analytics | Linked project |
|---|---|---|---|---|---|
| 26161c88 | Closed – Won | unset | Closed | Won | Yes |
| 572d184a | Closed – Won | unset | Closed | Won | Yes |
| 89526e1b | Closed – Won | unset | Closed | Won | Yes |
| 9a6fad58 | Closed – Won | unset | Closed | Won | Yes |
| f1d5520a | Closed – Won | unset | Closed | Won | Yes |
| f520140c | Requirement Analysis | closed | Closed | Active | No |

## Evidence and cause

For `f520140c`, the saved activity at 2026-04-07 06:39:41 shows a change from Closure to Qualification & Analysis and the status being cleared from Closed – Won. At 06:39:43 the new status became Requirement Analysis. Times are as stored, without timezone information. That status is neither Won nor Lost. The legacy outcome is still `closed`. The available history does not establish who originally set the legacy field or why it remained closed.

`components/lead-detail-sheet.tsx` submits stage and status updates independently of outcome. `routes/leads.ts` writes `outcome` only if supplied. A status change therefore does not by itself clear the legacy marker. This explains how the markers can diverge, not which historical interface was used. The one-row difference is reproducible on the same population without date, caching or filter differences. There is no duplicate lead involved.

`lib/conversion.ts` uses the current status first; legacy closed is a fallback only with no status. All five current Won leads have linked projects. The sixth row is not eligible under its current status. No backfill, outcome edit or revised definition was applied.

## Read-only reproduction (all records)

```sql
WITH flags AS (
  SELECT l.id, coalesce(s.is_won,false) AS won,
    coalesce(s.is_lost,false) AS lost,
    coalesce(l.outcome='closed',false) AS legacy_closed,
    coalesce(l.outcome='lost',false) AS legacy_lost
  FROM leads l LEFT JOIN pipeline_statuses s ON s.id=l.pipeline_status_id
)
SELECT count(*) AS total,
  count(*) FILTER (WHERE won OR legacy_closed) AS dashboard_closed,
  count(*) FILTER (WHERE NOT (won OR lost OR legacy_closed OR legacy_lost)) AS dashboard_active,
  count(*) FILTER (WHERE won) AS analytics_won,
  count(*) FILTER (WHERE NOT (won OR lost)) AS analytics_active,
  array_agg(left(id::text,8)) FILTER (WHERE legacy_closed AND NOT won) AS legacy_only
FROM flags;
```
