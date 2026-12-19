# Project deadline evidence · development · 19 Dec 2026 IST

Scope: focused change, not full system acceptance. Development database heliumdb, starting revision `356a43d61ec5aa7ab66088bc76876c7afbc78d0a`. Private source archive, repeatable-read fingerprints, grants and constraint extracts: `generated-artifacts/private-recovery/deadlines/`. The 24-table pre-test extract matched the prior focused run. 26 Leads (5 Won, 2 Lost, 19 active), 5 Projects, 5 links, no missing eligible link. The historical baseline SQL's `dashboard_closed` uses an old OR expression (6); that diagnostic is not the current Dashboard. No reporting fallback changed.

## Reproduction and changes

- Reference screenshots: no plan or target; 18 Dec active follow-up shown on 19 Dec without urgency; Admin looking at another person's assignment. The linked creation event in development was dated 19 Dec IST and already contained 18 Dec. Its recipient was an active Manager with read and row scope. This is evidence of backdating, not evidence of which client input was used. Never signed in as the genuine recipient.
- Before edits, both create and reschedule returned success and persisted 17 and 18 Dec dates respectively on disposable Orbit. The personal queue changed from one Admin item to one Manager item, not a broadcast. The date validator checked format, not today. Cards lacked urgency, the bell used local device time (even treating a time earlier today as overdue), and list counts only considered Ongoing targets. The old empty text implied no outstanding work.
- The shared calendar now uses Asia/Kolkata, not the request's today value. SQL derives obligations after record scope. Only a recorded actual start resolves a start on open work. Closing uses existing lifecycle and cancellation rules. The two recipient keys are delivery owner and individual assignee, never an inherited sales assignment by itself. No new stored notifications, schema, dependency, channels or Lead rules. The 60-second queue refresh carries a version of accessible project revisions for remote changes; local mutations invalidate queries. An IST boundary timeout and focus/visibility events update the day. Offline clients cannot observe remote changes until reconnect.

## Focused checks

All rows below use disposable development fixtures, and Passed only applies to the stated layer. A = disposable Admin, M = disposable Manager, R = Member, Lead Owner and Deal Handler separately. Browser evidence IDs below refer to local testing screenshots, not public URLs. The baseline was Ongoing and the post-change fixture deliberately switched to On Hold. Clean screenshots should exclude sidebar identifiers and any unrelated records.

|Check / PD cases|Preconditions and steps|Expected → observed / evidence|Result|
|---|---|---|---|
|B01 · initial|M, Orbit, load Projects, open bell then card|1 item and no elapsed card wording → observed. 3rzjfr, rbk16q, xjuxum|Passed (reproduction)|
|B02 · 09,12,13,18,21,25,30,31,45|M, Orbit on hold with three missed dates; search, open planned and target in turn, Escape|One Project, 3 entries, 2/1/1 days overdue; Details focused each date → observed. r45z8y, tjlfe3, bvqnsi, 738y3t|Passed|
|B03 · 48,49|M, switch desktop theme, resize to 390×844 light; tap follow-up|Visible sheet, correct Project Update card and note, no page overflow → 390px document, 1 day overdue. tmtyxh, 9zh3w7, 53cymx, 55feu2|Passed (emulation)|
|B04 · 01,03,10,17|A, 1440×900, view unrelated Orbit queue; enter note and yesterday, change to tomorrow, assign self, save once|Scoped empty, inline rejection, draft retained, one personal entry without reload → observed. bojlyj, kj4l3h, gxi0fz, mjkqk3, 6n4b19, z06z9a|Passed|
|B05 · 07,08,11|A, original overdue card; open reschedule, change date to today, keep M|Old date blocked; new 11:30 remains Due today even after that hour, note and date history preserved → observed. 05utg8, 5gdfmc, 6edzau, wvvojw, 28zlm6|Passed|
|A01 · 05,07,50|A, Orbit; POST updates and reschedule with yesterday, impossible February date and malformed text; PATCH description|Six 400s without revision change; description saved despite overdue items → observed. Four overdue filters with held lifecycle and stale today parameter returned one row and summary 1|Passed|
|A02 · 19–24,27–29,32|A, Wave; leave undated, set unassigned past dates, assign owner, move through today/tomorrow, set actual start early/late, move target beyond tomorrow|No false urgency; unassigned overdue 1 with personal 0; assigned 2, then 1 after start, 0 after pushing target out → observed in list and queue reads|Passed|
|A03 · 02,04,14–16,33,34|A, Wave; schedule today, tomorrow and later, repeat same time, complete today, cancel tomorrow, reschedule later to M and back, transfer ownership|Duplicate 409; resolved items absent; M 1→2→1→0 and direct detail 404 on loss → observed. R queue 403 each; M attempting schedule 403|Passed (API; completion and cancellation here used current/future dates)|
|A04 · 26,35–37|A, Wave; hold, resume, complete late, reopen, cancel, reopen, complete early, reopen, terminate|No terminal reminders; applicable dates returned on reopening, closure-cancelled follow-up stayed cancelled, history retained previous completion → observed|Passed|
|A05 · 42,46,47|A, eleven List fixtures, sort by name, overdue filter, page size ten; inspect two queue reads and M scope|Exact ordered 10+1 IDs, summary 11, held combination 0, eleven unique project/item keys each read and none for M → observed|Passed (API)|
|U01 · 38–41|Run existing suites plus calendar tests under UTC, America/Los_Angeles and Pacific/Kiritimati|14/14 passed in each. IST flips at 18:30 UTC, leap and non-leap February and year rollover covered. No claim of a live browser left open through midnight|Passed (unit)|

