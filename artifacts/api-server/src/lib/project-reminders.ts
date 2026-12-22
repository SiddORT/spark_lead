import { scheduleError } from "../../../../lib/api-zod/src/project-calendar";
import type {
  Project,
  ProjectProgress,
  ProjectRemindersItem as Reminder,
} from "@workspace/api-zod";
import { sql } from "drizzle-orm";
import type { JwtPayload } from "./auth";
import { type Tx } from "./conversion";
import { ensure, readers, dateOnly, rights, terminal } from "./delivery";
export const due = (r: Reminder) => `${r.date} ${r.time} · ${r.name}`;
export function schedule(items: Reminder[], r: Reminder) {
  const problem = scheduleError(dateOnly(r.date));
  ensure(!problem, problem);
  ensure(
    !r.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time),
    "Use a valid time.",
  );
  ensure(
    !items.some(
      (x) =>
        x.id !== r.id &&
        x.state === "Active" &&
        x.assignee === r.assignee &&
        x.date === r.date &&
        x.time === r.time,
    ),
    "A follow-up is already scheduled for this person at that time.",
    409,
  );
}
export async function recipients(tx: Tx, p: Project) {
  const ids = (
    await tx.execute(
      sql`select owner_id,handler_id from projects where id=${p.id}`,
    )
  ).rows[0];
  const eligible = new Set([
    ids.owner_id,
    ids.handler_id,
    p.delivery?.owner?.id,
    ...(p.delivery?.team?.map((t) => t.id) || []),
  ]);
  const admins = (
    await tx.execute(sql`select user_id from user_roles where role='admin'`)
  ).rows;
  for (const a of admins) eligible.add(a.user_id);
  return (await readers(tx)).filter((x) => eligible.has(x.id));
}
export async function remindersFor(
  tx: Tx,
  user: JwtPayload,
  p: Project,
  b: ProjectProgress,
  life?: string,
) {
  const reminders = p.reminders || [];
  if (terminal(life)) {
    ensure(!b.followDate, "Terminal projects cannot schedule follow-ups.");
    const cancelled = reminders.filter((r) => r.state === "Active");
    const context = await reminderContext(tx, p.id, cancelled);
    for (const r of cancelled) r.state = "Cancelled";
    return {
      reminders,
      notice: cancelled
        .map((r) =>
          [`System · cancelled follow-up ${due(r)}`, context(r)]
            .filter(Boolean)
            .join("\n"),
        )
        .join("\n"),
    };
  }
  if (!b.followDate) {
    ensure(!b.assignedTo && !b.followTime, "Select a follow-up date.");
    return { reminders, notice: "" };
  }
  (await rights(user))("manage_followups");
  // Older clients may still send assignedTo. Only the authenticated creator can
  // receive a new reminder; reassignment belongs to the reschedule endpoint.
  const person = (await recipients(tx, p)).find((a) => a.id === user.userId);
  ensure(
    person,
    "You’re not eligible to receive follow-ups for this project. Clear the date to save the update without a reminder.",
    403,
  );
  const r = {
    id: b.requestId,
    date: b.followDate,
    time: b.followTime || "",
    assignee: person.id,
    name: person.name,
    state: "Active",
    note: b.note.trim(),
  };
  schedule(reminders, r);
  reminders.push(r);
  return { reminders, notice: `Follow-up scheduled: ${due(r)}` };
}

// The schedule event and its reminder share an immutable request ID. Never
// substitute live project labels for missing historical labels.
export async function reminderContext(
  tx: Tx,
  projectId: string,
  items: Reminder[],
) {
  const labels = new Map<string, string>();
  if (items.length) {
    const rows = await tx.execute<{
      id: string;
      stage: string | null;
      status: string | null;
    }>(
      sql`select id,stage,status from project_events where project_id=${projectId} and id in (${sql.join(
        items.map((r) => sql`${r.id}`),
        sql`, `,
      )})`,
    );
    for (const row of rows.rows) {
      const pair = [row.stage, row.status].filter(Boolean).join(" · ");
      if (pair) labels.set(row.id, pair);
    }
  }
  return (r: Reminder) =>
    [labels.has(r.id) ? `When scheduled: ${labels.get(r.id)}` : "", r.note]
      .filter(Boolean)
      .join("\n");
}

// Older completion records only contain the exact saved due text. Resolve
// only the one-to-one case; never guess among multiple identical reminders.
export function legacyContext(items: Reminder[], kind: string, note: string) {
  const state =
    kind === "Follow-up completed"
      ? "Completed"
      : kind === "Follow-up cancelled"
        ? "Cancelled"
        : null;
  if (!state) return;
  const matches = items.filter((r) => r.state === state && due(r) === note);
  return matches.length === 1 ? matches[0] : undefined;
}
