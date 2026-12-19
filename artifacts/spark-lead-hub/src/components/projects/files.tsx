import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Eye, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { Project } from "@workspace/api-client-react";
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
        <Eye size={16} /> View
      </DocumentAction>
      <DocumentAction
        url={url}
        download
        name={d.name}
        className="docs-action-btn"
        aria-label={"Download " + d.name}
      >
        <Download size={16} /> Download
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
export function Files({ p }: { p: Project }) {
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
    <div className="pj-stack">
      {can("upload_files") && (
        <>
          <input
            hidden
            type="file"
            ref={input}
            onChange={(e) => {
              change(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Upload size={15} />
            {busy ? "Working…" : "Upload document"}
          </button>
          <small>Project files only · up to 20 MB each</small>
        </>
      )}
      {!can("view_files") && !can("delete_files") ? (
        <p>File viewing is restricted.</p>
      ) : q.isLoading ? (
        "Loading documents…"
      ) : q.isError ? (
        <button onClick={() => q.refetch()}>Unable to load files. Retry</button>
      ) : !q.data?.length ? (
        "No project documents yet."
      ) : (
        q.data.map((d) => {
          const { Icon, className } = getFileTypeMeta(d.mime, d.name);
          return (
            <div className="pj-box pj-stack" key={d.id}>
              <div className="pj-row">
                <span className={"docs-file-icon " + className}>
                  <Icon size={18} />
                </span>
                <strong style={{ minWidth: 0 }}>{d.name}</strong>
              </div>
              <small>
                {formatFileSize(d.size)} · {d.uploader} ·{" "}
                {new Date(d.createdAt).toLocaleString("en-IN")}
              </small>
              <div className="pj-row flex-wrap">
                {can("view_files") && <Actions p={p} d={d} />}
                {can("delete_files") && (
                  <button
                    className="docs-action-btn is-danger"
                    disabled={busy}
                    onClick={() => change(undefined, d)}
                  >
                    <Trash2 size={15} /> Delete
                  </button>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
