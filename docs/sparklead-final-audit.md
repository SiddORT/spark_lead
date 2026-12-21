# SparkLead • final stabilisation and acceptance update

**Development-only review. Recommendation: HOLD for manual UAT and the Lead-file retention decision.** No production database was queried or modified. Nothing was deployed, published, emailed, or sent to a real mailbox.

The existing 137 case IDs remain unchanged in `sparklead-acceptance-ledger.csv`. The supplemental review updates those rows in place with the previous status, root cause or boundary, code/policy changes, evidence and any remaining UAT gate. Counts after the review:

| Status | Cases |
|---|---:|
| Passed | 111 |
| Partially Verified | 16 |
| Blocked | 5 |
| Not Tested | 3 |
| Failed | 1 |
| Not Applicable | 1 |
| **Total** | **137** |

## Corrections and verified gaps

- **Role matrix:** all 18 recorded route checks were replayed in an isolated development schema with Admin, Manager, Member, Deal Handler and Lead Owner grants. The required order is stated in the ledger. R04 and R17 had their final two role results transposed in the earlier report. The verified export results are `200 / 200 / 403 / 403 / 200`; Analytics stats are `200 / 403 / 200 / 403 / 200`.
- **Export:** the Dashboard did not provide a CSV action. It now exposes the existing export only when the user has both `leads.read` and `leads.export`; the API enforces both permissions and sends private, no-store responses. The isolated API returned the expected scoped rows. Browser presence was observed, but the browser download itself remains a UAT check. Read-only role behavior is unchanged.
- **Duplicate retry:** two submissions with the same valid submission key—both simultaneous and sequential after a lost response—now yield one `201` and one `409`, with a single record per user action. The same key is retained in each Lead draft and is not included in the Lead fields. Both full-page and quick-create forms use it.
- **Session resumption:** reloading no longer resets an existing activity clock. Expiry is checked when a suspended tab resumes; form input counts as activity; pointer events cannot dismiss the warning before its buttons are used; Stay Logged In will not revive an already expired token or overwrite a newer sign-out from another tab. Type checks and unit tests passed. **The real 13-minute warning, 15-minute expiry, Stay/Logout actions and multi-tab synchronization still need one uninterrupted browser session.**
- **Team administration:** server routes require Admin for invite, role/status edit, removal and password-link actions. The Team page hides these controls for non-admins. The Permissions table now labels non-read Team writes as Admin-only instead of presenting misleading role switches. Existing stored role grants were not changed.
- **Follow Up and notifications:** a disposable Manager browser exercised populated counts (4 due today, 9 overdue), filters, pagination, ascending/descending name sort, search/clear, long text, bell selection, and Enter/Escape. The reminder API in an isolated role/schema replay returned five distinct reminders for one On Hold Project with five due obligations; overdue summary returned one Project; transfer/resolution removed the former recipient's reminders. Small-width screenshots show the table itself needs horizontal scrolling, and a prior tablet bell screenshot was clipped. The bell placement and tab wrapping were adjusted, but a new screenshot of those two final layout changes was not available. Keep the corresponding acceptance rows partial.
- **Lead form and files:** Cancel was clicked via its actual button and produced no Lead POST; reopening showed an empty form. Duplicate was submitted once and created one independent record. Both document APIs returned the original 43,494 bytes from the authorised disposable PDF. After deleting a Lead document, the application routes denied access but the object remained; the controlled test copy was verified and removed. Project deletion removed both metadata and bytes.
- **Pipeline / events:** copied-schema Admin created a temporary Project stage and On Hold status; Manager was denied, invalid initial status was rejected, and the copied configuration was restored. Sampled audit rows and Lead/Project event rows matched their synthetic actor and resource. Lead follower retries did not emit a duplicate event or email. Notification mail was captured locally; external delivery is not claimed.

## Permission boundaries

