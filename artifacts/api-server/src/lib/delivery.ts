import { sql, eq } from "drizzle-orm";
import {
  db,
  projects,
  projectEvents,
  auditLogTable,
  usersTable,
} from "@workspace/db";
import type {
  Project,
  ProjectDelivery,
  ProjectRemindersItem,
} from "@workspace/api-zod";
import { getPermissionsForRole, type JwtPayload } from "./auth";
import { ProjectError, validId, type Tx } from "./conversion";
export const access = (u: JwtPayload) =>
  u.role === "admin"
    ? sql`true`
    : sql`(${projects.ownerId}=${u.userId} or ${projects.handlerId}=${u.userId} or ${projects.delivery}->'owner'->>'id'=${u.userId} or ${projects.delivery}->'team' @> ${JSON.stringify([{ id: u.userId }])}::jsonb)`;
export const lifeOptions = [
  "Ongoing",
  "On Hold",
  "Completed",
  "Cancelled",
  "Terminated",
];
export const terminal = (state?: string) =>
  lifeOptions.slice(2).includes(state || "");
export function ensure(
  test: unknown,
  message: string,
  status = 400,
): asserts test {
  if (!test) throw new ProjectError(message, status);
}
export async function rights(user: JwtPayload) {
  const grants = (await getPermissionsForRole(user.role)).projects;
  return (...actions: string[]) =>
    ensure(
      grants?.read && actions.some((key) => grants[key]),
      "Project permission required.",
      403,
    );
}
export async function readers(tx: Tx | typeof db) {
  return (
    await tx.execute<{ id: string; name: string }>(
      sql`select distinct u.id,coalesce(nullif(trim(u.display_name),''),'User ' || left(u.id::text,8)) name from users u join whitelisted_users w on w.email=u.email and w.status='active' join user_roles r on r.user_id=u.id where r.role='admin' or exists (select from role_permissions where role_name=r.role and resource='projects' and action='read' and allowed) order by name`,
    )
  ).rows;
}
export function dateOnly(value: unknown) {
  ensure(
    typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !isNaN(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    "Enter a valid calendar date.",
  );
  return value;
}
export function validateDates(d: ProjectDelivery) {
  ensure(
    !d.plannedStart || !d.target || d.plannedStart <= d.target,
    "Target completion cannot precede planned start.",
  );
  ensure(
    !d.actualStart || !d.completion || d.actualStart <= d.completion,
    "Actual start cannot follow completion.",
  );
}
export function revision(
  row: Project,
  body: { revision: number; requestId: string },
) {
  ensure(validId(body.requestId), "Invalid request.");
  ensure(
    row.revision === body.revision,
    "This project changed. Reload before saving.",
    409,
  );
}
export async function record(
  tx: Tx,
  u: JwtPayload,
  row: Project,
  id: string,
  kind: string,
  note: string,
  changes: { delivery?: ProjectDelivery; reminders?: ProjectRemindersItem[] },
  documentId?: string,
) {
  const [actor] = await tx
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, u.userId));
  const now = new Date(),
    revision = row.revision + 1;
  await tx
    .update(projects)
    .set({ ...changes, revision, updatedAt: now })
    .where(eq(projects.id, row.id));
  await tx
    .insert(projectEvents)
    .values({
      id,
      revision,
      kind,
      projectId: row.id,
      actorId: u.userId,
      actor: actor.displayName,
      note,
      documentId,
      createdAt: now,
    });
  await tx
    .insert(auditLogTable)
    .values({
      userId: u.userId,
      resource: "projects",
      resourceId: row.id,
      action: kind,
      details: { requestId: id, note, documentId },
      createdAt: now,
    });
}
export async function edit(
  tx: Tx,
  u: JwtPayload,
  row: Project,
  b: Record<string, unknown>,
) {
  ensure(b && typeof b === "object", "Missing details.");
  revision(row, {
    revision: Number(b.revision),
    requestId: String(b.requestId),
  });
  const allowed = await rights(u),
    d = { ...row.delivery },
    notes: string[] = [];
  const labels = {
    name: "Project name",
    description: "Description",
    plannedStart: "Planned start",
    actualStart: "Actual start",
    target: "Target completion",
    completion: "Actual completion",
  };
  const people = await readers(tx);
  const person = (id: unknown) => {
    const match = people.find((p) => p.id === id);
    ensure(match, "Select an active project reader.");
    return { id: match.id, name: match.name };
  };
  for (const [k, v] of Object.entries(b)) {
    if (["revision", "requestId"].includes(k)) continue;
    if (k === "owner") {
      allowed("assign_owner");
      if ((d.owner?.id || "") === v) continue;
      const old = d.owner;
      d.owner = v === "" ? undefined : person(v);
      notes.push(
        `Owner: ${old?.name || "Unassigned"} → ${d.owner?.name || "Unassigned"}`,
      );
    } else if (k === "team") {
      allowed("manage_team");
      ensure(
        Array.isArray(v) && new Set(v).size === v.length,
        "Choose distinct team members.",
      );
      const old = d.team || [];
      if (old.length === v.length && old.every((p) => v.includes(p.id)))
        continue;
      d.team = v.map((id) => old.find((p) => p.id === id) || person(id));
      notes.push(
        `Team: ${old.map((p) => p.name).join(", ") || "None"} → ${d.team.map((p) => p.name).join(", ") || "None"}`,
      );
    } else {
      ensure(
        Object.hasOwn(labels, k) && typeof v === "string" && !v.includes("\0"),
        "Invalid field.",
      );
      const key = k as keyof typeof labels;
      const text = key === "name" || key === "description";
      allowed(text ? "edit_details" : "manage_dates");
      if (key === "completion")
        ensure(
          d.lifecycle === "Completed" && v,
          "Only completed projects have an actual completion date.",
        );
      const prev = d[key] ?? (text ? row.snapshot[key] : "") ?? "";
      const next = text ? v.trim() : v ? dateOnly(v) : "";
      ensure(
        next.length <= (key === "name" ? 200 : 10000) &&
          (key !== "name" || next),
        "Enter a project name (up to 200 characters) and a description of at most 10,000 characters.",
      );
      if (prev === next) continue;
      d[key] = next || (text ? "" : undefined);
      notes.push(`${labels[key]}: ${prev || "Not set"} → ${next || "Not set"}`);
    }
  }
  ensure(
    !d.owner || !d.team?.some((p) => p.id === d.owner?.id),
    "The owner is already on the project. Remove them from the team list.",
  );
  if (notes.length && (row.reminders || []).some((r) => r.state === "Active")) {
    const { recipients } = await import("./project-reminders");
    const eligible = await recipients(tx, { ...row, delivery: d });
    if ("owner" in b || "team" in b)
      ensure(
        row.reminders!.every(
          (r) =>
            r.state !== "Active" || eligible.some((x) => x.id === r.assignee),
        ),
        "Reassign or cancel affected follow-ups before removing access.",
      );
  }
  validateDates(d);
  ensure(notes.length, "Nothing changed.");
  await record(
    tx,
    u,
    row,
    String(b.requestId),
    "Details changed",
    notes.join("\n"),
    { delivery: d },
  );
}
export async function transition(
  u: JwtPayload,
  row: Project,
  next: string,
  b: { reopen?: boolean; completion?: string; reason?: string },
) {
  const d = { ...row.delivery },
    old = d.lifecycle || "Ongoing";
  const allowed = await rights(u);
  ensure(
    !terminal(old) || (b.reopen && next === "Ongoing"),
    "Use Reopen and choose an ongoing status.",
  );
  ensure(!b.reopen || terminal(old), "This project is already active.");
  if (old === next) return { delivery: d, message: "" };
  if (next === "Completed") {
    allowed("complete");
    d.completion = dateOnly(b.completion);
    validateDates(d);
  }
  if (b.reopen || ["Cancelled", "Terminated"].includes(next)) {
    allowed(
      b.reopen ? "reopen" : next === "Cancelled" ? "cancel" : "terminate",
    );
    ensure(
      b.reason?.trim() && b.reason.length <= 2000,
      "Enter a reason (up to 2,000 characters).",
    );
    delete d.completion;
  }
  d.lifecycle = next;
  return {
    delivery: d,
    message: `${old} → ${next}${d.completion ? " · Completed " + d.completion : ""}${b.reopen && row.delivery?.completion ? " · Previous completion " + row.delivery.completion : ""}${b.reason?.trim() ? " · " + b.reason.trim() : ""}`,
  };
}
