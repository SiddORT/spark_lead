import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  EmptyDocuments,
  UploadControl,
  HistorySearch,
} from "../drawer-presentation";
import { format } from "date-fns";
import type { Project, ProjectStep } from "@workspace/api-client-react";
import { useDelivery } from "./data";
import {
  DocumentAction,
  getFileTypeMeta,
  formatFileSize,
} from "../documents-tab";
type Doc = {
  id: string;
  name: string;
  mime: string;
  size: number;
  uploader: string;
  createdAt: string;
};
function useFiles(p: Project) {
  const { can, request } = useDelivery();
  return useQuery<Doc[]>({
    queryKey: [`/api/projects/${p.id}/documents`, p.revision],
    queryFn: () => request(p.id + "/documents"),
    enabled: can("view_files") || can("delete_files"),
  });
}
function Actions({ p, d }: { p: Project; d: Doc }) {
  const url = `${import.meta.env.BASE_URL}api/projects/${p.id}/documents/${d.id}`;
  return (
    <>
      <DocumentAction
        url={url}
        name={d.name}
        className="docs-action-btn"
        aria-label={"View " + d.name}
      >
        <ExternalLink size={15} />
      </DocumentAction>
      <DocumentAction
        url={url}
        download
        name={d.name}
        className="docs-action-btn"
        aria-label={"Download " + d.name}
      >
        <Download size={15} />
      </DocumentAction>
    </>
  );
}
export function TimelineFile({ p, id }: { p: Project; id: string }) {
  const q = useFiles(p),
    { can } = useDelivery(),
    d = q.data?.find((x) => x.id === id);
  if (!can("view_files")) return null;
  return d ? (
    <div className="pj-row flex-wrap">
      <Actions p={p} d={d} />
    </div>
  ) : (
    <small>
      {q.isLoading
        ? "Checking file…"
        : q.isError
          ? "File unavailable"
          : "Deleted or unavailable"}
    </small>
  );
}
export function Files({ p, steps }: { p: Project; steps: ProjectStep[] }) {
  const [search, type] = useState("");
  const { can, request, refresh } = useDelivery(),
    q = useFiles(p),
    input = useRef<HTMLInputElement>(null),
    [busy, wait] = useState(false);
  async function change(f?: File, d?: Doc) {
    if (!f && !d) return;
    if (f && (!f.size || f.size > 20971520))
      return void toast.error("Select a non-empty file up to 20 MB.");
    if (d && !confirm(`Delete ${d.name} from this project?`)) return;
    wait(true);
    try {
      const body = { revision: p.revision, requestId: crypto.randomUUID() };
      if (f)
        await request(
          `${p.id}/documents?name=${encodeURIComponent(f.name)}&revision=${body.revision}&requestId=${body.requestId}`,
          "POST",
          f,
        );
      else await request(`${p.id}/documents/${d!.id}`, "DELETE", body);
      toast.success(f ? "Document uploaded" : "Document deleted");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await refresh();
      wait(false);
    }
  }
  return (
    <div
      style={{
        padding: "var(--sp-5)",
        display: "flex",
        flexDirection: "column",
        gap: "var(--sp-4)",
      }}
    >
      {can("upload_files") && (
        <div className="flex flex-wrap items-center gap-3">
          <input
            hidden
            type="file"
            ref={input}
            onChange={(e) => {
              change(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <UploadControl
            busy={busy}
            disabled={busy}
            choose={() => input.current?.click()}
            title="Upload a project document"
            stage={steps.find((t) => t.id === p.stageId)?.name}
            status={steps.find((t) => t.id === p.statusId)?.name}
          />
          <span className="note-time">Up to 20 MB per file</span>
        </div>
      )}
      {!can("view_files") && !can("delete_files") ? (
        <p>File viewing is restricted.</p>
      ) : q.isLoading ? (
        "Loading documents…"
      ) : q.isError ? (
        <button onClick={() => q.refetch()}>Unable to load files. Retry</button>
      ) : !q.data?.length ? (
        <EmptyDocuments>
          {can("upload_files")
            ? "Upload project deliverables, agreements or supporting files for this project."
            : "No documents have been added."}
        </EmptyDocuments>
      ) : (
        <>
          <HistorySearch
            placeholder="Search documents…"
            value={search}
            change={type}
          />
          <div className="docs-list">
            {q.data
              .filter((d) =>
                [d.name, d.uploader]
                  .join(" ")
                  .toLowerCase()
                  .includes(search.trim().toLowerCase()),
              )
              .map((d) => {
                const { Icon, className, label } = getFileTypeMeta(
                  d.mime,
                  d.name,
                );
                return (
                  <div className="docs-row" key={d.id}>
                    <span
                      className={"docs-file-icon " + className}
                      title={label}
                      aria-label={label}
                    >
                      <Icon size={17} strokeWidth={1.8} />
                    </span>
                    <div className="docs-info">
                      <div className="docs-name" title={d.name}>
                        {d.name}
                      </div>
                      <div className="docs-sub">
                        <span>{formatFileSize(d.size)}</span>
                        <span className="docs-dot">·</span>
                        <span>
                          {format(new Date(d.createdAt), "d MMM yyyy, h:mm a")}
                        </span>
                        <span className="docs-dot">·</span>
                        <span>{d.uploader}</span>
                      </div>
                    </div>
                    <div className="docs-actions">
                      {can("view_files") && <Actions p={p} d={d} />}
                      {can("delete_files") && (
                        <button
                          className="docs-action-btn is-danger"
                          aria-label={"Delete " + d.name}
                          title="Delete Document"
                          disabled={busy}
                          onClick={() => change(undefined, d)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            {!q.data.some((d) =>
              [d.name, d.uploader]
                .join(" ")
                .toLowerCase()
                .includes(search.trim().toLowerCase()),
            ) && <p>No matching documents</p>}
          </div>
        </>
      )}
    </div>
  );
}
