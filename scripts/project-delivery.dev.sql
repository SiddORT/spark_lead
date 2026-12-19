-- Development only. Run against the verified development workspace, never at app startup.
BEGIN;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS delivery jsonb NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS reminders jsonb NOT NULL DEFAULT '[]';
ALTER TABLE project_events ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'Progress',
 ADD COLUMN IF NOT EXISTS document_id uuid;
DO $$ BEGIN
 IF NOT EXISTS (select from information_schema.columns where table_schema='public' and table_name='project_statuses' and column_name='lifecycle') THEN
  ALTER TABLE project_statuses ADD COLUMN lifecycle text NOT NULL DEFAULT 'Ongoing';
  -- Verified development default identifiers. No name matching or runtime reseeding.
  UPDATE project_statuses SET lifecycle='On Hold' WHERE id='ecb8405b-bf6a-4774-b1a7-aca4f6d1eade';
  UPDATE project_statuses SET lifecycle='Completed' WHERE id='661169d3-97d7-48ef-a359-5132d742ce0d';
  UPDATE project_statuses SET lifecycle='Terminated' WHERE id='6745a37d-f63c-46b1-b305-7471607571c6';
  UPDATE project_statuses SET lifecycle='Cancelled' WHERE id='a6b4544b-9300-4e0e-8bb1-f43595cc0546';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS project_documents (
 id uuid PRIMARY KEY,project_id uuid NOT NULL REFERENCES projects(id),
 name text NOT NULL, size integer NOT NULL, mime text NOT NULL,
 uploader text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS project_documents_project ON project_documents(project_id);
-- Preserve access to existing history for current project readers; new actions default to denied.
INSERT INTO role_permissions(role_name,resource,action,allowed)
 SELECT r,'projects',a, a='timeline' AND EXISTS (SELECT FROM role_permissions WHERE role_name=r AND resource='projects' AND action='read' AND allowed)
 FROM unnest(enum_range(null::app_role)) r CROSS JOIN unnest(ARRAY['edit_details','assign_owner','manage_team','manage_dates','manage_followups','timeline','upload_files','view_files','delete_files','complete','cancel','terminate','reopen','read','update']) a
 WHERE r<>'admin' AND NOT EXISTS (SELECT FROM role_permissions WHERE role_name=r AND resource='projects' AND action=a);
COMMIT;
