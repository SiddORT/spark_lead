import { projectStages, projectStatuses, auditLogTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import type { Tx } from "./conversion";

const blue = "#3B82F6",
  amber = "#F59E0B",
  purple = "#8B5CF6",
  teal = "#14B8A6",
  green = "#22C55E";
export const defaults: [string, string, string, [string, string, string?][]][] = [
  [
    "Project Initiation",
    blue,
    "Project onboarding, initial discussions and understanding project requirements.",
    [
      ["Project Initiated", blue],
      ["Kick-off Pending", amber],
      ["Kick-off Completed", green],
      ["Requirements Gathering", teal],
    ],
  ],
  [
    "Planning & Preparation",
    amber,
    "Defining the project scope, execution plan, resources, deliverables and necessary approvals.",
    [
      ["Scope Finalisation", blue],
      ["Planning in Progress", purple],
      ["Resource Allocation", teal],
      ["Awaiting Approval", amber],
      ["Ready for Execution", green],
    ],
  ],
  [
    "Execution & Monitoring",
    purple,
    "Active project execution, progress monitoring and management of dependencies.",
    [
      ["Work in Progress", purple],
      ["Awaiting Client Inputs", amber],
      ["Awaiting External Dependency", "#F97316"],
      ["On Hold", "#64748B", "On Hold"],
      ["Execution Completed", green],
    ],
  ],
  [
    "Review & Handover",
    teal,
    "Reviewing deliverables, addressing feedback, obtaining client acceptance and completing project handover.",
    [
      ["Internal Review", blue],
      ["Client Review", teal],
      ["Revisions in Progress", purple],
      ["Awaiting Client Sign-off", amber],
      ["Handover Completed", green],
    ],
  ],
  [
    "Project Closure",
    green,
    "Final project completion and recording the project's outcome.",
    [
      ["Closure Pending", amber],
      ["Completed Successfully", green, "Completed"],
      ["Terminated", "#EF4444", "Terminated"],
      ["Cancelled", "#64748B", "Cancelled"],
    ],
  ],
];
// Explicit one-time operation. Never infer a fresh install from empty tables alone.
export async function initializePipeline(tx: Tx, apply = false) {
  await tx.execute(sql`select pg_advisory_xact_lock(718042)`);
  if (apply) await tx.execute(sql`lock table projects in share row exclusive mode`);
  const [state] = (
    await tx.execute(sql`select
 (select count(*)::int from project_stages) stages,
 (select count(*)::int from project_statuses) statuses,
 exists(select from audit_log where resource='project_pipeline') history`)
  ).rows;
  if (state.stages || state.statuses || state.history)
    return {
      ...state,
      skipped: "Configuration or prior administration exists",
      assigned: 0,
    };
  const eligible = sql`p.stage_id is null and p.status_id is null and p.revision=0 and not exists(select from project_events where project_id=p.id) and not exists(select from audit_log where resource='projects' and resource_id=p.id::text and action in ('progress_update','pipeline_initialized'))`;
  if (!apply)
    return {
      ...state,
      ...(
        await tx.execute(
          sql`select count(*)::int eligible from projects p where ${eligible}`,
        )
      ).rows[0],
    };
  for (const [i, [name, color, description, items]] of defaults.entries()) {
    const [stage] = await tx
      .insert(projectStages)
      .values({ name, color, description, position: i + 1 })
      .returning();
    await tx
      .insert(projectStatuses)
      .values(
        items.map(([name, color, lifecycle = "Ongoing"], j) => ({
          stageId: stage.id,
          name,
          color,
          position: j + 1,
          lifecycle,
          initial: i === 0 && j === 0,
        })),
      );
  }
  // Keep the immutable conversion snapshot; invalidate any pre-initialization edit draft.
  const result = await tx.execute(sql`with changed as (
 update projects p set stage_id=i.stage_id,status_id=i.id,revision=revision+1,updated_at=statement_timestamp()
 from project_statuses i join project_stages s on i.stage_id=s.id where i.initial and ${eligible}
 returning p.id,s.id as stage,i.id as status,s.name as stage_name,i.name as status_name,p.updated_at)
 insert into audit_log(resource,resource_id,action,details,created_at)
 select 'projects',id::text,'pipeline_initialized',jsonb_build_object('stageId',stage,'statusId',status,'stage',stage_name,'status',status_name,'at',updated_at), updated_at at time zone 'UTC' from changed returning id`);
  const summary = {
    stages: defaults.length,
    statuses: defaults.flatMap((d) => d[3]).length,
    assigned: result.rows.length,
  };
  await tx
    .insert(auditLogTable)
    .values({
      resource: "project_pipeline",
      action: "defaults_initialized",
      details: summary,
    });
  return summary;
}
