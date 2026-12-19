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
          <dd>{v || "—"}</dd>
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
    const resize = () => current.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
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
              <span role="img" title={i === index ? "Current stage" : p.visitedStageIds?.includes(s.id) ? "Previously visited" : "Not recorded as visited"} style={{ borderColor: s.color }} aria-label={i === index ? 'Current' : p.visitedStageIds?.includes(s.id) ? 'Visited' : 'Not recorded as visited'}>
                {i !== index && p.visitedStageIds?.includes(s.id) ? <History size={14} aria-hidden="true" /> : i + 1}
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
  steps,
  close,
  viewLead,
}: {
  id: string;
  suspended: boolean;
  steps: ProjectStep[];
  close: () => void;
  viewLead: (id: string) => void;
}) {
  const { data: p, isError } = useGetProject(id, {
    query: { queryKey: getGetProjectQueryKey(id), staleTime: 0 },
  });
  const [tab, set] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const source = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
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
  if (suspended) return null;
  return (
    <Sheet open onOpenChange={(o) => !o && close()}>
      <SheetContent aria-describedby={undefined} className="pj pj-panel"
        onCloseAutoFocus={event => event.preventDefault()}
        onOpenAutoFocus={event => {
          if (returning.current && source.current) {
            event.preventDefault();
            source.current.focus();
          }
          returning.current = false;
        }}>
        <header>
          <SheetTitle>{s?.name || "Project details"}</SheetTitle>
          {p && s && (
            <>
              <div className="pj-row flex-wrap">
                <Labels p={p} steps={steps} />
              </div>
              <div className="pj-row pj-meta flex-wrap">
                <strong>Value: {money(s.finalValue)}</strong>
                {p.canViewLead && (
                  <button
                    className="pj-link"
                    ref={source}
                    onClick={() => { returning.current = true; viewLead(p.leadId); }}
                  >
                    View Original Lead <ExternalLink size={13} />
                  </button>
                )}
              </div>
            </>
          )}
        </header>
        {isError ? (
          <p role="alert" className="pj-box">Unable to load this project.</p>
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
              {["Details", "Project Update", "Timeline"].map((label, i) => {
                const Icon = [Info, NotebookPen, History][i];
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
                          ArrowRight: (i + 1) % 3,
                          ArrowLeft: (i + 2) % 3,
                          Home: 0,
                          End: 2,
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
              })}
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
                  <h3>Project information</h3>
                  <Fields
                    items={{
                      "Project name": s.name,
                      Company: s.companies.join(", "),
                      Service: s.service,
                      "Project value": money(s.finalValue),
                      "Lead owner": s.owner,
                      "Deal handler": s.handler,
                      Email: s.email,
                      Phone: s.phone,
                      Stage:
                        steps.find((t) => t.id === p.stageId)?.name ||
                        "Unassigned",
                      Status:
                        steps.find((t) => t.id === p.statusId)?.name ||
                        "Unassigned",
                      Created: date(p.createdAt),
                      Updated: date(p.updatedAt),
                      Description: s.description,
                    }}
                  />
                  <section className="pj-box pj-stack">
                    <h3>Lead conversion</h3>
                    <Conversion p={p} />
                  </section>
                </div>
              )}
              <div hidden={tab !== 1}>
                <Update p={p} steps={steps} active={tab === 1} draft={draft} set={setDraft} />
              </div>
              {tab === 2 && <Events p={p} timeline />}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
type Draft = Pick<Project, 'stageId' | 'statusId' | 'revision'> & { note: string; requestId: string };
function Update({ p, steps, active, draft, set }: Context & { active: boolean; draft: Draft | null; set: (v: Draft | null) => void }) {
  const { hasPermission } = useAuth(),
    cache = useQueryClient(),
    save = useSubmitProgress();
  const fresh = () => ({
    stageId: p.stageId,
    statusId: p.statusId,
    note: "",
    revision: p.revision,
    requestId: crypto.randomUUID(),
  });
  const d = draft ?? {
      stageId: p.stageId,
      statusId: p.statusId,
      revision: p.revision,
      note: "",
      requestId: "",
    };
  const [error, fail] = useState("");
  const stale = d.revision !== p.revision;
  function submit() {
    save.mutate(
      { id: p.id, data: d },
      {
        onSuccess: (next) => {
          cache.setQueryData(getGetProjectQueryKey(p.id), next);
          cache.invalidateQueries({ queryKey: getGetProjectsQueryKey() });
          cache.invalidateQueries({
            queryKey: getGetProjectHistoryQueryKey(p.id),
          });
          set(null);
          fail("");
          toast.success("Project updated");
        },
        onError: (e: any) => {
          fail(e.data?.message || "Unable to save. Your input is still here.");
          cache.invalidateQueries({ queryKey: getGetProjectQueryKey(p.id) });
        },
      },
    );
  }
  const stages = steps.filter((s) => !s.stageId),
    statuses = steps.filter((s) => s.stageId && s.stageId === d.stageId);
  return (
    <div className="pj-stack">
      {hasPermission("projects", "update") && (
        <fieldset className="pj-box pj-stack" disabled={save.isPending}>
          <div className="pj-grid">
            {[stages, statuses].map((options, i) => {
              const id = i ? d.statusId : d.stageId;
              return (
                <label key={i}>
                  {i ? "Project Status" : "Project Stage"}
                  <div className="pj-row">
                    <i
                      style={{
                        background: options.find((t) => t.id === id)?.color,
                      }}
                    />
                    <select
                      value={id ?? ""}
                      disabled={!options.length}
                      onChange={(e) =>
                        set({
                          ...d,
                          requestId: crypto.randomUUID(),
                          ...(i
                            ? { statusId: e.target.value || null }
                            : {
                                stageId: e.target.value || null,
                                statusId: null,
                              }),
                        })
                      }
                    >
                      <option value="" disabled={!i && !!p.stageId}>
                        Unassigned
                      </option>
                      {options.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              );
            })}
          </div>
          <textarea
            className="field-input"
            maxLength={20000}
            aria-label="Project update note"
            placeholder="Add a progress note (optional)…"
            value={d.note}
            onChange={(e) =>
              set({
                ...d,
                requestId: crypto.randomUUID(),
                note: e.target.value,
              })
            }
          />
          {error && <p role="alert">{error}</p>}
          {stale && (
            <button
              className="pj-link"
              onClick={() => {
                set({ ...fresh(), note: d.note });
                fail("");
              }}
            >
              Load latest stage and status, keeping my note
            </button>
          )}
          <button
            className="btn btn-primary"
            disabled={
              stale ||
              save.isPending ||
              (!d.note.trim() &&
                d.stageId === p.stageId &&
                d.statusId === p.statusId)
            }
            onClick={submit}
          >
            {save.isPending ? "Updating…" : "Update Project"}
          </button>
        </fieldset>
      )}
      {active && <Events key={p.revision} p={p} />}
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
        {open ? "View Less" : "View More"}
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
            aria-label="Search updates" placeholder="Search updates…"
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
                {[
                  ["Stage", e.oldStage, e.stage],
                  ["Status", e.oldStatus, e.status],
                ].map(([label, prev, next]) => (
                  <div key={label} className="pj-row flex-wrap">
                    {label}
                    <span className="pj-chip">{prev || "Unassigned"}</span>
                    <ArrowRight size={13} />
                    <span className="pj-chip">{next || "Unassigned"}</span>
                  </div>
                ))}
                {e.note && <p>{e.note}</p>}
              </>
            );
            return (
              <article key={e.id} className="pj-box pj-stack">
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
                  <small>{date(e.createdAt)}</small>
                </div>
                {timeline ? (
                  <>
                    <strong>
                      {changed
                        ? "Project progress changed"
                        : "Progress note added"}
                    </strong>
                    <More>{body}</More>
                  </>
                ) : (
                  body
                )}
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
                <GitBranch size={16} /> Lead converted to project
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
