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
import { Sheet, SheetContent, SheetTitle } from "../ui/sheet";
import { useAuth } from "../auth-provider";
import {
  Info,
  History,
  NotebookPen,
  ExternalLink,
  ArrowRight,
  GitBranch,
} from "lucide-react";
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
    <dl className="pj-grid">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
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
  const stages = steps.filter((t) => !t.stageId),
    index = stages.findIndex((t) => t.id === p.stageId);
  const current = useRef<HTMLDivElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
    const resize = () =>
      current.current?.scrollIntoView({ block: "nearest", inline: "center" });
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [index, p.stageId]);
  return (
    <div className="pj-track" tabIndex={0} aria-label="Project progress">
      {!stages.length
        ? "Unassigned · No project stages configured"
        : stages.map((s, i) => (
            <div
              key={s.id}
              ref={i === index ? current : null}
              aria-current={i === index ? "step" : undefined}
              style={{
                borderColor: i === index ? s.color : undefined,
              }}
            >
              <span
                role="img"
                title={
                  i === index
                    ? "Current stage"
                    : p.visitedStageIds?.includes(s.id)
                      ? "Previously visited"
                      : "Not recorded as visited"
                }
                style={{ borderColor: s.color }}
                aria-label={
                  i === index
                    ? "Current"
                    : p.visitedStageIds?.includes(s.id)
                      ? "Visited"
                      : "Not recorded as visited"
                }
              >
                {i !== index && p.visitedStageIds?.includes(s.id) ? (
                  <History size={14} aria-hidden="true" />
                ) : (
                  i + 1
                )}
              </span>
              {s.name}
              {i === index && (
                <small>
                  {steps.find((t) => t.id === p.statusId)?.name ||
                    "Current stage"}
                </small>
              )}
            </div>
          ))}
    </div>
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
    <Sheet open onOpenChange={(o) => !o && close()}>
      <SheetContent
        aria-describedby={undefined}
        className="pj pj-panel"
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
        <header>
          <SheetTitle>
            {p?.delivery?.name || s?.name || "Project details"}
          </SheetTitle>
          {p && s && (
            <>
              <div className="pj-row flex-wrap">
                <Labels p={p} steps={steps} />
                <span className="pj-chip">
                  {p.delivery?.lifecycle || "Ongoing"}
                </span>
              </div>
              <div className="pj-row pj-meta flex-wrap">
                <strong>Value: {money(s.finalValue)}</strong>
                {p.canViewLead && hasPermission("leads", "read") && (
                  <button
                    className="pj-link pj-source"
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
            </>
          )}
        </header>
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
              className="pj-tabs"
            >
              {["Details", "Project Update", "Timeline", "Documents"].map(
                (label, i) => {
                  const pos = visibleTabs.indexOf(i);
                  if (pos < 0) return null;
                  const Icon = [Info, NotebookPen, History, Folder][i];
                  return (
                    <button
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
                        document.getElementById(`project-tab-${next}`)?.focus();
                      }}
                      onClick={() => set(i)}
                    >
                      <Icon size={14} />
                      {label}
                    </button>
                  );
                },
              )}
            </div>
            <div
              className="pj-body"
              id="project-content"
              role="tabpanel"
              tabIndex={0}
              aria-labelledby={`project-tab-${tab}`}
            >
              {tab === 0 && (
                <div className="pj-stack">
                  <Details
                    reminderId={dateReminder ? reminderId : undefined}
                    p={p}
                    steps={steps}
                    Fields={Fields}
                    money={money}
                    date={date}
                  />
                  <section className="pj-box pj-stack">
                    <h3>Lead conversion</h3>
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
              {allowedTab && tab === 3 && <Files p={p} />}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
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
  const d: Draft = draft ?? {
    stageId: p.stageId,
    statusId: p.statusId,
    revision: p.revision,
    note: "",
    requestId: "",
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
    <div className="pj-stack">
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
            <div className="pj-grid">
              {[stages, statuses].map((options, i) => {
                const label = i ? "Project Status" : "Project Stage";
                return (
                  <div key={label}>
                    <span className="pj-caption">{label}</span>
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
          <div className="notes-input-wrap">
            {can("update") && (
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
            )}
            <div className="notes-input-footer">
              {scheduling && (
                <Schedule
                  p={p}
                  value={d}
                  set={set}
                  invalid={invalidDate}
                  setInvalid={setInvalidDate}
                  busy={save.isPending}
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
                      !!(
                        d.followDate &&
                        (scheduleError(d.followDate, today) || !d.assignedTo)
                      ))) ||
                  !!(needed && !can(needed)) ||
                  (!changed && !(scheduling && d.followDate && d.assignedTo))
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
            </div>
          </div>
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
      {active && <Reminders p={p} reminderId={reminderId} />}
      {active && can("timeline") && <Events p={p} />}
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
function Events({ p, timeline = false }: { p: Project; timeline?: boolean }) {
  const [page, set] = useState(1),
    [search, type] = useState(""),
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
    <div className="pj-stack">
      {!timeline && (
        <>
          <h3>Project update history</h3>
          <input
            className="field-input"
            aria-label="Search updates"
            placeholder="Search updates…"
            value={search}
            onChange={(e) => type(e.target.value)}
          />
        </>
      )}
      {isError ? (
        "Could not load activity."
      ) : !data ? (
        "Loading activity…"
      ) : (
        <>
          {!timeline && !data.rows.length && (
            <small>
              {q ? "No matching updates" : "No project updates yet."}
            </small>
          )}
          {data.rows.map((e) => {
            const changed = e.oldStage !== e.stage || e.oldStatus !== e.status;
            const body = (
              <>
                {e.kind !== "Progress" && <strong>{e.kind}</strong>}
                {e.kind === "Progress" && changed && (
                  <strong>Project progress changed</strong>
                )}
                {(e.stage || e.status) && !changed && (
                  <small className="pj-context">
                    {[e.stage, e.status].filter(Boolean).join(" · ")}
                  </small>
                )}
                {changed &&
                  [
                    ["Stage", e.oldStage, e.stage],
                    ["Status", e.oldStatus, e.status],
                  ]
                    .filter(([, prev, next]) => prev !== next)
                    .map(([label, prev, next]) => (
                      <div key={label} className="pj-row flex-wrap">
                        {label}
                        <span className="pj-chip">{prev || "Unassigned"}</span>
                        <ArrowRight size={13} />
                        <span className="pj-chip">{next || "Unassigned"}</span>
                      </div>
                    ))}
                {e.note && <ExpandableText text={e.note} />}
                {e.documentId && <TimelineFile p={p} id={e.documentId} />}
              </>
            );
            return (
              <article
                key={e.id}
                className={timeline ? "pj-box pj-stack" : "note-item pj-stack"}
              >
                <div className="pj-row pj-actor">
                  {e.avatar ? (
                    <img
                      alt=""
                      className="size-8 rounded-full"
                      src={e.avatar}
                    />
                  ) : (
                    <span className="avatar">{e.actor.charAt(0)}</span>
                  )}
                  <strong>{e.actor}</strong>
                  <small>
                    <time dateTime={e.createdAt}>
                      {timeline
                        ? date(e.createdAt)
                        : new Date(e.createdAt).toLocaleString("en-IN", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "Asia/Kolkata",
                          }) + " IST"}
                    </time>
                  </small>
                </div>
                {body}
              </article>
            );
          })}
          {timeline && !data.more && p.initialization && (
            <article className="pj-box pj-stack">
              <strong>System · Project pipeline initialized</strong>
              <small>{date(p.initialization.at)}</small>
              <div className="pj-row flex-wrap">
                <span className="pj-chip">{p.initialization.stage}</span>
                <span className="pj-chip">{p.initialization.status}</span>
              </div>
            </article>
          )}
          {timeline && !data.more && (
            <article className="pj-box pj-stack">
              <strong className="pj-row">
                <GitBranch size={16} /> Lead converted to project ·{" "}
                {p.convertedBy}
              </strong>
              <small>{date(p.createdAt)}</small>
              <More>
                <Conversion p={p} />
              </More>
            </article>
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
