import { failureMessage, responseMessage } from "@/lib/feedback";
import { useState, useRef, useEffect } from "react";
import {
  GitBranch, CircleDot, File, FileText, FileSpreadsheet, FileImage, FileVideo, FileAudio, FileArchive,
  Presentation, CloudUpload, Trash2, ExternalLink, Download, Loader2, FolderOpen,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "./auth-provider";
import { toast } from "sonner";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { getGetLeadActivitiesQueryKey } from "@workspace/api-client-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
const API_BASE = `${BASE_URL}/api`;
const STORAGE_BASE = `${BASE_URL}/api/storage`;

export { DocumentAction } from './document-action';
import { DocumentAction } from './document-action';

export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileTypeMeta(
  mimeType: string | null | undefined,
  fileName: string | null | undefined,
): { Icon: LucideIcon; className: string; label: string } {
  const mime = (mimeType || "").toLowerCase();
  const ext = (fileName || "").split(".").pop()?.toLowerCase() || "";

  if (mime === "application/pdf" || ext === "pdf")
    return { Icon: FileText, className: "ft-pdf", label: "PDF document" };
  if (mime.includes("word") || mime.includes("msword") || ["doc", "docx", "rtf", "odt"].includes(ext))
    return { Icon: FileText, className: "ft-doc", label: "Word document" };
  if (mime.includes("sheet") || mime.includes("excel") || mime === "text/csv" || ["xls", "xlsx", "csv", "ods"].includes(ext))
    return { Icon: FileSpreadsheet, className: "ft-sheet", label: "Spreadsheet" };
  if (mime.includes("presentation") || mime.includes("powerpoint") || ["ppt", "pptx", "odp"].includes(ext))
    return { Icon: Presentation, className: "ft-slides", label: "Presentation" };
  if (mime.startsWith("image/") || ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(ext))
    return { Icon: FileImage, className: "ft-image", label: "Image" };
  if (mime.startsWith("video/") || ["mp4", "mov", "webm", "avi", "mkv"].includes(ext))
    return { Icon: FileVideo, className: "ft-video", label: "Video" };
  if (mime.startsWith("audio/") || ["mp3", "wav", "ogg", "m4a", "flac"].includes(ext))
    return { Icon: FileAudio, className: "ft-audio", label: "Audio" };
  if (mime.includes("zip") || mime.includes("archive") || mime.includes("compressed") || ["zip", "rar", "7z", "tar", "gz"].includes(ext))
    return { Icon: FileArchive, className: "ft-archive", label: "Archive" };
  return { Icon: File, className: "ft-file", label: "File" };
}

interface Document {
  id: string;
  leadId: string;
  fileName: string;
  fileUrl: string;
  fileSize?: number | null;
  mimeType?: string | null;
  uploadedAt: string;
  uploadedBy?: string | null;
  uploaderName?: string | null;
  stage?: string | null;
  status?: string | null;
  noteId?: string | null;
}

interface DocumentsTabProps {
  leadId: string;
  leadStageName?: string | null;
  leadStatusName?: string | null;
  token: string;
}

function useLeadDocuments(leadId: string, token: string) {
  const [docs, setDocs] = useState<Document[]>([]);
  const [state, setState] = useState<'loading'|'ready'|'error'>('loading');
  const [retry, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    fetch(`${API_BASE}/leads/${leadId}/documents`, {
      signal: controller.signal, headers: { Authorization: `Bearer ${token}` },
    }).then(async res => {
      if (!res.ok) throw new Error();
      const rows = await res.json();
      if (controller.signal.aborted) return;
      setDocs(rows);
      setState('ready');
    }).catch(() => { if (!controller.signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [leadId, token, retry]);
  return { docs, setDocs, state, retry: () => refresh(n => n+1) };
}

export function DocumentsTab({ leadId, leadStageName, leadStatusName, token }: DocumentsTabProps) {
  const canEdit = useAuth().hasPermission("leads", "update");
  const { docs, setDocs, state, retry } = useLeadDocuments(leadId, token);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  // Keep the Timeline tab and any cached documents queries in sync
  const invalidateRelated = () => {
    queryClient.invalidateQueries({ queryKey: getGetLeadActivitiesQueryKey(leadId) });
    queryClient.invalidateQueries({ queryKey: [`/api/leads/${leadId}/documents`] });
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    let successCount = 0;
    let errorCount = 0;
    let failure = "";

    for (const file of Array.from(files)) {
      try {
        // Step 1: Get presigned URL
        const urlRes = await fetch(`${STORAGE_BASE}/uploads/request-url`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: file.name,
            size: file.size,
            contentType: file.type || "application/octet-stream",
          }),
        });

        if (!urlRes.ok) throw new Error(responseMessage(urlRes.status, await urlRes.json().catch(() => null), "upload lead documents"));
        const { uploadURL, objectPath } = await urlRes.json();

        // Step 2: Upload to GCS
        const uploadRes = await fetch(uploadURL, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": file.type || "application/octet-stream" },
        });

        if (!uploadRes.ok) throw new Error("Upload failed");

        // Step 3: Save document record
        const serveUrl = `${STORAGE_BASE}${objectPath}`;
        const docRes = await fetch(`${API_BASE}/leads/${leadId}/documents`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fileName: file.name,
            fileUrl: serveUrl,
            fileSize: file.size,
            mimeType: file.type || null,
            stage: leadStageName || null,
            status: leadStatusName || null,
          }),
        });

        if (!docRes.ok) throw new Error(responseMessage(docRes.status, await docRes.json().catch(() => null), "save this document"));
        const newDoc = await docRes.json();
        setDocs((prev) => [newDoc, ...prev]);
        successCount++;
      } catch (err) {
        failure = err instanceof Error && err.name === "Error" ? err.message : failureMessage(err);
        errorCount++;
      }
    }

    if (successCount > 0) {
      toast.success(`${successCount} file${successCount > 1 ? "s" : ""} uploaded`);
      invalidateRelated();
    }
    if (errorCount > 0) toast.error(`${errorCount} file${errorCount > 1 ? "s" : ""} failed to upload. ${failure}`);

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleDelete = async (docId: string) => {
    setDeletingId(docId);
    try {
      const res = await fetch(`${API_BASE}/leads/${leadId}/documents/${docId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setDocs((prev) => prev.filter((d) => d.id !== docId));
        toast.success("Document deleted");
        invalidateRelated();
      } else {
        toast.error(responseMessage(res.status, await res.json().catch(() => null), "delete this document"));
      }
    } catch (error) {
      toast.error(failureMessage(error));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div style={{ padding: "var(--sp-5)", display: "flex", flexDirection: "column", gap: "var(--sp-4)" }}>

      {/* Upload button */}
      {canEdit && <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--sp-3)" }}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: "none" }}
          onChange={handleFileSelect}
          accept="*/*"
        />
        <button
          className="btn btn-primary btn-sm"
          onClick={() => fileInputRef.current?.click()}
          disabled={!canEdit || uploading || state !== "ready"}
          type="button"
          title="Upload files to this lead"
          style={{ display: "flex", alignItems: "center", gap: 6 }}
        >
          {uploading ? <Loader2 size={14} className="spin" /> : <CloudUpload size={15} />}
          {uploading ? "Uploading…" : "Upload Files"}
        </button>
        {/* Context chips — what stage/status will be tagged on uploaded files */}
        {(leadStageName || leadStatusName) && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {leadStageName && (
              <span className="docs-context-chip is-stage"><GitBranch size={12} /> {leadStageName}</span>
            )}
            {leadStatusName && (
              <span className="docs-context-chip is-status"><CircleDot size={12} /> {leadStatusName}</span>
            )}
          </div>
        )}
      </div>}

      {/* Document list */}
      {state === 'error' ? (
        <div role="alert">Cannot load documents. Check your access or <button className="btn btn-secondary" onClick={retry}>Retry</button></div>
      ) : state === 'loading' ? (
        <div style={{ padding: "var(--sp-8)", textAlign: "center", color: "var(--text-muted)" }}>
          <Loader2 size={16} className="spin" style={{ marginBottom: 4 }} />
          <div>Loading documents…</div>
        </div>
      ) : docs.length === 0 ? (
        <div style={{
          padding: "var(--sp-10)", textAlign: "center",
          color: "var(--text-muted)", display: "flex", flexDirection: "column",
          alignItems: "center", gap: "var(--sp-3)",
        }}>
          <FolderOpen size={32} style={{ opacity: 0.22 }} />
          <div style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--text-secondary)" }}>No documents uploaded yet</div>
          <div style={{ fontSize: "var(--text-xs)", maxWidth: 240, lineHeight: 1.5 }}>
            {canEdit ? "Upload proposals, agreements, or supporting files for this lead." : "No documents have been added."}
          </div>
        </div>
      ) : (
        <div className="docs-list">
          {docs.map((doc) => {
            const { Icon, className, label } = getFileTypeMeta(doc.mimeType, doc.fileName);
            return (
              <div key={doc.id} className="docs-row">
                <span className={`docs-file-icon ${className}`} title={label} aria-label={label}>
                  <Icon size={17} strokeWidth={1.8} />
                </span>
                <div className="docs-info">
                  <div className="docs-name" title={doc.fileName}>{doc.fileName}</div>
                  <div className="docs-sub">
                    {doc.stage && (
                      <span className="docs-chip is-stage"><GitBranch size={12} /> {doc.stage}</span>
                    )}
                    {doc.status && (
                      <span className="docs-chip is-status"><CircleDot size={12} /> {doc.status}</span>
                    )}
                    {(doc.stage || doc.status) && doc.fileSize && (
                      <span className="docs-dot">·</span>
                    )}
                    {doc.fileSize && <span>{formatFileSize(doc.fileSize)}</span>}
                    <span className="docs-dot">·</span>
                    <span>{format(new Date(doc.uploadedAt), "d MMM yyyy, h:mm a")}</span>
                    {doc.uploaderName && (
                      <>
                        <span className="docs-dot">·</span>
                        <span>{doc.uploaderName}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="docs-actions">
                  <DocumentAction
                    url={doc.fileUrl} name={doc.fileName}
                    className="docs-action-btn"
                    title="View Document"
                    aria-label={`View ${doc.fileName}`}
                  >
                    <ExternalLink size={15} />
                  </DocumentAction>
                  <DocumentAction
                    url={doc.fileUrl} name={doc.fileName}
                    download
                    className="docs-action-btn"
                    title="Download Document"
                    aria-label={`Download ${doc.fileName}`}
                  >
                    <Download size={15} />
                  </DocumentAction>
                  {canEdit && <button
                    className="docs-action-btn is-danger"
                    onClick={() => { if (window.confirm(`Delete ${doc.fileName}?`)) handleDelete(doc.id); }}
                    disabled={!canEdit || deletingId === doc.id}
                    title="Delete Document"
                    aria-label={`Delete ${doc.fileName}`}
                    type="button"
                  >
                    {deletingId === doc.id ? <Loader2 size={15} className="spin" /> : <Trash2 size={15} />}
                  </button>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
