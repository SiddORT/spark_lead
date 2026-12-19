---
name: Authentication context during live updates
description: Diagnosing provider errors that only occur after editing the development app.
---
Keep context identity independent of frequently refreshed components.

**Why:** Vite invalidated a mixed hook/component export and the browser retained older consumers alongside a newly evaluated provider. The tree still showed a provider above the failing component.

**How to apply:** Compare module timestamps in the hook and provider stacks. Check rendering with a pre-refresh consumer and reloaded provider, rather than weakening the missing-provider guard.
