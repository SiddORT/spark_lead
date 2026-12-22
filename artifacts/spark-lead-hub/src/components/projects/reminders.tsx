import { scheduleError, urgency, useProjectDay } from "./deadlines";
import { ExpandableText } from "../expandable-text";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  Project,
  ProjectProgress,
  ProjectEvent,
} from "@workspace/api-client-react";
import { NoteDate, NoteAuthor } from "../drawer-presentation";
import { formatFullDate } from "@/lib/utils";
import { X } from "lucide-react";
import { UpdateChoice } from "./update-choice";
import { People } from "./details";
import { useDelivery, type Person } from "./data";
import { toast } from "sonner";
import { formatShortDate } from "@/lib/utils";
export function Schedule({
  p,
  value,
  set,
  rescheduling = false,
  busy,
  invalid,
  setInvalid,
}: {
  p: Project;
  value: ProjectProgress;
  set: (v: ProjectProgress) => void;
  rescheduling?: boolean;
  busy?: boolean;
  invalid: boolean;
  setInvalid: (v: boolean) => void;
}) {
  const today = useProjectDay();
  const issue = invalid
    ? "Enter a valid calendar date."
    : value.followDate
      ? scheduleError(value.followDate, today)
      : rescheduling
        ? "Select a follow-up date."
        : "";
  const { request } = useDelivery(),
    change = (patch: Partial<ProjectProgress>) =>
      set({ ...value, ...patch, requestId: crypto.randomUUID() });
  const q = useQuery<Person[]>({
    queryKey: ["/api/projects/recipients", p.id, p.revision],
    queryFn: () => request(p.id + "/recipients"),
    enabled: !!value.followDate,
  });
  const props = {
    "aria-label": "Next follow-up (IST)",
    min: today,
    required: rescheduling,
    "aria-invalid": !!issue,
    onInput: (e: React.FormEvent<HTMLInputElement>) =>
      setInvalid(e.currentTarget.validity.badInput),
    value: value.followDate || "",
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      change({
        followDate: e.target.value || undefined,
        ...(!rescheduling && !e.target.value && !e.target.validity.badInput
          ? { assignedTo: undefined, followTime: undefined }
          : {}),
      }),
  };
  const alert = issue && (
    <span className="pj-urgency" data-late="true" role="alert">
      {issue}
    </span>
  );
  if (!rescheduling)
    return (
      <>
        <NoteDate
          {...props}
          day={
            value.followDate && !issue
              ? formatFullDate(value.followDate)
              : undefined
          }
        >
          {(value.followDate || invalid) && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Clear follow-up date"
              title="Clear follow-up date"
              onClick={() => {
                setInvalid(false);
                change({
                  followDate: undefined,
                  assignedTo: undefined,
                  followTime: undefined,
                });
              }}
            >
              <X size={14} />
            </button>
          )}
        </NoteDate>
        {alert}
        {value.followDate &&
          (q.isError ? (
            <span role="alert">Unable to load recipients</span>
          ) : (
            <UpdateChoice
              label="Follow-up assigned to"
              value={value.assignedTo}
              options={q.data || []}
              disabled={busy || q.isLoading}
              placeholder={q.isLoading ? "Loading…" : "Assign to… *"}
              change={(assignedTo) => change({ assignedTo })}
            />
          ))}
      </>
    );
  const dateField = (
    <>
      <input {...props} type="date" className="field-input" />
      {alert}
    </>
  );
  return (
    <>
      <div className="pj-grid">
        <label>
          Next follow-up * · IST
          {dateField}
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
            label="Follow-up assigned to *"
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
  search,
  history,
}: {
  history?: ProjectEvent[];
  p: Project;
  reminderId?: string;
  search: string;
}) {
  const today = useProjectDay();
  const [invalid, setInvalid] = useState(false);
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
        ?.filter(
          (r) =>
            r.state === "Active" &&
            [r.name, r.note, r.date, r.time]
              .join(" ")
              .toLowerCase()
              .includes(search.trim().toLowerCase()),
        )
        .reverse()
        .map((r) => {
          const scheduled = history?.find((e) => e.id === r.id);
          return (
            <fieldset
              disabled={busy}
              className={`note-item pj-stack pj-reminder`}
              key={r.id}
              data-selected-reminder={r.id === reminderId ? true : undefined}
              tabIndex={r.id === reminderId ? -1 : undefined}
              aria-label={`Follow-up ${formatShortDate(r.date)} ${r.time}`}
            >
              {scheduled && (
                <div className="note-header">
                  <NoteAuthor
                    name={scheduled.actor}
                    stamp={
                      new Date(scheduled.createdAt).toLocaleString("en-US", {
                        timeZone: "Asia/Kolkata",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      }) + " IST"
                    }
                  />
                </div>
              )}
              <div className="note-time">
                Follow-up · {formatShortDate(r.date)} {r.time} · {r.name}
              </div>
              <span className="pj-urgency" data-late={r.date < today}>
                {urgency(r.date, today)}
              </span>
              {r.note && (
                <ExpandableText className="note-content" text={r.note} />
              )}
              {can("manage_followups") &&
                (form && id === r.id ? (
                  <>
                    <Schedule
                      p={p}
                      value={form}
                      set={set}
                      invalid={invalid}
                      setInvalid={setInvalid}
                      rescheduling
                    />
                    <button
                      className="btn btn-primary"
                      disabled={
                        invalid ||
                        !form.followDate ||
                        !!scheduleError(form.followDate, today) ||
                        !form.assignedTo
                      }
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
                      className="btn btn-secondary btn-sm"
                      onClick={() => act(r.id, "Completed")}
                    >
                      Complete
                    </button>
                    <button
                      className="pj-link"
                      onClick={() => {
                        setInvalid(false);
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
          );
        })}
    </>
  );
}
