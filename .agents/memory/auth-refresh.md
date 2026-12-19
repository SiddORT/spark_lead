---
name: Authentication context during live updates
description: Diagnosing provider errors that only occur after editing the development app.
---
Keep context identity independent of frequently refreshed components.

**Why:** Vite invalidated a mixed hook/component export and the browser retained older consumers alongside a newly evaluated provider. The tree still showed a provider above the failing component.

**How to apply:** Compare module timestamps in the hook and provider stacks. Check rendering with a pre-refresh consumer and reloaded provider, rather than weakening the missing-provider guard.

For searchable project assignments, avoid inserting a React results panel immediately before a native select. Keep the result container mounted and toggle visibility within it.

**Why:** In the signed-in browser the select appeared hidden and inserting a sibling failed with `insertBefore` because the reference node was no longer a direct child. The exact source of DOM mutation was not established.

**How to apply:** Exercise type, filter, no results, select and clear with the actual picker, then verify inside the authenticated drawer. Static screenshots alone missed the failure.
