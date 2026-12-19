import { useAuth } from "@/components/auth-provider";
import { ProjectBell } from "@/components/follow-up-bell";
import { useProjectDay, deadlineLines } from "@/components/projects/deadlines";
import { formatShortDate } from "@/lib/utils";
import { useState, useEffect, useRef } from "react";
import {
  FolderKanban,
  Search,
  ArrowUpDown,
  SlidersHorizontal,
} from "lucide-react";
import {
  useGetProjects,
  useGetProjectPipeline,
  getGetProjectsQueryKey,
  type GetProjectsParams,
} from "@workspace/api-client-react";
import { CustomSelect } from "@/components/custom-select";
import { TablePagination } from "@/components/table-pagination";
import { LeadDetailSheet } from "@/components/lead-detail-sheet";
import { ProjectPanel, Labels, date, money } from "@/components/projects/panel";
export function Projects() {
  const [id, select] = useState(
      () => new URLSearchParams(window.location.search).get("project") || "",
    ),
    [lead, setLead] = useState("");
  const canReadLead = useAuth().hasPermission("leads", "read");
  useEffect(() => {
    if (!canReadLead) setLead("");
  }, [canReadLead]);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [filters, set] = useState<GetProjectsParams>({}),
    [page, go] = useState(1),
    [search, type] = useState("");
  useEffect(() => {
    if (search === (filters.q ?? "")) return;
    const t = setTimeout(() => {
      set((f) => ({ ...f, q: search }));
      go(1);
    }, 280);
    return () => clearTimeout(t);
  }, [search, filters.q]);
  const [expanded, toggle] = useState(false);
  const [reminderId, setReminderId] = useState(
    () => new URLSearchParams(window.location.search).get("reminder") || "",
  );
  const anchor = useRef<HTMLButtonElement>(null),
    toolbar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function outside(event: Event) {
      const el = event.target;
      if (
        el instanceof Element &&
        !toolbar.current?.contains(el) &&
        !el.closest(".cselect-portal-panel")
      )
        toggle(false);
    }
    function escape(e: KeyboardEvent) {
      if (
        e.key === "Escape" &&
        !document.querySelector(".cselect-portal-panel")
      ) {
        toggle(false);
        anchor.current?.focus();
      }
    }
    document.addEventListener("keydown", escape, true);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", escape, true);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [expanded]);
  const active = [
    filters.company,
    filters.service,
    filters.stage,
    filters.status,
    filters.owner,
    filters.handler,
    filters.deliveryOwner,
    filters.team,
    filters.lifecycle,
    filters.overdue,
    filters.urgency,
    filters.unassigned,
  ].filter(Boolean).length;
  const size = filters.size ?? 10;
  const today = useProjectDay();
  const params = { ...filters, page, size, today };
  const query = useGetProjects(params, {
      query: {
        queryKey: getGetProjectsQueryKey(params),
        staleTime: 0,
        gcTime: 0,
      },
    }),
    config = useGetProjectPipeline(),
    steps = config.data ?? [],
    data = query.isError ? undefined : query.data;
  useEffect(() => {
    if (data && page > 1 && data.total <= (page - 1) * size)
      go(Math.max(1, Math.ceil(data.total / size)));
  }, [page, size, data]);
  const update = (f: GetProjectsParams) => {
    set({ ...filters, ...f });
    go(1);
  };
  const sort = (key: string, title: string) => (
    <button
      className="inline-flex items-center gap-1"
      onClick={() =>
        update({
          sort: key,
          direction:
            filters.sort === key && filters.direction === "asc"
              ? "desc"
              : "asc",
        })
      }
    >
      {title}
      {filters.sort === key ? (
        filters.direction === "asc" ? (
          "↑"
        ) : (
          "↓"
        )
      ) : (
        <ArrowUpDown size={12} />
      )}
    </button>
  );
  const options = (
    key: "company" | "service" | "owner" | "handler" | "stage" | "status",
    label: string,
    values?: string[],
  ) => (
    <CustomSelect
      searchable
      value={filters[key] || ""}
      placeholder={label}
      options={[
        { value: "", label },
        ...(key === "stage" || key === "status"
          ? [
              { value: "none", label: "Unassigned" },
              ...steps
                .filter((t) =>
                  key === "stage"
                    ? !t.stageId
                    : t.stageId &&
                      (!filters.stage || t.stageId === filters.stage),
                )
                .map((t) => ({ value: t.id, label: t.name, color: t.color })),
            ]
          : (values ?? []).map((v) => ({ value: v, label: v }))),
      ]}
      onChange={(v) =>
        update({ [key]: v, ...(key === "stage" ? { status: "" } : {}) })
      }
    />
  );
  return (
    <div className="page pj">
      <div className="page-header pj-heading">
        <div>
          <h1 className="page-title flex items-center gap-3">
            <FolderKanban color="var(--teal)" />
            Projects
          </h1>
          <p className="page-subtitle">
            Manage and track the progress of successfully acquired projects.
          </p>
        </div>
        <ProjectBell
          onSelect={(project, reminder, trigger) => {
            opener.current = trigger;
            setReminderId(reminder);
            select(project);
          }}
        />
      </div>
      {data?.summary && (
        <dl
          className="pj-summary"
          aria-label="Projects matching current filters"
        >
          {Object.entries({
            Total: data.total,
            Ongoing: data.summary.ongoing,
            Completed: data.summary.completed,
            "On Hold": data.summary.held,
            Overdue: data.summary.overdue,
            Unassigned: data.summary.unassigned,
          }).map(([label, n]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
      )}
      <div ref={toolbar} className="pj-box pj-filter">
        <label className="pj-row">
          <Search size={17} />
          <input
            aria-label="Search projects"
            placeholder="Search projects"
            title="Search projects, companies, services or people"
            value={search}
            onChange={(e) => type(e.target.value)}
          />
        </label>
        <button
          className="btn btn-secondary pj-toggle"
          ref={anchor}
          aria-expanded={expanded}
          aria-controls="project-filters"
          onClick={() => {
            if (
              !expanded &&
              anchor.current!.getBoundingClientRect().bottom >
                window.innerHeight * 0.55
            )
              toolbar.current?.scrollIntoView({ block: "start" });
            toggle(!expanded);
          }}
        >
          <SlidersHorizontal size={16} /> Filter{active ? ` (${active})` : ""}
        </button>
        <div
          id="project-filters"
          className="pj-options"
          data-expanded={expanded}
        >
          <h3>Client & service</h3>
          {options("company", "All Companies", data?.companies)}
          {options("service", "All Services", data?.services)}
          <h3>Project delivery</h3>
          {options("stage", "All Stages")}
          {options("status", "All Statuses")}
          {(["deliveryOwner", "team"] as const).map((k) => {
            const label = k === "team" ? "Team member" : "Project owner";
            return (
              <CustomSelect
                key={k}
                placeholder={label}
                searchable
                value={filters[k] || ""}
                options={[
                  { value: "", label },
                  ...(data?.people || []).map((x) => ({
                    value: x.id,
                    label: x.name,
                  })),
                ]}
                onChange={(v) => update({ [k]: v })}
              />
            );
          })}
          <CustomSelect
            placeholder="All lifecycles"
            value={filters.lifecycle || ""}
            options={[
              "",
              "Ongoing",
              "On Hold",
              "Completed",
              "Cancelled",
              "Terminated",
            ].map((value) => ({ value, label: value || "All lifecycles" }))}
            onChange={(lifecycle) => update({ lifecycle })}
          />
          <CustomSelect
            placeholder="All deadlines"
            value={filters.overdue ? "overdue" : filters.urgency || ""}
            options={Object.entries({
              "": "All deadlines",
              overdue: "Overdue",
              today: "Due today",
              tomorrow: "Due tomorrow",
              plannedStart: "Missed planned start",
              target: "Missed target completion",
              followUp: "Overdue follow-up",
            }).map(([value, label]) => ({ value, label }))}
            onChange={(v) =>
              update({
                overdue: v === "overdue" ? "1" : undefined,
                urgency: v === "overdue" || !v ? undefined : v,
              })
            }
          />
          <button
            className="btn btn-secondary"
            aria-pressed={!!filters.unassigned}
            onClick={() =>
              update({ unassigned: filters.unassigned ? undefined : "1" })
            }
          >
            Unassigned
          </button>
          <h3>Original lead</h3>
          {options("owner", "Lead owner", data?.owners)}
          {options("handler", "Deal handler", data?.handlers)}
          <button
            className="btn btn-ghost"
            onClick={() => {
              type("");
              set({
                sort: filters.sort,
                direction: filters.direction,
                size: filters.size,
              });
              go(1);
            }}
          >
            Clear All
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              toggle(false);
              anchor.current?.focus();
            }}
          >
            Done
          </button>
        </div>
      </div>
      <section className="pj-box pj-table">
        <div className="pj-row justify-between">
          <strong>
            {data
              ? `${data.total} project${data.total === 1 ? "" : "s"}`
              : "Projects"}
          </strong>
          <select
            aria-label="Sort projects"
            value={
              (filters.sort || "updated") + ":" + (filters.direction || "desc")
            }
            onChange={(e) => {
              const [sort, direction] = e.target.value.split(":");
              update({ sort, direction });
            }}
          >
            {["Updated", "Created", "Name"].flatMap((k) =>
              ["asc", "desc"].map((d) => (
                <option key={k + d} value={k.toLowerCase() + ":" + d}>
                  {k} {d === "asc" ? "↑" : "↓"}
                </option>
              )),
            )}
          </select>
        </div>
        {query.isError || config.isError ? (
          <button
            className="btn btn-secondary"
            onClick={() => {
              query.refetch();
              config.refetch();
            }}
          >
            Could not load projects. Retry
          </button>
        ) : !data || config.isLoading ? (
          <div role="status" className="empty-state">
            Loading projects…
          </div>
        ) : !data.rows.length ? (
          <div className="empty-state">
            <FolderKanban />
            <strong role="status">No projects found</strong>
            <p>Check your filters or close a lead as Won.</p>
          </div>
        ) : (
          <>
            <div className="pj-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{sort("name", "Project")} / Company</th>
                    <th>Service / Value</th>
                    <th>Project Owner</th>
                    <th>Stage / Status</th>
                    <th>Target</th>
                    <th>{sort("created", "Converted")}</th>
                    <th>{sort("updated", "Updated")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((p) => {
                    const s = p.snapshot;
                    const lines = deadlineLines(p, today);
                    const urgent = lines.filter((line) => !line.upcoming);
                    const shown = urgent.length ? urgent : lines.slice(0, 1);
                    return (
                      <tr
                        key={p.id}
                        className={
                          lines.some((x) => x.day < today)
                            ? "pj-overdue"
                            : undefined
                        }
                        onClick={(e) => {
                          opener.current =
                            e.currentTarget.querySelector("button");
                          select(p.id);
                        }}
                      >
                        <td>
                          <button className="text-left font-semibold">
                            {p.delivery?.name ?? s.name}
                          </button>
                          <small>{s.companies.join(", ") || "—"}</small>
                          {shown.map((x) => (
                            <small
                              className="pj-urgency"
                              data-late={x.day < today}
                              key={x.label}
                            >
                              {x.label}
                              {x.count > 1 ? ` (+${x.count - 1})` : ""}
                              {x.upcoming ? ` · ${formatShortDate(x.day)}` : ""}
                            </small>
                          ))}
                        </td>
                        <td data-title="Service / Value">
                          {s.service || "—"}
                          <small>{money(s.finalValue)}</small>
                        </td>
                        <td data-title="Project Owner">
                          {p.delivery?.owner?.name || "Unassigned"}
                        </td>
                        <td data-title="Stage / Status">
                          <Labels p={p} steps={steps} />
                          <small>{p.delivery?.lifecycle || "Ongoing"}</small>
                        </td>
                        <td data-title="Target completion">
                          {p.delivery?.target
                            ? formatShortDate(p.delivery.target)
                            : "Not set"}
                        </td>
                        <td data-title="Converted">
                          {date(p.createdAt, true)}
                        </td>
                        <td data-title="Updated">{date(p.updatedAt, true)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pj-row flex-wrap justify-between">
              <select
                aria-label="Projects per page"
                value={size}
                onChange={(e) => update({ size: +e.target.value })}
              >
                {[10, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n} per page
                  </option>
                ))}
              </select>
              <TablePagination
                page={page}
                total={data.total}
                totalPages={Math.ceil(data.total / size)}
                pageSize={size}
                onChange={go}
              />
            </div>
          </>
        )}
      </section>
      {id && (
        <ProjectPanel
          key={id}
          reminderId={reminderId}
          suspended={canReadLead && !!lead}
          id={id}
          steps={steps}
          close={() => {
            setReminderId("");
            select("");
            if (window.location.search)
              window.history.replaceState(null, "", window.location.pathname);
            requestAnimationFrame(() =>
              opener.current?.focus({ preventScroll: true }),
            );
          }}
          viewLead={setLead}
        />
      )}
      {canReadLead && lead && (
        <LeadDetailSheet
          leadId={lead}
          open
          onOpenChange={(o) => !o && setLead("")}
        />
      )}
    </div>
  );
}
