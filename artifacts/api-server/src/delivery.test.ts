import {
  projectDay,
  nextDay,
  urgency,
  scheduleError,
} from "../../../lib/api-zod/src/project-calendar";
// Run via the workspace scripts tsx runner. Pure validation only; no writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dateOnly, validateDates, terminal, revision } from "./lib/delivery";
import { schedule, remindersFor } from "./lib/project-reminders";
import type { Tx } from "./lib/conversion";
import type { Project } from "@workspace/api-zod";
import { randomUUID } from "node:crypto";

test("actual and planned chronology are independent", () => {
  assert.equal(dateOnly("2028-02-29"), "2028-02-29");
  for (const value of [
    "2026-02-29",
    "2026-02-31",
    "2026-13-05",
    "2026-12-19T01:00:00Z",
    null,
  ])
    assert.throws(() => dateOnly(value));
  validateDates({});
  validateDates({
    plannedStart: "2026-12-31",
    actualStart: "2026-12-02",
    completion: "2026-12-02",
  });
  assert.throws(() =>
    validateDates({ plannedStart: "2026-12-02", target: "2026-12-01" }),
  );
  assert.throws(() =>
    validateDates({ actualStart: "2026-12-02", completion: "2026-12-01" }),
  );
});
test("hold is not terminal; terminal classes use stable identifiers", () => {
  for (const s of ["Completed", "Terminated", "Cancelled"])
    assert.equal(terminal(s), true);
  for (const s of ["Ongoing", "On Hold", "Completed Successfully"])
    assert.equal(terminal(s), false);
});
test("stale saves fail even when individually valid", () => {
  const p = { revision: 7 } as Project;
  const requestId = randomUUID();
  revision(p, { revision: 7, requestId });
  assert.throws(() => revision(p, { revision: 6, requestId }), /changed/);
});
test("only one active reminder per recipient and time", () => {
  const r = {
    id: randomUUID(),
    date: projectDay(),
    time: "15:30",
    assignee: randomUUID(),
    state: "Active",
    note: "",
    name: "Test",
  };
  const other = { ...r, id: randomUUID() };
  assert.throws(() => schedule([r], other), /already/);
  assert.throws(() => schedule([], { ...r, time: "24:00" }));
  schedule([r], { ...other, assignee: randomUUID() });
  schedule([r], { ...other, time: "" });
  schedule([{ ...r, state: "Completed" }], other);
});

import { legacyContext, due } from "./lib/project-reminders";
test("legacy follow-up resolution rejects missing, conflicting and ambiguous history", () => {
  const r = {
    id: randomUUID(),
    date: "2026-12-19",
    time: "15:30",
    assignee: randomUUID(),
    state: "Completed",
    note: "Original note",
    name: "Test",
  };
  const resolve = (items: (typeof r)[]) =>
    legacyContext(items, "Follow-up completed", due(r));
  assert.equal(resolve([r])?.note, r.note);
  assert.equal(resolve([]), undefined);
  assert.equal(resolve([{ ...r, state: "Cancelled" }]), undefined);
  assert.equal(resolve([{ ...r, time: "13:40" }]), undefined);
  assert.equal(resolve([r, { ...r, id: randomUUID() }]), undefined);
});

test("IST midnight, month, year and leap day boundaries", () => {
  for (const [day, next] of [
    ["2026-12-31", "2027-01-01"],
    ["2028-02-28", "2028-02-29"],
    ["2028-02-29", "2028-03-01"],
    ["2027-02-28", "2027-03-01"],
  ]) {
    assert.equal(projectDay(new Date(day + "T18:29:59.999Z")), day);
    assert.equal(projectDay(new Date(day + "T18:30:00Z")), next);
    assert.equal(nextDay(day), next);
    assert.equal(urgency(next, day), "Due tomorrow");
    assert.equal(urgency(day, day), "Due today");
    assert.equal(urgency(day, next), "1 day overdue");
    assert.match(scheduleError(day, next), /earlier/);
    assert.equal(scheduleError(day, day), "");
  }
});
test("inactive obligations, missing dates and elapsed wording", () => {
  const t = "2026-12-19";
  assert.equal(urgency(undefined, t), "Not set");
  assert.equal(urgency("2026-12-04", t), "15 days overdue");
  assert.equal(urgency("2026-12-29", t), "Upcoming");
  assert.equal(urgency(t, t, "Completed"), "Resolved");
  assert.equal(urgency(t, t, "Cancelled"), "Cancelled");
  assert.match(scheduleError("2027-02-29", t), /valid/);
});

test("only a new schedule must meet the IST lower bound", () => {
  const past = {
    id: randomUUID(),
    assignee: randomUUID(),
    date: "2001-01-01",
    time: "",
    state: "Active",
    note: "archived context",
    name: "Reader",
  };
  assert.throws(() => schedule([], past), /earlier than today/);
  assert.throws(
    () => schedule([past], { ...past, date: "2001-01-02" }),
    /earlier than today/,
  );
  schedule([past], { ...past, date: projectDay() });
  schedule([past], { ...past, id: randomUUID(), date: nextDay(projectDay()) });
  assert.equal(past.date, "2001-01-01");
});

test("new reminders use only the eligible authenticated creator, even with a legacy recipient", async () => {
  const user = { userId: randomUUID(), role: "admin", email: "" };
  const other = randomUUID();
  const project = { id: randomUUID(), reminders: [] } as unknown as Project;
  const body = {
    requestId: randomUUID(), revision: 0, stageId: null, statusId: null,
    note: "Check delivery", followDate: nextDay(projectDay()), assignedTo: other,
  };
  // Exercise the existing recipient intersection without changing real users or permissions.
  const txFor = (active: boolean) => {
    const rows = [
      [{ owner_id: other, handler_id: null }],
      [{ user_id: user.userId }],
      [{ id: other, name: "Owner" }, ...(active ? [{ id: user.userId, name: "Creator" }] : [])],
    ];
    return { execute: async () => ({ rows: rows.shift() }) } as unknown as Tx;
  };
  await assert.rejects(remindersFor(txFor(false), user, project, body), /not eligible/);
  assert.equal(project.reminders?.length, 0);
  const saved = await remindersFor(txFor(true), user, project, body);
  assert.equal(saved.reminders[0].assignee, user.userId);
  assert.equal(saved.reminders[0].name, "Creator");
  const snapshot = structuredClone(saved.reminders);
  const cleared = await remindersFor(txFor(true), user, project, {
    ...body, assignedTo: undefined, followDate: undefined,
  });
  assert.deepEqual(cleared.reminders, snapshot);
  await assert.rejects(remindersFor(txFor(true), user, project, body, "Completed"), /Terminal/);
});