The read-only assignment directory (`GET /api/team/users`) returns only active users' IDs and display names, and is allowed when the account can use team/Lead assignment options. The member directory (`GET /api/team/members`) is gated by `team.read`; Admin and Manager pass, the other three roles are denied. The Lead list is shared for Member, while Manager and legacy Lead Owner are limited to owner-or-handler records and legacy Deal Handler is limited to handler records. Legacy roles remain in place; no users were migrated. CSV and Analytics outcomes are recorded by route and role in R01–R18.

An isolated live-session check changed individual `leads.export`, `reports.read` and `projects.read` grants off and back on without touching shared grants. The same signed session received the updated API decisions and `/auth/me` reflected the change. API behavior is not proof that every open view, unsaved form and background browser tab cleared promptly.

## Lead document retention decision — approval required

Existing behavior is **metadata deletion with physical-object retention** for Leads; the object remains stored but no longer resolves through the authenticated document routes. Project deletion removes the object as well as the row. This test does not establish the business reason for the difference. No historical document or genuine record was touched.

Options for the owner to approve:

1. **Immediate permanent deletion:** delete bytes on Lead delete. Lowest retained-data exposure, no recovery window.
2. **Recoverable retention (recommended):** mark as deleted, deny normal access immediately, retain for a defined period, then purge metadata and object through an accountable cleanup process.
3. **Indefinite archive:** keep bytes after removing application metadata; requires a documented archive/access owner and retention schedule.

Do not implement a purge or erase historical data until a retention option and time period are approved. The test verified the ordinary authenticated route, wrong-scope denial and unsigned object path. Revoke behavior for any previously issued signed download URL still requires the storage owner's confirmation.

## Data integrity and build checks

A development checkpoint, source archive and PostgreSQL custom-format dump were saved before this pass. The isolated API permission tests used a temporary schema copied from the development schema, then dropped it. For browser testing, the delta from the original fingerprint consisted only of one disposable Manager, 15 synthetic Leads (13 list fixtures, one UI duplicate, one conversion Lead), its linked disposable Project, and the Project conversion event/Lead creation activity. Those records, account and references were removed only after exact identity and dependency checks. All 24 table counts and full-row fingerprints, constraints and role-permission fingerprints then matched the starting snapshot exactly.

Final root `pnpm run typecheck` passed; the 15 focused Node tests passed; the SparkLead web production build passed. Existing source-map warnings remained non-fatal. No package or schema migration was added.

## Remaining manual UAT before a release decision

1. On a persistent browser and disposable accounts, observe the 13-minute warning, full 120-second countdown and natural 15-minute expiry. Repeat Stay Logged In, explicit Logout, an active form input, a suspended/background tab, protected-route access and sign-out in a second tab. Do not shorten the configured timeout.
2. Use browser DevTools on the development build to disable network and selectively fail `GET /api/projects/reminders` and a Lead create request. Verify drafts remain, the bell reports unavailable rather than zero, retry recovers, and duplicate requests do not create duplicate records.
3. Download CSV from the Dashboard as permitted and denied roles; compare rows with their authorized Lead scope. Verify export is hidden when either read or export permission is absent.
4. Repeat populated Follow Up, the bell and Lead detail navigation on a real phone/tablet, second browser engine, both orientations and light/dark mode. Check the latest phone detail tabs and tablet bell alignment after the final CSS change.
5. Exercise mouse/touch Kanban drag and rollback, native Lead/Project upload-preview-download-delete journeys with the approved disposable sample, profile-photo selection, screen-reader and 200% zoom, and a 30-minute mixed-workload/heap run.
6. Have the business owner select and document a Lead document retention option. Do not treat QA34 as passed while its physical-retention expectation remains unresolved.

`sparklead-final-stabilisation-acceptance.pdf` preserves the earlier detailed acceptance evidence and appends the eight-page stabilisation update. The update supersedes its corrected R04/R17 rows and prior summary totals. This CSV and report are evidence of the tested scope, not an assertion that every untested browser or business-policy gate passed.
