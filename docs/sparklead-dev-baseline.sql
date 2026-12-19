-- Development only. Aggregate output; never exports individual records.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL TIME ZONE 'UTC';
SELECT 'leads' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM leads t
UNION ALL
SELECT 'lead_activities' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM lead_activities t
UNION ALL
SELECT 'lead_notes' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM lead_notes t
UNION ALL
SELECT 'lead_documents' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM lead_documents t
UNION ALL
SELECT 'lead_followers' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM lead_followers t
UNION ALL
SELECT 'lead_value_history' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM lead_value_history t
UNION ALL
SELECT 'lead_companies' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM lead_companies t
UNION ALL
SELECT 'companies' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM companies t
UNION ALL
SELECT 'services' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM services t
UNION ALL
SELECT 'company_services' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM company_services t
UNION ALL
SELECT 'pipeline_stages' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM pipeline_stages t
UNION ALL
SELECT 'pipeline_statuses' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM pipeline_statuses t
UNION ALL
SELECT 'projects' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM projects t
UNION ALL
SELECT 'project_stages' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM project_stages t
UNION ALL
SELECT 'project_statuses' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM project_statuses t
UNION ALL
SELECT 'project_events' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM project_events t
UNION ALL
SELECT 'role_permissions' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM role_permissions t
UNION ALL
SELECT 'user_roles' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM user_roles t
UNION ALL
SELECT 'audit_log' AS dataset,count(*) AS rows,md5(coalesce(string_agg(to_jsonb(t)::text,E'\n' ORDER BY id),'')) AS fingerprint FROM audit_log t
UNION ALL SELECT 'users (count only)', count(*), null FROM users;
WITH flags AS (SELECT l.*,s.is_won w,s.is_lost lost,coalesce(s.is_won,l.pipeline_status_id is null and l.outcome='closed',false) eligible FROM leads l LEFT JOIN pipeline_statuses s ON s.id=l.pipeline_status_id)
SELECT count(*) filter(where w) won,count(*) filter(where lost) lost,count(*) filter(where not coalesce(w or lost,false)) active,round(100.0*count(*) filter(where w)/nullif(count(*),0),1) win_pct,round(avg(greatest(0,extract(epoch from coalesce(resolved_at,f.updated_at,f.created_at)-f.created_at)/86400)) filter(where w or lost),2) terminal_days,count(*) filter(where w or outcome='closed') dashboard_closed,count(*) filter(where eligible) eligible,count(*) filter(where eligible and p.id is null) missing_links,count(distinct p.lead_id) linked,count(*) filter(where p.id is not null and not eligible) retained FROM flags f left join projects p on p.lead_id=f.id;
SELECT s.name,string_agg(t.name, ' / ' order by t.position,t.name,t.id) statuses FROM project_stages s left join project_statuses t on t.stage_id=s.id group by s.id order by s.position,s.name,s.id;
SELECT count(*) filter(where initial) defaults,string_agg(name,',') filter(where initial) initial_name FROM project_statuses;
SELECT count(*) filter(where t.initial) at_default,count(*) filter(where p.status_id is not null and t.id is null) bad_pairs,count(*) filter(where p.snapshot->>'finalValue' is null) no_final,count(*) filter(where p.owner_id is null and p.handler_id is null) no_assignees,count(*) filter(where p.created_at>'2026-12-18 21:32:55+00') after_code_checkpoint FROM projects p left join project_statuses t on (p.stage_id,p.status_id)=(t.stage_id,t.id);
SELECT action,count(*) FROM audit_log WHERE resource='projects' group by action order by action;
SELECT role,count(*) FROM user_roles group by role order by role;
SELECT role_name, string_agg(resource||'.'||action, ' ' order by resource,action) filter(where allowed) grants FROM role_permissions where resource in ('projects','project_pipeline','leads','reports','pipeline') group by role_name order by role_name;
SELECT indexname FROM pg_indexes WHERE schemaname='public' AND tablename IN ('projects','project_events','project_statuses') AND indexdef LIKE 'CREATE UNIQUE%' ORDER BY 1;
SELECT count(*) filter(where s.is_won=false and l.outcome='closed') legacy_nonwon,count(*) filter(where s.is_won and s.is_lost) both_flags from leads l left join pipeline_statuses s on l.pipeline_status_id=s.id;
SELECT count(*) candidate_statuses, max(n) largest_single_status_impact FROM (select s.id,count(*) n from pipeline_statuses s join leads l on l.pipeline_status_id=s.id left join projects p on p.lead_id=l.id where s.is_active and not s.is_won and p.id is null group by s.id) q;
SELECT count(*) filter(where is_active) active_lead_stages FROM pipeline_stages;
SELECT count(*) matching_progress FROM project_events e join projects p on e.project_id=p.id and e.revision=p.revision;
SELECT conname,pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.projects'::regclass order by conname;
COMMIT;
