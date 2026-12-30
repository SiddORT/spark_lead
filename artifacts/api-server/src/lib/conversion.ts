import {
  db,
  projects,
  pipelineStagesTable,
  pipelineStatusesTable,
} from "@workspace/db";
import { eq, sql } from "drizzle-orm";
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export class ProjectError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export const validId = (x: unknown): x is string =>
  typeof x === "string" &&
  /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(x);
export async function validateLeadStep(
  tx: Tx,
  stage?: string | null,
  status?: string | null,
) {
  if (
    stage != null &&
    (!validId(stage) ||
      !(
        await tx
          .select()
          .from(pipelineStagesTable)
          .where(eq(pipelineStagesTable.id, stage))
          .for("share")
      )[0]?.isActive)
  )
    throw new ProjectError("Choose a valid lead stage.");
  if (status != null) {
    const item = validId(status)
      ? (
          await tx
            .select()
            .from(pipelineStatusesTable)
            .where(eq(pipelineStatusesTable.id, status))
            .for("share")
        )[0]
      : null;
    if (!item?.isActive || item.stageId !== stage)
      throw new ProjectError("Choose a lead status from the selected stage.");
    return item.isWon;
  }
  return false;
}
// One immutable conversion event per lead, represented by the project itself.
export async function convert(
  tx: Tx,
  id?: string,
  actor?: string,
  reclassified?: string,
) {
  const result = await tx.execute(sql`with inserted as (
 insert into projects(lead_id,owner_id,handler_id,stage_id,status_id,snapshot)
 select l.id,l.lead_owner,l.deal_handler,i.stage_id,i.id,jsonb_build_object(
 'name',l.lead_name,'companies',array(select distinct n from (select l.company n union all select c.name from lead_companies lc join companies c on c.id=lc.company_id where lc.lead_id=l.id) names where nullif(trim(n),'') is not null order by n),
 'service',sv.name,'owner',coalesce(o.display_name,l.lead_owner),'handler',coalesce(h.display_name,l.deal_handler),'phone',l.phone,'email',l.contact_email,'description',l.description,
 'finalValue',nullif(trim(l.final_value),''),'closureNote',nullif(trim(l.closure_note),''),'closedBy',case when ${reclassified ?? null}::uuid is null then u.display_name end,
 'closedAt',case when ${actor ?? null}::uuid is not null then now() when ${reclassified ?? null}::uuid is not null then null else a.created_at at time zone 'UTC' end,'initialStage',g.name,'initialStatus',i.name)
 from leads l left join pipeline_statuses ps on ps.id=l.pipeline_status_id
 left join services sv on sv.id=l.service_id left join users o on o.id::text=l.lead_owner left join users h on h.id::text=l.deal_handler
 left join project_statuses i on i.initial left join project_stages g on g.id=i.stage_id
 left join lateral (select user_id,created_at from lead_activities where lead_id=l.id and action='field_update' and ((l.pipeline_status_id is not null and field_name='pipelineStatusId' and new_value=l.pipeline_status_id::text) or (l.pipeline_status_id is null and field_name='outcome' and new_value='closed')) order by created_at desc limit 1) a on true
 left join users u on u.id=coalesce(${actor ?? null}::uuid,a.user_id)
 where ${id ? sql`l.id=${id}` : reclassified ? sql`l.pipeline_status_id=${reclassified}` : sql`true`} and (ps.is_won or (l.pipeline_status_id is null and l.outcome='closed')) and not exists(select from projects p where p.lead_id=l.id)
 on conflict(lead_id) do nothing returning id,lead_id,stage_id,status_id)
 insert into audit_log(user_id,action,resource,resource_id,details) select ${actor ?? null}::uuid,${actor ? "converted" : "backfilled"},'projects',id::text,jsonb_build_object('leadId',lead_id,'stageId',stage_id,'statusId',status_id) from inserted returning resource_id`);
  return result.rows.length;
}
export async function syncLead(tx: Tx, id: string, actor: string) {
  const [lead] = (
    await tx.execute(
      sql`select coalesce(s.is_won,l.pipeline_status_id is null and l.outcome='closed',false) won from leads l left join pipeline_statuses s on s.id=l.pipeline_status_id where l.id=${id}`,
    )
  ).rows;
  if (!lead.won) {
    await tx
      .update(projects)
      .set({ sealed: true })
      .where(eq(projects.leadId, id));
    return;
  }
  if (await convert(tx, id, actor)) return;
  await tx.execute(
    sql`with filled as (update projects p set snapshot=p.snapshot || jsonb_build_object('closureNote',coalesce(p.snapshot->>'closureNote',nullif(trim(l.closure_note),'')),'finalValue',coalesce(p.snapshot->>'finalValue',nullif(trim(l.final_value),''))),updated_at=now() from leads l where p.lead_id=${id} and l.id=p.lead_id and not p.sealed and ((p.snapshot->>'closureNote' is null and nullif(trim(l.closure_note),'') is not null) or (p.snapshot->>'finalValue' is null and nullif(trim(l.final_value),'') is not null)) returning p.id) insert into audit_log(user_id,action,resource,resource_id) select ${actor},'closure_details_filled','projects',id::text from filled`,
  );
}
