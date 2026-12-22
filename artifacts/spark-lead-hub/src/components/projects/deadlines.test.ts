import test from "node:test";
import assert from "node:assert/strict";
import type { Project } from "@workspace/api-client-react";
import { suggestedFollowDate, deadlineLines } from "./deadlines";

test("Project composer suggests two calendar days beyond the current IST date", () => {
  for (const [today, expected] of [
    ["2026-12-22", "2026-12-24"],
    ["2026-12-30", "2027-01-01"],
    ["2026-12-31", "2027-01-02"],
    ["2028-02-27", "2028-02-29"],
    ["2028-02-28", "2028-03-01"],
    ["2027-02-27", "2027-03-01"],
  ])
    assert.equal(suggestedFollowDate(today), expected);
});

test("hold retains overdue obligations; suggestions do not enter deadline totals", () => {
  const today = "2026-12-22";
  const p = {
    delivery: {
      lifecycle: "On Hold",
      plannedStart: "2026-12-20",
      target: today,
    },
    activeFollowDates: ["2026-12-19", "2026-12-21", "2026-12-23"],
  } as Project;
  suggestedFollowDate(today);
  const lines = deadlineLines(p, today);
  assert.deepEqual(
    lines.map((x) => [x.label, x.count]),
    [
      ["Follow-up · 3 days overdue", 2],
      ["Planned start · 2 days overdue", 1],
      ["Target completion · Due today", 1],
      ["Follow-up · Due tomorrow", 1],
    ],
  );
  assert.deepEqual(
    deadlineLines(
      { ...p, delivery: { ...p.delivery, lifecycle: "Completed" } },
      today,
    ),
    [],
  );
});
