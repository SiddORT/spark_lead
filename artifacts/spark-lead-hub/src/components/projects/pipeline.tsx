import { failureMessage } from "@/lib/feedback";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  type ProjectStep,
  type ProjectConfigInput,
  useConfigureProject,
  useGetProjectPipeline,
  getGetProjectPipelineQueryKey,
} from "@workspace/api-client-react";
import {
  Edit2,
  Trash2,
  Plus,
  GitBranch,
  ChevronRight,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "../auth-provider";
import { toast } from "sonner";
export function ProjectPipeline({ tabs }: { tabs: React.ReactNode }) {
  const { hasPermission } = useAuth(),
    can = hasPermission("project_pipeline", "update");
  const cache = useQueryClient(),
    query = useGetProjectPipeline(),
    steps = query.data ?? [],
    save = useConfigureProject();
  const [draft, set] = useState<ProjectConfigInput>();
  const [open, toggle] = useState<string[]>([]);
  function edit(stageId?: string, step?: ProjectStep) {
    set({
      kind: stageId ? "status" : "stage",
      name: "",
      description: "",
      position:
        Math.max(
          0,
          ...steps
            .filter((s) => s.stageId === (stageId ?? null))
            .map((s) => s.position),
        ) + 1,
      color: "#129ed6",
      ...step,
      stageId,
    });
  }
  function submit(data: ProjectConfigInput) {
    save.mutate(
      { data },
      {
        onSuccess: (next) => {
          cache.setQueryData(getGetProjectPipelineQueryKey(), next);
          set(undefined);
          toast.success("Project pipeline updated");
        },
        onError: (e: any) =>
          toast.error(failureMessage(e, "change the project pipeline")),
      },
    );
  }
  function controls(step: ProjectStep) {
    return (
      can && (
        <>
          <button
            className="btn btn-ghost btn-icon"
            title={"Edit " + step.name}
            onClick={() => edit(step.stageId ?? undefined, step)}
          >
            <Edit2 size={15} />
          </button>
          <button
            disabled={save.isPending}
            className="btn btn-ghost btn-icon"
            title={"Delete " + step.name}
            onClick={() => {
              if (
                confirm(
                  `Delete ${step.name}? Items still in use cannot be removed.`,
                )
              )
                submit({
                  kind: step.stageId ? "status" : "stage",
                  id: step.id,
                  remove: true,
                });
            }}
          >
            <Trash2 size={15} color="var(--danger)" />
          </button>
        </>
      )
    );
  }
  return (
    <div className="page pj">
      <div className="page-header">
        <div>
          <h1 className="page-title flex items-center gap-3">
            <GitBranch color="var(--teal)" /> Pipeline Configuration
          </h1>
          <p className="page-subtitle">
            Manage stages and statuses for project delivery.
          </p>
        </div>
        {can && (
          <button className="btn btn-primary" onClick={() => edit()}>
            <Plus size={16} /> Add Stage
          </button>
        )}
      </div>
      {tabs}
      {can && draft && (
        <form
          className="pj-box pj-stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
        >
          <strong>
            {draft.id ? "Edit" : "Add"} project {draft.kind}
          </strong>
          <div className="pj-grid">
            <label>
              Name
              <input
                required
                maxLength={150}
                autoFocus
                className="field-input"
                value={draft.name}
                onChange={(e) => set({ ...draft, name: e.target.value })}
              />
            </label>
            <label>
              Description
              <input
                className="field-input"
                maxLength={1000}
                value={draft.description}
                onChange={(e) => set({ ...draft, description: e.target.value })}
              />
            </label>
            <label>
              Display order
              <input
                required
                className="field-input"
                type="number"
                min={1}
                max={99999}
                value={draft.position ?? ""}
                onChange={(e) =>
                  set({
                    ...draft,
                    position: e.target.value ? +e.target.value : undefined,
                  })
                }
              />
            </label>
            <label>
              Colour
              <input
                type="color"
                className="field-input"
                value={draft.color}
                onChange={(e) => set({ ...draft, color: e.target.value })}
              />
            </label>
          </div>
          {draft.stageId && (
            <label>
              Lifecycle
              <select
                className="field-input"
                value={draft.lifecycle || "Ongoing"}
                onChange={(e) => set({ ...draft, lifecycle: e.target.value })}
              >
                {[
                  "Ongoing",
                  "On Hold",
                  "Completed",
                  "Terminated",
                  "Cancelled",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )}
          {draft.stageId && (
            <label>
              <input
                type="checkbox"
                checked={!!draft.initial}
                onChange={(e) => set({ ...draft, initial: e.target.checked })}
              />{" "}
              Start new projects at{" "}
              {steps.find((t) => t.id === draft.stageId)?.name} with this status
            </label>
          )}
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => set(undefined)}
            >
              Cancel
            </button>
            <button className="btn btn-primary" disabled={save.isPending}>
              Save
            </button>
          </div>
        </form>
      )}
      {query.isLoading ? (
        "Loading pipeline…"
      ) : query.isError ? (
        "Could not load project pipeline."
      ) : !steps.length ? (
        <div className="empty-state">
          <GitBranch />
          <strong>No project stages yet</strong>
          <p>
            Projects remain unassigned until you configure a starting stage and
            status.
          </p>
        </div>
      ) : (
        steps
          .filter((s) => !s.stageId)
          .map((s) => {
            const expanded = open.includes(s.id),
              children = steps.filter((t) => t.stageId === s.id);
            return (
              <div
                className="pj-box"
                style={{ borderLeft: `4px solid ${s.color}` }}
                key={s.id}
              >
                <div className="pj-row">
                  <button
                    aria-expanded={expanded}
                    className="pj-row flex-1 text-left"
                    onClick={() =>
                      toggle(
                        expanded
                          ? open.filter((id) => id !== s.id)
                          : [...open, s.id],
                      )
                    }
                  >
                    {expanded ? (
                      <ChevronDown size={16} />
                    ) : (
                      <ChevronRight size={16} />
                    )}
                    <i style={{ background: s.color }} />
                    <span className="flex-1">
                      <strong>{s.name}</strong>
                      <small>{s.description}</small>
                    </span>
                    <small>
                      {children.length}{" "}
                      {children.length === 1 ? "status" : "statuses"}
                    </small>
                  </button>
                  {controls(s)}
                </div>
                {expanded && (
                  <div className="pj-nested">
                    {children.map((t) => (
                      <div key={t.id} className="pj-row">
                        <i style={{ background: t.color }} />
                        <div className="flex-1">
                          {t.name}{" "}
                          {t.initial && (
                            <span className="pj-chip">Initial</span>
                          )}
                          <small>
                            {t.lifecycle} · {t.description}
                          </small>
                        </div>
                        {controls(t)}
                      </div>
                    ))}
                    {can && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => {
                          edit(s.id);
                          document
                            .querySelector(".pj-config-tabs")
                            ?.scrollIntoView();
                        }}
                      >
                        <Plus size={14} />
                        Add Status
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
      )}
    </div>
  );
}
