import { useState } from "react";
import type { Project, ProjectStep } from "@workspace/api-client-react";
import { Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { formatShortDate } from "@/lib/utils";
import { useDelivery, usePeople, type Person } from "./data";
import { useProjectDay, urgency, deadlineLines } from "./deadlines";
export const isTerminal = (x?: string) =>
  ["Completed", "Cancelled", "Terminated"].includes(x || "");
const dates = {
  plannedStart: "Planned start",
  actualStart: "Actual start",
  target: "Target completion",
  completion: "Actual completion",
} as const;
const keys = Object.keys(dates) as (keyof typeof dates)[];
export function People({
  label,
  value,
  change,
  choices,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  choices: Person[];
}) {
  const [q, search] = useState("");
  const [open, toggle] = useState(false);
  const selected = choices.find((x) => x.id === value);
  const matches = (x: Person) =>
    x.name.toLowerCase().includes(q.trim().toLowerCase());
  function choose(id: string) {
    change(id);
    search("");
    toggle(false);
  }
  return (
    <div
      className="pj-stack pj-picker"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          toggle(false);
          search("");
        }
      }}
    >
      <label>
        {label}
        <input
          type="search"
          autoComplete="off"
          className="field-input"
          placeholder="Search eligible people…"
          value={q}
          onFocus={() => toggle(true)}
          onChange={(e) => {
            search(e.target.value);
            toggle(true);
          }}
        />
      </label>
      <button
        className="btn btn-secondary"
        type="button"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {selected?.name ||
          (label === "Team members" ? "Add a team member…" : "Unassigned")}
      </button>
      <div
        className="pj-matches"
        style={{ display: open ? "grid" : "none" }}
        role="group"
        aria-label={label + " matches"}
      >
        <small role="status">
          {choices.some(matches)
            ? `${choices.filter(matches).length} ${choices.filter(matches).length === 1 ? "match" : "matches"}`
            : "No matching people"}
        </small>
        <button
          type="button"
          style={{ display: value ? "flex" : "none" }}
          className="btn btn-secondary"
          onClick={() => choose("")}
        >
          Clear assignment
        </button>
        {choices.map((x) => (
          <button
            key={x.id}
            type="button"
            style={{ display: matches(x) ? "flex" : "none" }}
            className="btn btn-secondary"
            onClick={() => choose(x.id)}
          >
            {x.name}
          </button>
        ))}
      </div>
    </div>
  );
}
function Editor({ p, done }: { p: Project; done: () => void }) {
  const { can, request, refresh } = useDelivery(),
    d = p.delivery || {},
    s = p.snapshot;
  const [base] = useState(() => ({
    name: d.name ?? s.name,
    description: d.description ?? s.description ?? "",
    owner: d.owner?.id || "",
    team: d.team?.map((x) => x.id) || [],
    plannedStart: d.plannedStart || "",
    actualStart: d.actualStart || "",
    target: d.target || "",
    completion: d.completion || "",
  }));
  const [v, set] = useState(base),
    [revision] = useState(p.revision),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const people = usePeople(can("assign_owner") || can("manage_team"));
  const all = people.data || [];
  const options = [
    ...all,
    ...[d.owner, ...(d.team || [])]
      .filter((x): x is Person => !!x && !all.some((a) => a.id === x.id))
      .map((x) => ({ ...x, name: x.name + " (inactive)" })),
  ];
  async function save() {
    wait(true);
    fail("");
    try {
      const changes = Object.fromEntries(
        Object.entries(v).filter(
          ([k, val]) => val !== base[k as keyof typeof base],
        ),
      );
      await request(p.id, "PATCH", {
        ...changes,
        requestId: crypto.randomUUID(),
        revision,
      });
      await refresh();
      toast.success("Project details saved");
      done();
    } catch (e) {
      fail((e as Error).message);
      await refresh();
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="details-section pj-editor" disabled={busy}>
      <h3 className="details-section-label">Edit details</h3>
      {can("edit_details") && (
        <>
          <label>
            Project name
            <input
              className="field-input"
              maxLength={200}
              value={v.name}
              onChange={(e) => set({ ...v, name: e.target.value })}
            />
          </label>
          <label>
            Description
            <textarea
              className="field-input"
              maxLength={10000}
              value={v.description}
              onChange={(e) => set({ ...v, description: e.target.value })}
            />
          </label>
        </>
      )}
      {people.isError && <p role="alert">Unable to load people.</p>}
      {people.isLoading && <p>Loading people…</p>}
      {can("assign_owner") && (
        <People
          label="Project owner"
          value={v.owner}
          choices={options.filter((x) => x.id === v.owner || all.includes(x))}
          change={(owner) => set({ ...v, owner })}
        />
      )}
      {can("manage_team") && (
        <>
          <People
            label="Team members"
            value=""
            choices={all.filter(
              (x) => !v.team.includes(x.id) && x.id !== v.owner,
            )}
            change={(id) => id && set({ ...v, team: [...v.team, id] })}
          />
          <div className="pj-row flex-wrap">
            {v.team.map((id) => (
              <button
                key={id}
                className="pj-chip"
                onClick={() =>
                  set({ ...v, team: v.team.filter((x) => x !== id) })
                }
              >
                {options.find((x) => x.id === id)?.name} <X size={13} />
              </button>
            ))}
          </div>
        </>
      )}
      {can("manage_dates") && (
        <div className="pj-grid">
          {keys
            .filter((k) => k !== "completion" || d.lifecycle === "Completed")
            .map((k) => (
              <label key={k}>
                {dates[k]}
                <input
                  type="date"
                  className="field-input"
                  value={v[k]}
                  onChange={(e) => set({ ...v, [k]: e.target.value })}
                />
              </label>
            ))}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="pj-row">
        <button className="btn btn-primary" onClick={save}>
          {busy ? "Saving…" : "Save changes"}
        </button>
        <button className="btn btn-secondary" onClick={done}>
          Cancel
        </button>
      </div>
    </fieldset>
  );
}
export function Details({
  p,
  steps,
  Fields,
  reminderId,
  money,
  date,
}: {
  p: Project;
  steps: ProjectStep[];
  reminderId?: string;
  Fields: React.ComponentType<{ items: Record<string, string | null> }>;
  money: (v: string | null) => string;
  date: (v: string) => string;
}) {
  const today = useProjectDay();
  const [editing, toggle] = useState(false),
    { can } = useDelivery(),
    d = p.delivery || {},
    s = p.snapshot,
    life = d.lifecycle || "Ongoing";
  const editable = [
    "edit_details",
    "assign_owner",
    "manage_team",
    "manage_dates",
  ].some(can);
  return (
    <>
      {editing && editable ? (
        <Editor p={p} done={() => toggle(false)} />
      ) : (
        <>
          <div className="pj-row justify-between">
            <h3 className="details-section-label">Project information</h3>
            {editable && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => toggle(true)}
              >
                <Pencil size={14} /> Edit Details
              </button>
            )}
          </div>
          <Fields
            items={{
              "Project name": d.name ?? s.name,
              Company: s.companies.join(", "),
              Service: s.service,
              "Project value": money(s.finalValue),
              Stage:
                steps.find((x) => x.id === p.stageId)?.name || "Unassigned",
              Status:
                steps.find((x) => x.id === p.statusId)?.name || "Unassigned",
              Lifecycle: life,
              Description: d.description ?? s.description,
            }}
          />
          <h3 className="details-section-label">Project ownership</h3>
          <Fields
            items={{
              "Project owner": d.owner?.name || "Unassigned",
              "Team members": d.team?.map((x) => x.name).join(", ") || "None",
            }}
          />
          <h3 className="details-section-label">Project dates</h3>
          <dl className="lead-read-fields">
            {keys.map((k) => {
              const selected = k === reminderId;
              const state =
                k === "plannedStart" && d.actualStart ? "Completed" : life;
              const label =
                d[k] && (k === "plannedStart" || k === "target")
                  ? urgency(d[k], today, state)
                  : "";
              return (
                <div
                  key={k}
                  data-selected-reminder={selected || undefined}
                  tabIndex={selected ? -1 : undefined}
                >
                  <dt className="field-label">{dates[k]}</dt>
                  <dd>
                    {d[k] ? formatShortDate(d[k]) : "Not set"}
                    {label && (
                      <small
                        className="pj-urgency"
                        data-late={label.endsWith("overdue")}
                      >
                        {label}
                      </small>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          {deadlineLines(p, today)
            .filter((x) => x.kind === "followUp")
            .map((x) => (
              <small
                key={x.label}
                className="pj-urgency"
                data-late={x.day < today}
              >
                {x.label}
                {x.count > 1 ? ` (+${x.count - 1})` : ""} ·{" "}
                {formatShortDate(x.day)}
              </small>
            ))}
        </>
      )}
      <h3 className="details-section-label">Client information</h3>
      <Fields items={{ Email: s.email, Phone: s.phone }} />
      <h3 className="details-section-label">Record information</h3>
      <Fields
        items={{ Created: date(p.createdAt), Updated: date(p.updatedAt) }}
      />
    </>
  );
}
