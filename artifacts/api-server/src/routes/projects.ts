import { projectDay, nextDay } from "../../../../lib/api-zod/src/project-calendar";
import { projectFiles } from "./project-files";
import {
  recipients,
  due,
  schedule,
  remindersFor,
  reminderContext,
  legacyContext,
} from "../lib/project-reminders";
import { Router, type ErrorRequestHandler } from "express";
import { and, eq, sql, desc, type SQL } from "drizzle-orm";
import {
  db,
  projectStages as stages,
  projectStatuses as statuses,
  projects as p,
  projectEvents as events,
  usersTable,
  auditLogTable,
  leadsTable,
} from "@workspace/db";
import * as api from "@workspace/api-zod";
import {
  requireAuth,
  requirePermission,
  getPermissionsForRole,
  type AuthRequest,
  type JwtPayload,
} from "../lib/auth";
import { ProjectError, validId, type Tx } from "../lib/conversion";
const router = Router();
router.use(requireAuth);
import {
  access,
  edit,
  readers,
  rights,
  revision as checkRevision,
  record,
  lifeOptions,
  transition,
  ensure,
  terminal,
} from "../lib/delivery";
const conflict = (message: string) => new ProjectError(message, 409);
const notFound = () => new ProjectError("Project not found.", 404);
function checkId(id: unknown) {
  if (!validId(id)) throw new ProjectError("Invalid identifier.");
  return id;
}
async function pipeline(tx: Tx | typeof db) {
  const { rows } = await tx.execute(
    sql`select id,name,description,color,position,null::uuid as "stageId",false as initial,'Ongoing' as lifecycle from project_stages union all select id,name,description,color,position,stage_id,initial,lifecycle from project_statuses order by position,name,id`,
  );
  return api.GetProjectPipelineResponse.parse(rows);
}
router.get("/pipeline", async (req: AuthRequest, res) => {
  const permissions = await getPermissionsForRole(req.user!.role);
  if (!permissions.projects?.read && !permissions.project_pipeline?.read)
    throw new ProjectError("Access denied.", 403);
  res.json(await pipeline(db));
});
router.post(
  "/pipeline",
  requirePermission("project_pipeline", "read"),
  requirePermission("project_pipeline", "update"),
  async (req: AuthRequest, res) => {
    const parsed = api.ConfigureProjectBody.strict().safeParse(req.body);
    if (!parsed.success)
      throw new ProjectError("Check the configuration fields.");
    const d = parsed.data;
    const status = d.kind === "status";
    if (!status && d.kind !== "stage")
      throw new ProjectError("Choose a stage or status.");
    res.json(
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(718042)`);
        const steps = await pipeline(tx),
          old = steps.find((t) => t.id === d.id && !!t.stageId === status);
        if (d.id && !old)
          throw conflict("Configuration changed. Refresh before saving.");
        const table = status ? statuses : stages;
        let id = d.id;
        if (d.remove) {
          if (!id || old?.initial)
            throw conflict("Clear the initial status before deleting it.");
          await tx.delete(table).where(eq(table.id, id));
        } else {
          const name = d.name?.trim(),
            color = d.color,
            position = d.position,
            description = d.description?.trim() || "";
          if (
            !name ||
            name.length > 150 ||
            description.length > 1000 ||
            !color ||
            !/^#[0-9a-f]{6}$/i.test(color) ||
            position == null ||
            !Number.isInteger(position) ||
            position < 1 ||
            position > 99999
          )
            throw new ProjectError(
              "Enter a name, colour and whole order number from 1 to 99999.",
            );
          if (
            steps.some(
              (t) =>
                t.id !== id &&
                t.stageId === (d.stageId ?? null) &&
                t.name.toLowerCase() === name.toLowerCase(),
            )
          )
            throw conflict("This name is already in use.");
          const fields = { name, color, description, position };
          if (status) {
            const stageId = checkId(d.stageId);
            if (
              !steps.some((t) => t.id === stageId && !t.stageId) ||
              (old && old.stageId !== stageId)
            )
              throw new ProjectError("Invalid project stage.");
            const lifecycle = d.lifecycle ?? old?.lifecycle ?? "Ongoing";
            ensure(lifeOptions.includes(lifecycle), "Choose a lifecycle.");
            ensure(
              !(d.initial ?? old?.initial) || lifecycle === "Ongoing",
              "Initial status must be ongoing.",
            );
            if (old && old.lifecycle !== lifecycle)
              ensure(
                !(
                  await tx
                    .select()
                    .from(p)
                    .where(eq(p.statusId, old.id))
                    .limit(1)
                ).length,
                "Move existing projects before changing this classification.",
                409,
              );
            if (d.initial)
              await tx
                .update(statuses)
                .set({ initial: false })
                .where(eq(statuses.initial, true));
            const data = {
              ...fields,
              stageId,
              lifecycle,
              initial: d.initial ?? old?.initial ?? false,
            };
            if (id)
              await tx.update(statuses).set(data).where(eq(statuses.id, id));
            else
              id = (await tx.insert(statuses).values(data).returning())[0].id;
          } else {
            if (d.stageId || d.initial)
              throw new ProjectError("Initial assignment requires a status.");
            if (id)
              await tx.update(stages).set(fields).where(eq(stages.id, id));
            else
              id = (await tx.insert(stages).values(fields).returning())[0].id;
          }
        }
        const result = await pipeline(tx);
        await tx.insert(auditLogTable).values({
          userId: req.user!.userId,
          resource: "project_pipeline",
          resourceId: id,
          action: `${d.remove ? "delete" : old ? "edit" : "create"}_${d.kind}`,
          details: {
            before: old,
            after: result.find((t) => t.id === id),
            previousInitial: d.initial
              ? steps.find((t) => t.initial)?.id
              : undefined,
          },
        });
        return result;
      }),
    );
  },
);
router.use(requirePermission("projects", "read"));
projectFiles(router, readProject);
function pageNumber(value = 1) {
  if (!Number.isInteger(value) || value < 1 || value > 1000000)
    throw new ProjectError("Invalid page.");
  return value;
}
// A single definition for the summary, filters and personal queue. Expand
// dates only after applying record scope; never multiply paginated rows.
const life = sql`coalesce(delivery->>'lifecycle','Ongoing')`;
const obligations = sql`(
  select 'plannedStart' kind, 'plannedStart' id, delivery->>'plannedStart' as due,
    '' as clock, delivery->'owner'->>'id' recipient where nullif(delivery->>'actualStart','') is null
  union all select 'target','target',delivery->>'target','',delivery->'owner'->>'id'
  union all select 'followUp',r->>'id',r->>'date',coalesce(r->>'time',''),r->>'assignee'
    from jsonb_array_elements(reminders) r where r->>'state'='Active'
) obligation`;
const applicable = sql`${life} in ('Ongoing','On Hold') and nullif(due,'') is not null`;
router.get("/", async (req: AuthRequest, res) => {
  const q = api.GetProjectsQueryParams.parse(req.query),
    page = pageNumber(q.page),
    size = pageNumber(q.size ?? 10);
  if (size > 100) throw new ProjectError("Page too large.");
  // Never trust a caller-provided date as the reporting clock.
  const today = projectDay();
  const hasDue = (condition: SQL) => sql`exists(select from ${obligations} where ${applicable} and ${condition})`;
  const overdue = hasDue(sql`due < ${today}`);
  const filters: SQL[] = [sql`true`];
  if (q.urgency) {
    ensure(['today','tomorrow','plannedStart','target','followUp'].includes(q.urgency), 'Invalid deadline filter.');
    filters.push(hasDue(q.urgency === 'today' || q.urgency === 'tomorrow'
      ? sql`due = ${q.urgency === 'today' ? today : nextDay(today)}`
      : sql`due < ${today} and kind = ${q.urgency}`));
  }
  if (q.deliveryOwner)
    filters.push(sql`delivery->'owner'->>'id'=${q.deliveryOwner}`);
  if (q.team)
    filters.push(
      sql`delivery->'team' @> ${JSON.stringify([{ id: q.team }])}::jsonb`,
    );
  if (q.lifecycle) filters.push(sql`${life}=${q.lifecycle}`);
  if (q.overdue) filters.push(overdue);
  if (q.unassigned) filters.push(sql`delivery->'owner' is null`);
  for (const key of ["service", "owner", "handler"] as const)
    if (q[key]) filters.push(sql`snapshot->>${key}=${q[key]}`);
  if (q.company) filters.push(sql`snapshot->'companies' ? ${q.company}`);
  for (const [key, col] of [
    ["stage", sql`stage_id`],
    ["status", sql`status_id`],
  ] as const) {
    const v = q[key];
    if (v)
      filters.push(
        v === "none" ? sql`${col} is null` : sql`${col}=${checkId(v)}`,
      );
  }
  if (q.q?.trim())
    filters.push(
      sql`strpos(lower(concat_ws(' ',delivery->>'name',delivery->'owner'->>'name',delivery->>'team',snapshot->>'name',snapshot->>'companies',snapshot->>'service',snapshot->>'owner',snapshot->>'handler')),lower(${q.q.trim()}))>0`,
    );
  const order =
    q.sort === "name"
      ? sql`lower(coalesce(delivery->>'name',snapshot->>'name'))`
      : q.sort === "created"
        ? sql`created_at`
        : sql`updated_at`;
  const { rows } =
    await db.execute(sql`with visible as (select * from projects where ${access(req.user!)}), filtered as(select * from visible where ${sql.join(filters, sql` and `)})
 select (select count(*)::int from filtered) total,
 (select json_build_object('ongoing',count(*) filter(where ${life}='Ongoing'),'completed',count(*) filter(where ${life}='Completed'),'held',count(*) filter(where ${life}='On Hold'),'overdue',count(*) filter(where ${overdue}),'unassigned',count(*) filter(where delivery->'owner' is null)) from filtered) summary,
 (select coalesce(jsonb_agg(person),'[]') from (select distinct on (person->>'id') person from visible cross join lateral jsonb_array_elements(coalesce(delivery->'team','[]')||jsonb_build_array(delivery->'owner')) person where person->>'id' is not null order by person->>'id',updated_at desc) names) people,
 coalesce((select json_agg(r) from (select id,delivery,
    array(select due from ${obligations} where ${applicable} and kind='followUp' order by due) "activeFollowDates",lead_id "leadId",stage_id "stageId",status_id "statusId",revision,created_at "createdAt",updated_at "updatedAt",snapshot,false "canViewLead" from filtered order by ${order} ${q.direction === "asc" ? sql`asc` : sql`desc`},id limit ${size} offset ${(page - 1) * size})r),'[]') as rows,
 array(select distinct jsonb_array_elements_text(snapshot->'companies') from visible order by 1) companies,
 ${sql.join(
   ["service", "owner", "handler"].map(
     (k) =>
       sql`array(select distinct snapshot->>${k} from visible where snapshot->>${k} is not null order by 1) ${sql.identifier(k + "s")}`,
   ),
   sql`,`,
 )}`);
  res.json(api.GetProjectsResponse.parse(rows[0]));
});
async function readProject(tx: Tx, user: JwtPayload, id: string, lock = false) {
  const query = tx
    .select()
    .from(p)
    .where(and(eq(p.id, checkId(id)), access(user)));
  const [row] = await (lock ? query.for("update") : query);
  if (!row) throw notFound();
  const [lead] = await tx
    .select({ owner: leadsTable.leadOwner, handler: leadsTable.dealHandler })
    .from(leadsTable)
    .where(eq(leadsTable.id, row.leadId));
  const permissions =
    user.role === "admin"
      ? { leads: { read: true } }
      : {
          leads: {
            read: !!(
              await tx.execute(
                sql`select 1 from role_permissions where role_name=${user.role} and resource='leads' and action='read' and allowed`,
              )
            ).rows.length,
          },
        };
  const canViewLead =
    !!permissions.leads?.read &&
    (user.role === "admin" ||
      (user.role !== "deal_handler" && lead.owner === user.userId) ||
      lead.handler === user.userId);
  // Audit entries retain IDs across renames, even for events predating this view.
  const [history] = (
    await tx.execute(sql`
    select array_agg(distinct details->>'stageId') filter(where details->>'stageId' is not null) visited,
      (jsonb_agg(details) filter(where action='pipeline_initialized')) -> 0 as initialization
    from audit_log where resource='projects' and resource_id=${row.id}
    and action in ('converted','backfilled','progress_update','pipeline_initialized')`)
  ).rows;
  const conversion = (
    await tx.execute(
      sql`select action from audit_log where resource='projects' and resource_id=${row.id} and action in ('converted','backfilled') limit 1`,
    )
  ).rows[0];
  return api.GetProjectResponse.parse({
    convertedBy:
      conversion?.action === "backfilled"
        ? "System"
        : (row.snapshot && (row.snapshot as api.ProjectSnapshot).closedBy) ||
          "Not recorded",
    visitedStageIds: history.visited ?? [],
    initialization: history.initialization ?? undefined,
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    canViewLead,
  });
}
router.get("/reminders", async (req: AuthRequest, res) => {
  const user = req.user!;
  const tomorrow = nextDay(projectDay());
  const {rows: [result]} = await db.execute(sql`
    with visible as (select id, revision, delivery, reminders, snapshot->>'name' original from projects where ${access(user)})
    select (select md5(string_agg(id::text||':'||revision,',' order by id)) from visible) version,
      coalesce((select json_agg(n order by n.date,n.time,n."projectId",n.id) from (
        select v.id "projectId",coalesce(delivery->>'name',original) name, due as date,
          clock as time, obligation.id, kind, ${life}='On Hold' held
        from visible v cross join lateral ${obligations}
        where ${applicable} and recipient=${user.userId} and due <= ${tomorrow}
      ) n),'[]') items`);
  res.set("X-Project-Version", String(result.version || 'empty'));
  res.json(api.GetDeliveryRemindersResponse.parse(result.items));
});
router.get(
  "/:id/recipients",
  requirePermission("projects", "manage_followups"),
  async (req: AuthRequest, res) => {
    res.json(
      await db.transaction(async (tx) =>
        recipients(tx, await readProject(tx, req.user!, req.params.id)),
      ),
    );
  },
);
router.post(
  "/:id/reminders/:rid",
  requirePermission("projects", "manage_followups"),
  async (req: AuthRequest, res) => {
    const user = req.user!,
      b = req.body;
    await db.transaction(async (tx) => {
      const p = await readProject(tx, user, req.params.id, true);
      checkRevision(p, b);
      const r = p.reminders?.find(
        (x) => x.id === req.params.rid && x.state === "Active",
      );
      ensure(
        r && !terminal(p.delivery?.lifecycle),
        "Follow-up is no longer active.",
        409,
      );
      const before = due(r);
      const previousRecipient = r.assignee;
      const context = await reminderContext(tx, p.id, [r]);
      ensure(
        ["Completed", "Cancelled", "Rescheduled"].includes(b.action),
        "Choose an action.",
      );
      if (b.action === "Rescheduled") {
        ensure(typeof b.time === "string", "Invalid time");
        const person = (await recipients(tx, p)).find(
          (x) => x.id === b.assignee,
        );
        ensure(person, "Choose an eligible reader.");
        Object.assign(r, {
          date: b.date,
          time: b.time,
          assignee: person.id,
          name: person.name,
        });
        schedule(p.reminders!, r);
        ensure(r.assignee !== previousRecipient || due(r) !== before, "Change the date, time or recipient.");
      } else r.state = b.action;
      await record(
        tx,
        user,
        p,
        b.requestId,
        "Follow-up " + b.action.toLowerCase(),
        [
          "Scheduled: " +
            before +
            (b.action === "Rescheduled" ? " → " + due(r) : ""),
          context(r),
        ]
          .filter(Boolean)
          .join("\n"),
        { reminders: p.reminders },
      );
    });
    res.json({ success: true });
  },
);
router.get("/people", async (req: AuthRequest, res) => {
  (await rights(req.user!))("assign_owner", "manage_team", "manage_followups");
  res.json(await readers(db));
});
router.patch("/:id", async (req: AuthRequest, res) => {
  await db.transaction(async (tx) => {
    const row = await readProject(tx, req.user!, req.params.id, true);
    await edit(tx, req.user!, row, req.body);
  });
  res.json({ success: true });
});
router.get(
  "/linked/:lead",
  requirePermission("leads", "read"),
  async (req: AuthRequest, res) => {
    const u = req.user!,
      lead = checkId(req.params.lead);
    const [row] = await db
      .select({ id: p.id })
      .from(p)
      .where(and(eq(p.leadId, lead), access(u)));
    if (!row) {
      res.json({ id: null });
      return;
    }
    const details = await db.transaction((tx) => readProject(tx, u, row.id));
    res.json({ id: details.canViewLead ? row.id : null });
  },
);
router.get("/:id", async (req: AuthRequest, res) => {
  res.json(
    await db.transaction((tx) => readProject(tx, req.user!, req.params.id)),
  );
});
router.get(
  "/:id/updates",
  requirePermission("projects", "timeline"),
  async (req: AuthRequest, res) => {
    const id = checkId(req.params.id);
    const q = api.GetProjectHistoryQueryParams.parse(req.query);
    const [visible] = await db
      .select({ reminders: p.reminders })
      .from(p)
      .where(and(eq(p.id, id), access(req.user!)));
    if (!visible) throw notFound();
    const rows = await db
      .select({ event: events, avatar: usersTable.avatarUrl })
      .from(events)
      .leftJoin(usersTable, eq(events.actorId, usersTable.id))
      .where(
        and(
          eq(events.projectId, id),
          q.q
            ? sql`strpos(lower(concat_ws(' ',${events.actor},${events.note},${events.oldStage},${events.oldStatus},${events.stage},${events.status})),lower(${q.q}))>0`
            : undefined,
        ),
      )
      .orderBy(desc(events.revision))
      .limit(21)
      .offset((pageNumber(q.page) - 1) * 20);
    const reminders = visible.reminders as api.ProjectRemindersItem[];
    const legacy = rows.flatMap(({ event }) => {
      const r = legacyContext(reminders, event.kind, event.note);
      return r ? [{ event, r }] : [];
    });
    if (legacy.length) {
      const context = await db.transaction((tx) =>
        reminderContext(
          tx,
          id,
          legacy.map((x) => x.r),
        ),
      );
      for (const { event, r } of legacy)
        event.note = ["Scheduled: " + event.note, context(r)]
          .filter(Boolean)
          .join("\n");
    }
    res.json(
      api.GetProjectHistoryResponse.parse({
        rows: rows.slice(0, 20).map(({ event, avatar }) => ({
          ...event,
          avatar,
          createdAt: event.createdAt.toISOString(),
        })),
        more: rows.length > 20,
      }),
    );
  },
);
router.post("/:id/updates", async (req: AuthRequest, res) => {
  const parsed = api.SubmitProgressBody.strict().safeParse(req.body);
  if (
    !parsed.success ||
    parsed.data.note.length > 20000 ||
    parsed.data.note.includes("\0")
  )
    throw new ProjectError(
      "Check the selected stage, status and note (maximum 20,000 characters).",
    );
  const { stageId, statusId, revision, requestId } = parsed.data,
    note = parsed.data.note.trim(),
    user = req.user!;
  res.json(
    await db.transaction(async (tx) => {
      const row = await readProject(tx, user, req.params.id, true);
      const allow = await rights(user);
      if (
        note ||
        stageId !== row.stageId ||
        statusId !== row.statusId ||
        !parsed.data.followDate
      )
        allow("update");
      if (parsed.data.followDate) allow("manage_followups");
      if (row.revision !== revision) {
        const [prior] = await tx
          .select()
          .from(events)
          .where(eq(events.id, requestId));
        if (
          prior?.projectId === row.id &&
          prior.actorId === user.userId &&
          prior.revision === revision + 1
        ) {
          // The audit stores the selected IDs even if a step was later renamed.
          const [same] = await tx
            .select({ id: auditLogTable.id })
            .from(auditLogTable)
            .where(
              and(
                eq(auditLogTable.resource, "projects"),
                eq(auditLogTable.resourceId, row.id),
                eq(auditLogTable.action, "progress_update"),
                sql`${auditLogTable.details}::jsonb @> ${JSON.stringify({ requestId, stageId, statusId, submission: parsed.data })}::jsonb`,
              ),
            )
            .limit(1);
          if (same) return row;
        }
        throw conflict(
          "This project has changed. Review the latest progress before submitting again.",
        );
      }
      await tx.execute(sql`select pg_advisory_xact_lock_shared(718042)`);
      const steps = await pipeline(tx),
        stage = steps.find((t) => !t.stageId && t.id === stageId),
        status = steps.find(
          (t) => t.stageId && t.stageId === stageId && t.id === statusId,
        );
      if (
        (stageId !== null && !stage) ||
        (statusId !== null && !status) ||
        (!stage && row.stageId)
      )
        throw new ProjectError(
          "Select a valid project stage and a matching status.",
        );
      if (
        !note &&
        !parsed.data.followDate &&
        stageId === row.stageId &&
        statusId === row.statusId
      )
        throw new ProjectError("Add a note or change the stage or status.");
      const { delivery, message } = await transition(
        user,
        row,
        status?.lifecycle || "Ongoing",
        parsed.data,
      );
      const { reminders, notice } = await remindersFor(
        tx,
        user,
        row,
        parsed.data,
        delivery.lifecycle,
      );
      const summary = [message, note, notice].filter(Boolean).join("\n");
      const [actor] = await tx
        .select({ name: usersTable.displayName })
        .from(usersTable)
        .where(eq(usersTable.id, user.userId));
      const changes = {
        oldStage: steps.find((t) => t.id === row.stageId)?.name ?? null,
        oldStatus: steps.find((t) => t.id === row.statusId)?.name ?? null,
        stage: stage?.name ?? null,
        status: status?.name ?? null,
      };
      const now = new Date();
      await tx
        .update(p)
        .set({
          delivery,
          reminders,
          stageId,
          statusId,
          revision: revision + 1,
          updatedAt: now,
        })
        .where(eq(p.id, row.id));
      await tx.insert(events).values({
        ...changes,
        note: summary,
        kind: message
          ? "Lifecycle changed"
          : notice
            ? "Follow-up scheduled"
            : "Progress",
        id: requestId,
        projectId: row.id,
        actorId: user.userId,
        actor: actor.name,
        revision: revision + 1,
        createdAt: now,
      });
      await tx.insert(auditLogTable).values({
        userId: user.userId,
        action: "progress_update",
        resource: "projects",
        resourceId: row.id,
        details: {
          ...changes,
          requestId,
          stageId,
          statusId,
          submission: parsed.data,
          hasNote: !!note,
        },
        createdAt: now,
      });
      return {
        ...row,
        delivery,
        reminders,
        visitedStageIds: [
          ...new Set(
            [...(row.visitedStageIds ?? []), row.stageId, stageId].filter(
              Boolean,
            ),
          ),
        ],
        stageId,
        statusId,
        revision: revision + 1,
        updatedAt: now.toISOString(),
      };
    }),
  );
});
const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err?.type === "entity.too.large") {
    res.status(413).json({ message: "File exceeds 20 MB." });
    return;
  }
  if (
    err?.name === "ZodError" &&
    err.issues?.some((i: { path: string[] }) =>
      ["page", "size"].includes(i.path[0]),
    )
  ) {
    res.status(400).json({ message: "Invalid pagination." });
    return;
  }
  if (err instanceof ProjectError) {
    res.status(err.status).json({ message: err.message });
    return;
  }
  if (err?.cause?.code === "23503" || err?.cause?.code === "23505") {
    res.status(409).json({
      message:
        "This item is in use or was already saved. Check the current configuration.",
    });
    return;
  }
  req.log.error({ err }, "Project request failed");
  res.status(500).json({ message: "Unable to process this project request." });
};
router.use(errorHandler);
export default router;
