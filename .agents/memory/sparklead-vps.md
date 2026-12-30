---
name: SparkLead VPS
description: Distinguish the production API from the Replit preview.
---
The user identifies production as https://leads.officerepo.com on a GoDaddy VPS, PM2 process `ort-lead-api` under `/var/www/nodejs/leadms.officerepo.com`.
**Why:** Earlier screenshots used leadms.officerepo.com; the directory name alone cannot establish the current browser origin or which DB is live.
**How to apply:** Verify the frontend host and proxy target before diagnosing live errors. Replit checks cannot establish VPS status.