## Measurement limits

One browser navigation to the manager row before/after: ~5.9 s / ~3.85 s including load and observation overhead. Not a comparative benchmark. Development proxy, Manager with one accessible Orbit, one warm-up then five sequential samples per endpoint, medians in milliseconds before / after: list 6.2 / 8.6, queue 4.9 / 5.8, detail 7.4 / 7.8. A separate post-change run under concurrent type checking measured 11.8 / 10.4 / 9.3. No speedup claim. Baseline: 11/11 tests, type checks and both builds passed. Frontend sourcemap warnings for tooltip and sheet existed before the change.

## Additional verification and handoff

|Check|Preconditions and steps|Expected → observed / evidence|Result|
|---|---|---|---|
|B06 · 46,47|A at 1024×768 dark, search List, select Overdue, Next, scroll bell, Escape|11 Projects across 10+1 rows. During test, one target transferred to M: A had 10 targets + 1 separate Orbit follow-up. Last item reachable, Escape retained filters. vpmbip, 82345v, v7v70y, eb0o2c, s8wbey|Passed|
|B07 · 33,34|M opens transferred List00 target. A removes M assignment via API. Observe same tab without navigation.|Direct API 404; restricted panel and row gone, notice visible, bell 4→3. 3ln77j, gdjtde, 7ww3u5, dfvad8. Exact latency not established.|Passed|
|A06 · 14,15|A, two synthetic pre-existing overdue follow-ups on a new disposable Project, no other obligations; complete then cancel via API|Queue 2→1→0; overdue Project filter 1→1→0, both saved states matched and note retained|Passed|
|B08 · 43,44|A, bell open during pagination|Development browser reported a connection interruption and blank view; reload restored the page, search/filter had to be reapplied. No matching application exception identified. Not a controlled failed-query or automatic reconnect test.|Partially Verified|

PD-06: impossible calendar input rejected by API; manual impossible keystrokes not separately tested. PD-38 to PD-41: time boundary unit coverage only, not a real browser crossing midnight. PD-42: repeated API reads, new navigation and reload observed; not an uninterrupted cross-tab test. PD-43/44: repeat using supported client-side network controls, verify offline state, failure/Retry and recovery without duplicates. No physical-device or alternate-engine claims. See the system-wide acceptance work for remaining items.

Final: type checks, frontend/API builds and diff whitespace check passed. Same two existing sourcemap warnings. All 14 disposable Lead/Project pairs and five accounts plus their test history removed in a guarded transaction. Fresh final 24-table counts and full-row fingerprints, permissions and constraints matched the baseline byte for byte, as did the reporting/configuration extract. No files uploaded in this work. No production changes.
