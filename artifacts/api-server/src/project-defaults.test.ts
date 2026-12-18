// Development only: all writes target transaction-local temporary tables.
// pnpm --filter @workspace/scripts exec tsx ../artifacts/api-server/src/project-defaults.test.ts
import { test, after } from "node:test";
import assert from "node:assert/strict";
import {
  db,
  pool,
  projectStages,
  projectStatuses,
  projects,
  leadsTable,
  pipelineStatusesTable,
} from "@workspace/db";
import { sql, eq } from "drizzle-orm";
import { convert, type Tx } from "./lib/conversion";
import { defaults, initializePipeline } from "./lib/project-defaults";

if (
  process.env.NODE_ENV === "production" ||
  process.env.REPLIT_DEPLOYMENT === "1"
)
  throw Error("Development only");
after(async () => {
  await pool.end();
});
const isolated = (run: (tx: Tx) => Promise<void>) =>
  db.transaction(async (tx) => {
    for (const table of [
      "project_events",
      "projects",
      "project_stages",
      "project_statuses",
      "leads",
      "pipeline_statuses",
      "audit_log",
      "lead_activities",
      "lead_companies",
    ]) {
      await tx.execute(
        sql`create temporary table ${sql.identifier(table)} (like public.${sql.identifier(table)} including defaults including indexes) on commit drop`,
      );
    }
    await run(tx);
  });
test("exact stage counts and semantic closure order", () => {
  assert.deepEqual(
    defaults.map((s) => s[3].length),
    [4, 5, 5, 5, 4],
  );
  assert.deepEqual(
    defaults[4][3].map((s) => s[0]),
    ["Closure Pending", "Completed Successfully", "Terminated", "Cancelled"],
  );
});
test("custom pipeline is respected", () =>
  isolated(async (tx) => {
    const [custom] = await tx
      .insert(projectStages)
      .values({ name: "Custom", color: "#333333", position: 1 })
      .returning();
    assert.equal((await initializePipeline(tx, true)).assigned, 0);
    assert.deepEqual(await tx.select().from(projectStages), [custom]);
  }));
test("repeatable rehearsal: initial assignment, preserved history, rename, defaults and removal", () =>
  isolated(async (tx) => {
    const stageId = crypto.randomUUID();
    const [win] = await tx
      .insert(pipelineStatusesTable)
      .values({
        stageId,
        displayName: "Project Initiated",
        name: "Project Initiated",
        isWon: true,
        color: "#333333",
        sortOrder: 1,
      })
      .returning();
    const lead = async (name: string) =>
      (
        await tx
          .insert(leadsTable)
          .values({
            leadName: name,
            pipelineStatusId: win.id,
            pipelineStageId: stageId,
            finalValue: "0",
          })
          .returning()
      )[0];
    const legacy = await lead("historic");
    const progressed = await lead("progress");
    assert.equal(await convert(tx), 2);
    assert.equal(await convert(tx), 0);
    await tx
      .update(projects)
      .set({ revision: 1 })
      .where(eq(projects.leadId, progressed.id));
    const before = await tx.select().from(projects);
    assert.equal((await initializePipeline(tx, true)).assigned, 1);
    const steps = await tx
      .select()
      .from(projectStatuses)
      .orderBy(projectStatuses.position);
    assert.equal(steps.length, 23);
    assert.equal(steps.filter((s) => s.initial).length, 1);
    const initial = steps.find((s) => s.initial)!;
    assert.equal(initial.name, "Project Initiated");
    const next = steps.find((s) => s.name === "Client Review")!;
    const project = async (id: string) =>
      (await tx.select().from(projects).where(eq(projects.leadId, id)))[0];
    const original = await project(legacy.id);
    assert.equal(original.statusId, initial.id);
    assert.deepEqual(
      await project(progressed.id),
      before.find((p) => p.leadId === progressed.id),
    );
    assert.deepEqual(
      original.snapshot,
      before.find((p) => p.leadId === legacy.id)?.snapshot,
    );
    assert.equal(
      (original.snapshot as { closedAt: string | null }).closedAt,
      null,
    );
    assert.equal((original.snapshot as { finalValue: string }).finalValue, "0");
    await tx
      .update(projectStatuses)
      .set({ initial: false })
      .where(eq(projectStatuses.id, initial.id));
    await tx
      .update(projectStatuses)
      .set({ initial: true, name: "Renamed" })
      .where(eq(projectStatuses.id, next.id));
    const fresh = await lead("fresh");
    assert.equal(await convert(tx), 1);
    assert.equal((await project(fresh.id)).statusId, next.id);
    assert.deepEqual(await project(legacy.id), original);
    assert.equal((await initializePipeline(tx, true)).assigned, 0);
    assert.deepEqual(
      (
        await tx.select().from(leadsTable).where(eq(leadsTable.id, legacy.id))
      )[0],
      legacy,
    );
    // Simulate intentional removal in the temporary catalog, never in the workspace tables.
    await tx.execute(sql`delete from pg_temp.project_statuses`);
    await tx.execute(sql`delete from pg_temp.project_stages`);
    await initializePipeline(tx, true);
    assert.equal((await tx.select().from(projectStages)).length, 0);
  }));
