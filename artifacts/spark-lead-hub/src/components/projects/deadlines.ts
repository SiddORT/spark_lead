import { useSyncExternalStore } from "react";
import type { Project } from "@workspace/api-client-react";
import {
  projectDay,
  nextDay,
  urgency,
} from "../../../../../lib/api-zod/src/project-calendar";
export const suggestedFollowDate = (today: string) => nextDay(nextDay(today));
export {
  urgency,
  scheduleError,
} from "../../../../../lib/api-zod/src/project-calendar";

// All consumers share one calendar rollover, including an open form or drawer.
const listeners = new Set<() => void>();
let timer: number;
function syncDay() {
  window.clearTimeout(timer);
  const tomorrow = nextDay(projectDay());
  timer = window.setTimeout(
    syncDay,
    Math.max(1, Date.parse(`${tomorrow}T00:00:00+05:30`) - Date.now()),
  );
  listeners.forEach((notify) => notify());
}
function subscribe(notify: () => void) {
  if (!listeners.size) {
    syncDay();
    window.addEventListener("focus", syncDay);
    document.addEventListener("visibilitychange", syncDay);
  }
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      window.clearTimeout(timer);
      window.removeEventListener("focus", syncDay);
      document.removeEventListener("visibilitychange", syncDay);
    }
  };
}
export const useProjectDay = () => useSyncExternalStore(subscribe, projectDay);
export const labels = {
  plannedStart: "Planned start",
  target: "Target completion",
  followUp: "Follow-up",
};
export function deadlineLines(p: Project, today: string) {
  const d = p.delivery || {};
  if (!["Ongoing", "On Hold"].includes(d.lifecycle || "Ongoing")) return [];
  const dates =
    p.activeFollowDates ??
    p.reminders?.filter((r) => r.state === "Active").map((r) => r.date) ??
    [];
  const entries: [keyof typeof labels, string | undefined][] = [
    ["plannedStart", d.actualStart ? undefined : d.plannedStart],
    ["target", d.target],
    ...dates.map((day): ["followUp", string] => ["followUp", day]),
  ];
  const lines = new Map<
    string,
    {
      kind: keyof typeof labels;
      upcoming: boolean;
      day: string;
      count: number;
      label: string;
    }
  >();
  for (const [kind, day] of entries) {
    if (!day) continue;
    const label = urgency(day, today);
    const group = kind + ":" + (day < today ? "overdue" : label);
    const old = lines.get(group);
    if (old) old.count++;
    if (!old || old.day > day)
      lines.set(group, {
        kind,
        upcoming: label === "Upcoming",
        day,
        count: old?.count ?? 1,
        label: `${labels[kind]} · ${label}`,
      });
  }
  return [...lines.values()].sort((a, b) => a.day.localeCompare(b.day));
}
