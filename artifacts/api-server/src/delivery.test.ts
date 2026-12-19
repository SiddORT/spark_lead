// Run via the workspace scripts tsx runner. Pure validation only; no writes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dateOnly, validateDates, terminal, revision } from "./lib/delivery";
import { schedule } from "./lib/project-reminders";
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
    date: "2026-12-19",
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
