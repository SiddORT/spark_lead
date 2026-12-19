import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  timestamp,
  uuid,
  boolean,
  jsonb,
  unique,
  uniqueIndex,
  index,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { leadsTable, usersTable } from "./schema";
const fields = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  color: text("color").notNull(),
  position: integer("position").notNull(),
});
export const projectStages = pgTable("project_stages", fields());
export const projectStatuses = pgTable(
  "project_statuses",
  {
    ...fields(),
    stageId: uuid("stage_id")
      .notNull()
      .references(() => projectStages.id),
    lifecycle: text("lifecycle").notNull().default("Ongoing"),
    initial: boolean("initial").notNull().default(false),
  },
  (t) => [
    unique().on(t.stageId, t.id),
    uniqueIndex("one_initial")
      .on(t.initial)
      .where(sql`${t.initial}`),
  ],
);
const stamp = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    leadId: uuid("lead_id")
      .notNull()
      .unique()
      .references(() => leadsTable.id, { onDelete: "restrict" }),
    ownerId: text("owner_id"),
    handlerId: text("handler_id"),
    delivery: jsonb("delivery").notNull().default({}),
    reminders: jsonb("reminders").notNull().default([]),
    snapshot: jsonb("snapshot").notNull(),
    stageId: uuid("stage_id").references(() => projectStages.id),
    statusId: uuid("status_id"),
    revision: integer("revision").notNull().default(0),
    sealed: boolean("sealed").notNull().default(false),
    createdAt: stamp("created_at"),
    updatedAt: stamp("updated_at"),
  },
  (t) => [
    foreignKey({
      columns: [t.stageId, t.statusId],
      foreignColumns: [projectStatuses.stageId, projectStatuses.id],
    }),
    check(
      "status_requires_stage",
      sql`${t.statusId} is null or ${t.stageId} is not null`,
    ),
    index().on(t.ownerId),
    index().on(t.handlerId),
    index().on(t.updatedAt),
    index().on(t.stageId, t.statusId),
  ],
);
export const projectEvents = pgTable(
  "project_events",
  {
    id: uuid("id").primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => usersTable.id),
    actor: text("actor").notNull(),
    revision: integer("revision").notNull(),
    oldStage: text("old_stage"),
    oldStatus: text("old_status"),
    stage: text("stage"),
    status: text("status"),
    kind: text("kind").notNull().default("Progress"),
    documentId: uuid("document_id"),
    note: text("note").notNull(),
    createdAt: stamp("created_at"),
  },
  (t) => [unique().on(t.projectId, t.revision)],
);

export const projectDocuments = pgTable("project_documents", {
  id: uuid("id").primaryKey(), projectId: uuid("project_id").notNull().references(()=>projects.id),
  name: text("name").notNull(), size: integer("size").notNull(), mime: text("mime").notNull(),
  uploader: text("uploader").notNull(), createdAt: stamp("created_at"),
}, t=>[index("project_documents_project").on(t.projectId)]);
