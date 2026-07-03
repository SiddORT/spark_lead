---
name: Slides artifact setup quirks
description: Non-obvious setup gotchas when creating slides artifacts in this pnpm monorepo
---

- Newly scaffolded artifacts may reference deps as `catalog:` that have no entry in `pnpm-workspace.yaml` (the slides scaffold needed `wouter` added to the catalog before `pnpm install` would succeed).
  **Why:** install fails with ERR_PNPM_CATALOG_ENTRY_NOT_FOUND; fix is adding the entry to the workspace catalog, not editing the artifact's package.json.
  **How to apply:** if install fails for a fresh artifact, check the catalog first.
- Artifact workflows are named `artifacts/<slug>: web` — even for slides artifacts whose title differs (e.g. `artifacts/sparklead-deck: web`, not the artifact title).
