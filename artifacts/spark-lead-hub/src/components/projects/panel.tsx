import { failureMessage } from "@/lib/feedback";
import { ExpandableText } from "../expandable-text";
import { Files, TimelineFile } from "./files";
import { UpdateChoice } from "./update-choice";
import { Folder, Send } from "lucide-react";
import { useProjectDay, scheduleError, suggestedFollowDate } from "./deadlines";
import { Schedule, Reminders } from "./reminders";
import { useState, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type Project,
  type ProjectStep,
  useGetProject,
  useSubmitProgress,
  getGetProjectsQueryKey,
  getGetProjectHistoryQueryKey,
  getGetProjectQueryKey,
  useGetProjectHistory,
} from "@workspace/api-client-react";
import * as Dialog from "@radix-ui/react-dialog";
import { PipelineProgressBar } from "../stage-status-select";
import {
  DrawerBackdrop,
  DrawerClose,
  DrawerTab,
  StageBadge,
  NoteComposer,
  NoteAuthor,
  ActivityEntry,
  ActivityNote,
  HistorySearch,
} from "../drawer-presentation";
import { FileText, MessageSquare } from "lucide-react";
import { useAuth } from "../auth-provider";
import { History, ExternalLink } from "lucide-react";
import { Details, isTerminal } from "./details";
import { toast } from "sonner";
export const date = (v?: string | null, short = false) =>
  v
    ? new Date(v).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: short ? undefined : "short",
      })
    : "Not recorded";
export const money = (v: string | null) =>
  v == null
    ? "Not recorded"
    : Number.isFinite(Number(v))
      ? "₹" + Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })
      : v;
