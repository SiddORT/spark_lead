import { ExpandableText } from "../expandable-text";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Project, ProjectProgress } from "@workspace/api-client-react";
import { People } from "./details";
import { useDelivery, type Person } from "./data";
import { toast } from "sonner";
import { formatShortDate } from "@/lib/utils";
export function Schedule({
  p,
  value,
  set,
  rescheduling = false,
}: {
  p: Project;
  value: ProjectProgress;
  set: (v: ProjectProgress) => void;
  rescheduling?: boolean;
}) {
  const { request } = useDelivery(),
    change = (patch: Partial<ProjectProgress>) =>
      set({ ...value, ...patch, requestId: crypto.randomUUID() });
  const q = useQuery<Person[]>({
    queryKey: ["/api/projects/recipients", p.id, p.revision],
    queryFn: () => request(p.id + "/recipients"),
    enabled: !!value.followDate,
  });
  return (
    <>
      <div className="pj-grid">
        <label>
          Next follow-up
          <input
            className="field-input"
            type="date"
            value={value.followDate || ""}
            onChange={(e) =>
              change({
                followDate: e.target.value,
                ...(!rescheduling && !e.target.value
                  ? { assignedTo: undefined, followTime: undefined }
                  : {}),
              })
            }
          />
        </label>
        <label>
          Time (optional)
          <input
            type="time"
            disabled={!value.followDate}
            className="field-input"
            value={value.followTime || ""}
            onChange={(e) => change({ followTime: e.target.value })}
          />
        </label>
      </div>
      {value.followDate &&
        (q.isError ? (
          <p role="alert">Unable to load recipients</p>
        ) : (
          <People
            label="Follow-up assigned to"
            choices={q.data || []}
            value={value.assignedTo || ""}
            change={(assignedTo) => change({ assignedTo })}
          />
        ))}
    </>
  );
}
export function Reminders({
  p,
  reminderId,
}: {
  p: Project;
  reminderId?: string;
}) {
  const { request, refresh, can } = useDelivery(),
    [form, set] = useState<ProjectProgress>(),
    [busy, wait] = useState(false),
    [id, select] = useState("");
  async function act(rid: string, action: string) {
    if (action === "Cancelled" && !confirm("Cancel this project follow-up?"))
      return;
    wait(true);
    try {
      await request(`${p.id}/reminders/${rid}`, "POST", {
        action,
        revision: form?.revision ?? p.revision,
        requestId: crypto.randomUUID(),
        date: form?.followDate,
        time: form?.followTime || "",
        assignee: form?.assignedTo,
      });
      if (rid === reminderId) markHandled(true);
      set(undefined);
      select("");
      toast.success("Follow-up " + action.toLowerCase());
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await refresh();
      wait(false);
    }
  }
  const [handled, markHandled] = useState(false);
  return (
    <>
      {reminderId &&
        !handled &&
        !p.reminders?.some(
          (r) => r.id === reminderId && r.state === "Active",
        ) && (
          <p role="status" tabIndex={-1} data-selected-reminder="true">
            This follow-up is no longer active or available.
          </p>
        )}
      {p.reminders
        ?.filter((r) => r.state === "Active")
        .map((r) => (
          <fieldset
            disabled={busy}
            className="pj-box pj-stack"
            key={r.id}
            data-selected-reminder={r.id === reminderId ? true : undefined}
            tabIndex={r.id === reminderId ? -1 : undefined}
            aria-label={`Follow-up ${formatShortDate(r.date)} ${r.time}`}
          >
            <strong>
              Follow-up · {formatShortDate(r.date)} {r.time} · {r.name}
            </strong>
            {r.note && <ExpandableText text={r.note} />}
            {can("manage_followups") &&
              (form && id === r.id ? (
                <>
                  <Schedule p={p} value={form} set={set} rescheduling />
                  <button
                    className="btn btn-primary"
                    disabled={!form.followDate || !form.assignedTo}
                    onClick={() => act(r.id, "Rescheduled")}
                  >
                    Save schedule
                  </button>
                  <button className="pj-link" onClick={() => set(undefined)}>
                    Discard
                  </button>
                </>
              ) : (
                <div className="pj-row flex-wrap">
                  <button
                    className="btn btn-secondary"
                    onClick={() => act(r.id, "Completed")}
                  >
                    Complete
                  </button>
                  <button
                    className="pj-link"
                    onClick={() => {
                      select(r.id);
                      set({
                        revision: p.revision,
                        followDate: r.date,
                        followTime: r.time,
                        assignedTo: r.assignee,
                        stageId: p.stageId,
                        statusId: p.statusId,
                        note: "",
                        requestId: crypto.randomUUID(),
                      });
                    }}
                  >
                    Reschedule
                  </button>
                  <button
                    className="pj-link"
                    onClick={() => act(r.id, "Cancelled")}
                  >
                    Cancel follow-up
                  </button>
                </div>
              ))}
          </fieldset>
        ))}
    </>
  );
}
