# Idle warning timing — 22 December 2026

**Staggered polls alone reproduced the difference.** In the uninterrupted
synthetic pair, the hidden tab rendered its own warning 5.927 seconds after
the foreground tab. It did not need a warning message from the other tab.
This does not establish whether the original browser also throttled timers.

## Full-duration synthetic test

Mounted the unchanged `artifacts/spark-lead-hub/src/components/auth-provider.tsx`
from `654c424` with React DOM in two isolated jsdom 26.1 windows per pair.
Used synthetic identity and stubbed API, routing and query dependencies; no
accounts or network login. Mirrored storage writes immediately and delivered
storage events asynchronously. Simulated hidden/visible state and focus, not
browser scheduling or paint. Used real wall time, unchanged 15-minute timeout,
two-minute warning, 15-second poll and one-second countdown. No backdating.

Mount A, mount hidden B six seconds later, then click A four seconds after
that. Leave both idle. Observe the warning title and timer text via DOM
mutations. Times below are minutes:seconds from that click; the shared
activity write followed within 1 ms. A dash means no warning rendered.

| Uninterrupted pair | A (seconds left) | B (seconds left) |
|---|---:|---:|
| 13:00.002 | — | — |
| 13:05.136, A first warning | 115 | — |
| 13:05.500 | 115 | — |
| 13:11.063, B first warning while hidden | 110 | 109 |
| 13:13.002, focus B | 108 | 108 |
| 13:14.002 | 107 | 107 |
| 13:29.006 | 92 | 92 |

B polled at 12:56.055 and 13:11.055, exactly 15 seconds apart. Its
warning was already present at focus (**0 ms wait**); its count updated to
107 a millisecond later. Independent countdown ticks can differ by one.

## Switching before B's next poll

Two additional pairs each showed A at 115 and B absent at 13:05.5, then A
at 114 and B absent at 13:07.003. Made B visible at that point:

| Event order | At focus (A / B) | ~1 s after switch | ~16 s after switch |
|---|---|---|---|
| Focus after a 50 ms yield | 114 / 113 | 113 / 113 | 98 / 98 |
| Focus in the same task | 114 / — | — / — | — / — |

With a yield, B rendered at 13:07.010 (about 7 ms after switching,
**0 ms after focus** because it was already present at 13:07.054).
Without a yield, focus at 13:07.004 wrote new shared activity before
the warning guard took effect. A dismissed at 13:07.008. B still had no
warning 15.999 seconds after focus, **longer than one poll**. The clock
had restarted; this was not a delayed warning.

## Interpretation and limits

The hosted browser showed 15,000 ms poll gaps but reported both pages
visible and focused and disconnected before the threshold. It could not
verify native hidden-tab scheduling or event order. The synthetic result
explains the snapshot without proving its historical cause. It does not
justify broadcasting warning state solely to align the countdowns.
If switching tabs must not renew an idle session during the warning window,
check the shared deadline before treating focus as activity, rather than
relying only on whether the local warning has rendered.