type Context = { p: Project; steps: ProjectStep[] };
export function Labels({ p, steps }: Context) {
  return (
    <div className="pj-labels">
      {[p.stageId, p.statusId].map((id, i) => {
        const s = steps.find((t) => t.id === id);
        return (
          <span
            className="pj-chip"
            key={i}
            title={i ? "Project status" : "Project stage"}
          >
            <i style={{ background: s?.color }} />
            {s?.name || (i ? "No status" : "Unassigned")}
          </span>
        );
      })}
    </div>
  );
}
function Fields({ items }: { items: Record<string, string | null> }) {
  return (
    <dl className="lead-read-fields">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <dt className="field-label">{k}</dt>
          <dd>
            {v && (k === "Description" || k === "Closure note") ? (
              <ExpandableText text={v} />
            ) : (
              v || "—"
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
function Conversion({ p }: { p: Project }) {
  const s = p.snapshot;
  return (
    <Fields
      items={{
        "Originating lead": s.name,
        "Original lead owner": s.owner,
        "Original deal handler": s.handler,
        Outcome: "Closed – Won",
        "Closed by": s.closedBy || "Not recorded",
        "Lead closed": date(s.closedAt),
        "Converted to project": date(p.createdAt),
        "Final closed value": money(s.finalValue),
        "Closure note": s.closureNote,
        "Initial stage": s.initialStage || "Unassigned",
        "Initial status": s.initialStatus || "Unassigned",
      }}
    />
  );
}
function Progress({ p, steps }: Context) {
  const stages = steps.filter((t) => !t.stageId);
  useEffect(() => {
    function reveal() {
      document
        .querySelector(".pj-panel .pb-step.current")
        ?.scrollIntoView({ block: "nearest", inline: "center" });
    }
    reveal();
    window.addEventListener("resize", reveal);
    return () => window.removeEventListener("resize", reveal);
  }, [p.stageId, stages.length]);
  if (!stages.length)
    return (
      <div className="pipeline-bar">
        Unassigned · No project stages configured
      </div>
    );
  return (
    <PipelineProgressBar
      stages={stages.map((stage, i) => ({
        ...stage,
        displayName: stage.name,
        sortOrder: i,
        isActive: true,
        statuses: steps
          .filter((t) => t.stageId === stage.id)
          .map((t) => ({ id: t.id, displayName: t.name })),
      }))}
      visited={p.visitedStageIds ?? []}
      currentStageId={p.stageId}
      currentStatusId={p.statusId}
    />
  );
}
export function ProjectPanel({
  id,
  suspended,
  reminderId,
  steps,
  close,
  viewLead,
}: {
  id: string;
  suspended: boolean;
  reminderId?: string;
  steps: ProjectStep[];
  close: () => void;
  viewLead: (id: string) => void;
}) {
  const {
    data: cached,
    isError,
    error: loadError,
    isFetching,
  } = useGetProject(id, {
    query: {
      queryKey: getGetProjectQueryKey(id),
      staleTime: 0,
      gcTime: 0,
      retry: false,
    },
  });
  const p = isError ? undefined : cached;
  const { hasPermission } = useAuth();
  const dateReminder = reminderId === "plannedStart" || reminderId === "target";
  const [tab, set] = useState(() => {
    if (reminderId) return dateReminder ? 0 : 1;
    const target = new URLSearchParams(window.location.search);
    const tab = target.get("project") === id ? target.get("tab") : null;
    return tab === "details"
      ? 0
      : tab === "timeline"
        ? 2
        : tab === "documents"
          ? 3
          : 1;
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  const source = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  const cache = useQueryClient();
  useEffect(() => {
    if (
      ![403, 404].includes(
        (loadError as { status?: number } | null)?.status ?? 0,
      )
    )
      return;
    setDraft(null);
    cache.removeQueries({
      predicate: (q) =>
        String(q.queryKey[0]).startsWith(`/api/projects/${id}`) ||
        (q.queryKey[0] === "/api/projects/recipients" && q.queryKey[1] === id),
    });
    void cache.invalidateQueries({ queryKey: getGetProjectsQueryKey() });
    void cache.invalidateQueries({ queryKey: ["/api/projects/reminders"] });
    toast.error("This project is no longer available.");
    close();
  }, [loadError, id, cache]);
  const s = p?.snapshot;
  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell");
    if (!shell) return;
    const previous = shell.inert;
    shell.inert = true;
    return () => {
      shell.inert = previous;
    };
  }, []);
  useEffect(() => {
    document.querySelector(".pj-body")?.scrollTo(0, 0);
  }, [tab]);
  const visibleTabs = [0, 1];
  if (hasPermission("projects", "timeline")) visibleTabs.push(2);
  if (
    ["view_files", "upload_files", "delete_files"].some((a) =>
      hasPermission("projects", a),
    )
  )
    visibleTabs.push(3);
  const allowedTab = visibleTabs.includes(tab);
  useEffect(() => {
    if (!allowedTab) set(0);
  }, [allowedTab]);
  const focused = useRef(false);
  useEffect(() => {
    if (
      !reminderId ||
      !p ||
      tab !== (dateReminder ? 0 : 1) ||
      suspended ||
      focused.current ||
      isFetching
    )
      return;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        ".pj-panel [data-selected-reminder]",
      );
      if (!target) return;
      focused.current = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [p, reminderId, tab, suspended, isFetching]);
  if (suspended) return null;
  return (
    <Dialog.Root open onOpenChange={(o) => !o && close()}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <DrawerBackdrop />
        </Dialog.Overlay>
        <Dialog.Content
          aria-describedby={undefined}
          className="lead-sheet pj-panel"
          onEscapeKeyDown={(event) => {
            const dialog = document.querySelector<HTMLDialogElement>(
              ".pj-panel dialog.doc-preview[open]",
            );
            if (dialog) {
              event.preventDefault();
              dialog.close();
            }
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            if (returning.current && source.current) {
              event.preventDefault();
              source.current.focus();
            }
            returning.current = false;
          }}
        >
          <div className="sheet-topbar">
            <div className="sheet-lead-identity">
              <Dialog.Title
                className="sheet-lead-name"
                title={p?.delivery?.name || s?.name}
              >
                {p?.delivery?.name || s?.name || "Project details"}
              </Dialog.Title>
              {p && s && (
                <div className="sheet-lead-meta">
                  {[p.stageId, p.statusId].map((id, i) => {
                    const step = steps.find((t) => t.id === id);
                    return (
                      <StageBadge key={i} status={!!i} color={step?.color}>
                        {step?.name || (i ? "No status" : "Unassigned")}
                      </StageBadge>
                    );
                  })}
                  <span className="sheet-badge sheet-badge-type">
                    {p.delivery?.lifecycle || "Ongoing"}
                  </span>
                  <span className="sheet-value-chip">
                    {s.finalValue ? money(s.finalValue) : "Value: Not recorded"}
                  </span>
                  {p.canViewLead && hasPermission("leads", "read") && (
                    <button
                      className="pj-link"
                      ref={source}
                      onClick={() => {
                        returning.current = true;
                        viewLead(p.leadId);
                      }}
                    >
                      View Original Lead <ExternalLink size={13} />
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="sheet-topbar-actions">
              <DrawerClose close={close} />
            </div>
          </div>
          {isError ? (
            <p role="alert" className="pj-box">
              Unable to load this project.
            </p>
          ) : !p || !s ? (
            "Loading…"
          ) : (
            <>
              <Progress p={p} steps={steps} />
              <div
                role="tablist"
                aria-label="Project details"
                className="sheet-tabs"
              >
                {["Details", "Project Update", "Timeline", "Documents"].map(
                  (label, i) => {
                    const pos = visibleTabs.indexOf(i);
                    if (pos < 0) return null;
                    const Icon = [FileText, MessageSquare, History, Folder][i];
                    return (
                      <DrawerTab
                        active={tab === i}
                        key={label}
                        role="tab"
                        aria-selected={tab === i}
                        id={`project-tab-${i}`}
                        aria-controls="project-content"
                        tabIndex={tab === i ? 0 : -1}
                        onKeyDown={(e) => {
                          const next = (
                            {
                              ArrowRight:
                                visibleTabs[(pos + 1) % visibleTabs.length],
                              ArrowLeft:
                                visibleTabs[
                                  (pos + visibleTabs.length - 1) %
                                    visibleTabs.length
                                ],
                              Home: 0,
                              End: visibleTabs[visibleTabs.length - 1],
                            } as Record<string, number>
                          )[e.key];
                          if (next === undefined) return;
                          e.preventDefault();
                          set(next);
                          document
                            .getElementById(`project-tab-${next}`)
                            ?.focus();
                        }}
                        onClick={() => set(i)}
                      >
                        <Icon size={13} />
                        {label}
                      </DrawerTab>
                    );
                  },
                )}
              </div>
              <div
                className="sheet-body pj-body"
                id="project-content"
                role="tabpanel"
                tabIndex={0}
                aria-labelledby={`project-tab-${tab}`}
              >
                {tab === 0 && (
                  <div className="details-section">
                    <Details
                      reminderId={dateReminder ? reminderId : undefined}
                      p={p}
                      steps={steps}
                      Fields={Fields}
                      money={money}
                      date={date}
                    />
                    <section>
                      <h3 className="details-section-label">Lead conversion</h3>
                      <Conversion p={p} />
                    </section>
                  </div>
                )}
                <div hidden={tab !== 1}>
                  <Update
                    p={p}
                    steps={steps}
                    active={tab === 1}
                    reminderId={dateReminder ? undefined : reminderId}
                    draft={draft}
                    set={setDraft}
                  />
                </div>
                {tab === 2 &&
                  (hasPermission("projects", "timeline") ? (
                    <Events p={p} timeline />
                  ) : (
                    <p>Timeline access is restricted.</p>
                  ))}
                {allowedTab && tab === 3 && <Files p={p} steps={steps} />}
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
type Draft = import("@workspace/api-client-react").ProjectProgress;
function Update({
  p,
  steps,
  active,
  reminderId,
  draft,
  set,
}: Context & {
  active: boolean;
  reminderId?: string;
  draft: Draft | null;
  set: (v: Draft | null) => void;
}) {
  const { hasPermission } = useAuth(),
    cache = useQueryClient(),
    save = useSubmitProgress();
  const today = useProjectDay();
  const maySchedule = hasPermission("projects", "manage_followups");
  const fresh = () => ({
    stageId: p.stageId,
    statusId: p.statusId,
    note: "",
    revision: p.revision,
    requestId: crypto.randomUUID(),
  });
  // A date-only submission can be made before the first field edit.
  const [defaultRequestId, renewRequestId] = useState(() => crypto.randomUUID());
  const d: Draft = draft ?? {
    stageId: p.stageId,
    statusId: p.statusId,
    revision: p.revision,
    note: "",
    requestId: defaultRequestId,
    followDate:
      maySchedule && !isTerminal(p.delivery?.lifecycle)
        ? suggestedFollowDate(today)
        : undefined,
  };
  const submitting = useRef(false);
  const [invalidDate, setInvalidDate] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    fail("");
  }, [d.requestId]);
  const [search, type] = useState("");
  const stale = d.revision !== p.revision;
  function submit() {
    if (submitting.current || stale) return;
    if (scheduling && d.followDate) {
      const issue = scheduleError(d.followDate);
      if (issue) return fail(issue);
    }
    submitting.current = true;
    save.mutate(
      {
        id: p.id,
        data:
          !scheduling || !d.followDate
            ? {
                ...d,
                followDate: undefined,
                followTime: undefined,
                assignedTo: undefined,
              }
            : d,
      },
      {
        onSettled: () => {
          submitting.current = false;
        },
        onSuccess: (next) => {
          cache.setQueryData(getGetProjectQueryKey(p.id), next);
          cache.invalidateQueries({ queryKey: getGetProjectsQueryKey() });
          cache.invalidateQueries({
            queryKey: getGetProjectHistoryQueryKey(p.id),
          });
          cache.invalidateQueries({ queryKey: ["/api/projects/reminders"] });
          setInvalidDate(false);
          renewRequestId(crypto.randomUUID());
          set(null);
          fail("");
          toast.success("Project updated");
        },
        onError: (e: any) => {
          fail(failureMessage(e, "update this project"));
          cache.invalidateQueries({ queryKey: getGetProjectQueryKey(p.id) });
        },
      },
    );
  }
  const locked = isTerminal(p.delivery?.lifecycle);
  const next = steps.find((x) => x.id === d.statusId)?.lifecycle || "Ongoing";
  const can = (a: string) => hasPermission("projects", a);
  const lifecycleAction = (state: string) =>
    (
      ({
        Completed: "complete",
        Cancelled: "cancel",
        Terminated: "terminate",
      }) as Record<string, string>
    )[state];
  const needed = lifecycleAction(next);
  const scheduling = maySchedule && !needed;
  const changed =
    d.stageId !== p.stageId || d.statusId !== p.statusId || !!d.note.trim();
  const stages = steps.filter((s) => !s.stageId),
    statuses = steps.filter((s) => s.stageId && s.stageId === d.stageId);
  return (
    <div className="notes-tab">
      {locked && !d.reopen && (
        <section className="pj-box pj-stack">
          This project is {p.delivery?.lifecycle}.{" "}
          {can("reopen") && can("update") && (
            <button
              className="btn btn-secondary"
              onClick={() =>
                set({ ...fresh(), reopen: true, stageId: null, statusId: null })
              }
            >
              Reopen project
            </button>
          )}
        </section>
      )}
      {(can("update") || can("manage_followups")) && (!locked || d.reopen) && (
        <fieldset className="pj-stack pj-composer" disabled={save.isPending}>
          {can("update") && (
            <div className="details-row">
              {[stages, statuses].map((options, i) => {
                const label = i ? "Project Status" : "Project Stage";
                return (
                  <div key={label}>
                    <span className="field-label">{label}</span>
                    <UpdateChoice
                      label={label}
                      value={i ? d.statusId : d.stageId}
                      disabled={save.isPending || !options.length}
                      options={[
                        {
                          id: "",
                          name: "Unassigned",
                          disabled: !i && !!p.stageId,
                        },
                        ...options
                          .filter((t) => {
                            const action = lifecycleAction(
                              t.lifecycle || "Ongoing",
                            );
                            return (
                              !i ||
                              !action ||
                              can(action) ||
                              t.id === p.statusId
                            );
                          })
                          .map((t) => ({
                            ...t,
                            disabled:
                              !!d.reopen && !!i && t.lifecycle !== "Ongoing",
                          })),
                      ]}
                      change={(id) =>
                        set({
                          ...d,
                          reason: d.reopen ? d.reason : undefined,
                          completion: undefined,
                          requestId: crypto.randomUUID(),
                          ...(i
                            ? { statusId: id || null }
                            : { stageId: id || null, statusId: null }),
                        })
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
          {needed && (
            <p role="status">
              Closing this project will cancel all{" "}
              {p.reminders?.filter((x) => x.state === "Active").length || 0}{" "}
              active follow-ups. This will be recorded in the timeline.
            </p>
          )}
          {needed && !can(needed) && (
            <p role="alert">Permission required to {needed} this project.</p>
          )}
          {next === "Completed" && (
            <label>
              Confirm actual completion date
              <input
                className="field-input"
                type="date"
                value={d.completion || ""}
                onChange={(e) =>
                  set({
                    ...d,
                    completion: e.target.value,
                    requestId: crypto.randomUUID(),
                  })
                }
              />
            </label>
          )}
          {(d.reopen || next === "Cancelled" || next === "Terminated") && (
            <label>
              {d.reopen ? "Reopening" : next} reason (required)
              <textarea
                maxLength={2000}
                className="field-input"
                value={d.reason || ""}
                onChange={(e) =>
                  set({
                    ...d,
                    reason: e.target.value,
                    requestId: crypto.randomUUID(),
                  })
                }
              />
            </label>
          )}
          {d.reopen && (
            <button className="pj-link" onClick={() => set(null)}>
              Cancel reopening
            </button>
          )}
          <NoteComposer
            input={
              can("update") && (
                <textarea
                  className="notes-textarea"
                  rows={3}
                  maxLength={20000}
                  aria-label="Project update note"
                  placeholder="Type a project update..."
                  value={d.note}
                  onChange={(e) =>
                    set({
                      ...d,
                      requestId: crypto.randomUUID(),
                      note: e.target.value,
                    })
                  }
                />
              )
            }
          >
            {scheduling && (
              <Schedule
                p={p}
                value={d}
                set={set}
                invalid={invalidDate}
                setInvalid={setInvalidDate}
              />
            )}
            <button
              className="btn btn-primary btn-sm"
              disabled={
                stale ||
                save.isPending ||
                (!can("update") && changed) ||
                (scheduling &&
                  (invalidDate ||
                    !!(d.followDate && scheduleError(d.followDate, today)))) ||
                !!(needed && !can(needed)) ||
                (!changed && !(scheduling && d.followDate))
              }
              onClick={submit}
            >
              <Send size={13} />
              {save.isPending
                ? "Updating…"
                : d.reopen
                  ? "Confirm reopening"
                  : needed
                    ? `Confirm ${next}`
                    : "Update Project"}
            </button>
          </NoteComposer>
          {error && <p role="alert">{error}</p>}
          {stale && (
            <button
              className="pj-link"
              onClick={() => {
                set({
                  ...d,
                  ...fresh(),
                  note: d.note,
                  completion: undefined,
                  reason: undefined,
                  reopen: undefined,
                });
                fail("");
              }}
            >
              Load latest stage and status, keeping my note
            </button>
          )}
        </fieldset>
      )}
      {active && (
        <>
          {(can("timeline") ||
            p.reminders?.some((r) => r.state === "Active")) && (
            <HistorySearch
              value={search}
              change={type}
              placeholder="Search updates…"
            />
          )}
          {can("timeline") ? (
            <Events p={p} search={search} reminderId={reminderId} />
          ) : (
            <Reminders p={p} reminderId={reminderId} search={search} />
          )}
        </>
      )}
    </div>
  );
}
function More({ children }: { children: React.ReactNode }) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        className="pj-link"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {open ? "Hide conversion details" : "Show conversion details"}
      </button>
      {open && <div className="pj-reveal">{children}</div>}
    </>
  );
}
function Events({
  p,
  timeline = false,
  search = "",
  reminderId,
}: {
  reminderId?: string;
  p: Project;
  timeline?: boolean;
  search?: string;
}) {
  const [page, set] = useState(1),
    [q, filter] = useState("");
  useEffect(() => {
    const t = setTimeout(() => {
      filter(search);
      set(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  const { data, isError } = useGetProjectHistory(
    p.id,
    { page, q },
    {
      query: {
        queryKey: getGetProjectHistoryQueryKey(p.id, { page, q }),
        staleTime: 0,
      },
    },
  );
  return (
    <div className={timeline ? "timeline-tab" : "notes-list"}>
      {!timeline && (
        <Reminders
          p={p}
          reminderId={reminderId}
          search={search}
          history={data?.rows}
        />
      )}
      {isError ? (
        "Could not load activity."
      ) : !data ? (
        "Loading activity…"
      ) : (
        <>
          {!timeline &&
            !data.rows.length &&
            !p.reminders?.some(
              (r) =>
                r.state === "Active" &&
                [r.name, r.note, r.date, r.time]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
            ) && (
              <div
                className="empty-state"
                style={{ padding: "var(--sp-10) var(--sp-6)" }}
              >
                <div className="empty-state-icon">
                  <MessageSquare size={20} />
                </div>
                <div className="empty-state-title">
                  {q ? "No matching updates" : "No updates yet"}
                </div>
                <div className="empty-state-desc">
                  {q
                    ? "Try a different search term"
                    : "Project updates and follow-ups will appear here."}
                </div>
              </div>
            )}
          {data.rows.map((e) => {
            const changed = e.oldStage !== e.stage || e.oldStatus !== e.status;
            const action =
              e.kind === "Progress" || !e.kind
                ? changed
                  ? "updated project progress"
                  : "added a project update"
                : (
                    {
                      "Follow-up scheduled": "scheduled a follow-up",
                      "Follow-up completed": "completed a follow-up",
                      "Follow-up rescheduled": "rescheduled a follow-up",
                      "Follow-up cancelled": "cancelled a follow-up",
                      "Details changed": "updated project details",
                      "Document uploaded": "uploaded a document",
                      "Document deleted": "deleted a document",
                    } as Record<string, string>
                  )[e.kind] || `· ${e.kind}`;
            const context = changed
              ? [
                  ["Stage", e.oldStage, e.stage],
                  ["Status", e.oldStatus, e.status],
                ]
                  .filter(([, a, b]) => a !== b)
                  .map(([title, a, b]) => (
                    <div key={title} className="note-time flex-wrap">
                      <span className="timeline-field">{title}</span>{" "}
                      {a || "Unassigned"}{" "}
                      <span className="timeline-arrow">→</span>{" "}
                      <span className="timeline-new-val">
                        {b || "Unassigned"}
                      </span>
                    </div>
                  ))
              : (e.stage || e.status) && (
                  <div className="note-time">
                    {[e.stage, e.status].filter(Boolean).join(" · ")}
                  </div>
                );
            const file = e.documentId && (
              <TimelineFile p={p} id={e.documentId} />
            );
            if (timeline)
              return (
                <ActivityEntry
                  key={e.id}
                  actor={e.actor}
                  at={e.createdAt}
                  connected
                >
                  <strong>{e.actor}</strong> {action}
                  {context}
                  {e.note && <ActivityNote text={e.note} />}
                  {file}
                </ActivityEntry>
              );
            return (
              <div className="note-item" key={e.id}>
                <div className="note-header">
                  <NoteAuthor
                    name={e.actor}
                    stamp={
                      <time dateTime={e.createdAt} title={date(e.createdAt)}>
                        {new Date(e.createdAt).toLocaleString("en-US", {
                          timeZone: "Asia/Kolkata",
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}{" "}
                        IST
                      </time>
                    }
                  />
                </div>
                {e.kind !== "Progress" && (
                  <div className="note-time">{e.kind}</div>
                )}
                {e.note && (
                  <ExpandableText className="note-content" text={e.note} />
                )}
                {context}
                {file}
              </div>
            );
          })}
          {timeline && !data.more && p.initialization && (
            <ActivityEntry actor="System" at={p.initialization.at} connected>
              <strong>System</strong> initialized the project pipeline
              <div className="note-time">
                {p.initialization.stage} · {p.initialization.status}
              </div>
            </ActivityEntry>
          )}
          {timeline && !data.more && (
            <ActivityEntry
              actor={p.convertedBy}
              at={p.createdAt}
              connected={false}
            >
              <strong>{p.convertedBy}</strong> · Lead converted to project
              <div>
                <More>
                  <Conversion p={p} />
                </More>
              </div>
            </ActivityEntry>
          )}
          {(page > 1 || data.more) && (
            <div className="pj-row">
              <button
                className="btn btn-secondary"
                disabled={page === 1}
                onClick={() => set(page - 1)}
              >
                Newer
              </button>
              <button
                className="btn btn-secondary"
                disabled={!data.more}
                onClick={() => set(page + 1)}
              >
                Older
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
