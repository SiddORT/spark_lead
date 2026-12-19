---
name: Directory role lookup
description: Preserving actual role values in correlated selects.
---
Explicitly qualify the outer users table in a correlated role lookup.

**Why:** Drizzle stripped the table qualifier from an interpolated outer ID in single-table select mode. PostgreSQL resolved it against the inner role table and the displayed role fell back to member for every account, even though the joined version worked.

**How to apply:** Compare both directory response fingerprints and per-role counts when changing ORM query structure. Do not assume an enforced unique user ID on historical role rows.
