import { DrawerBackdrop, DrawerClose, StageBadge, DrawerTab, ActivityEntry, ActivityNote, NoteAuthor, NoteComposer, NoteDate, HistorySearch } from "./drawer-presentation";
import { useCompanyOptions, useServiceOptions } from "@/hooks/use-master-options";
import { failureMessage } from "@/lib/feedback";
import {ExpandableText} from "./expandable-text";
import {useDelivery} from './projects/data';
import {useQuery} from '@tanstack/react-query';
import { calendarDate } from "@/lib/utils";
import * as apiKeys from "@workspace/api-client-react";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  useGetLead, useUpdateLead, useGetLeadNotes, useAddLeadNote,
  useDeleteLeadNote, useGetLeadActivities, useDeleteLead,
  useGetServiceCompanies, getGetLeadsQueryKey,
  getGetLeadActivitiesQueryKey, getGetLeadQueryKey,
  useGetLeadFollowers, useFollowLead, useUnfollowLead,
  getGetLeadFollowersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow, addDays } from "date-fns";
import { formatFullDate } from "@/lib/utils";
import {
  GitBranch, Check, Send, Clock, Trash2, X, ChevronDown,
  FileText, MessageSquare, History, Copy, CalendarClock, Search, AlertTriangle,
  TrendingUp, Folder, Users, UserPlus, UserMinus, Eye, Download, ExternalLink,
} from "lucide-react";
import { DocumentsTab, DocumentAction } from "./documents-tab";
import { useLocation } from "wouter";
import { useUserMap } from "@/hooks/use-user-map";
import { useAuth, PermissionCheck } from "./auth-provider";
import { toast } from "sonner";
import { usePipelineStages } from "@/hooks/use-pipeline";
import { PipelineProgressBar } from "./stage-status-select";
import { CustomSelect } from "./custom-select";
import { LeadTypeBadge } from "./lead-type-badge";
import { leadTypeSelectOptions } from "@/lib/lead-type-config";

// ─── Helpers ──────────────────────────────────────────
function getDefaultFollowUpDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().split("T")[0];
}

function formatCurrency(val: string | number | null | undefined): string {
  if (val === null || val === undefined || val === "") return "—";
  const raw = typeof val === "string" ? parseFloat(val.replace(/[^0-9.]/g, "")) : val;
  if (isNaN(raw)) return String(val);
  const num = Math.round(raw);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)}Cr`;
  if (num >= 100000)   return `₹${(num / 100000).toFixed(2)}L`;
  if (num >= 1000)     return `₹${(num / 1000).toFixed(1)}K`;
  return `₹${num.toLocaleString("en-IN")}`;
}

function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}


// ─── Timeline field-label & value-resolution helpers ──
const FIELD_LABELS: Record<string, string> = {
  dealHandler:      "Deal Handler",
  leadOwner:        "Lead Owner",
  serviceId:        "Service",
  company:          "Company",
  companyId:        "Company",
  pipelineStatusId: "Status",
  pipelineStageId:  "Stage",
  dealValue:        "Deal Value",
  leadType:         "Lead Type",
  leadName:         "Lead Name",
  leadReference:    "Lead Reference",
  followUpDate:     "Follow-up Date",
  notes:            "Notes",
};

function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase());
}

function resolveValue(
  field: string,
  raw: string | null | undefined,
  resolveName: (id?: string | null) => string,
  services: any[],
  companies: any[],
  allStatuses: any[],
  allStages: any[],
): string {
  if (raw === null || raw === undefined || raw === "") return "—";
  switch (field) {
    case "dealHandler":
    case "leadOwner":
      return resolveName(raw);
    case "serviceId":
      return services.find((s: any) => s.id === raw)?.name || raw;
    case "company":
    case "companyId":
      return companies.find((c: any) => c.id === raw)?.name || raw;
    case "pipelineStatusId":
      return allStatuses.find((s: any) => s.id === raw)?.displayName || raw;
    case "pipelineStageId":
      return allStages.find((s: any) => s.id === raw)?.displayName || raw;
    case "dealValue": {
      const num = Number(raw);
      return isNaN(num) ? raw : formatCurrency(num);
    }
    default:
      return raw;
  }
}

// ─── Company chip multi-select ────────────────────────
function CompanyChipSelect({
  serviceId,
  selectedCompanyIds,
  onToggle,
}: {
  serviceId: string;
  selectedCompanyIds: string[];
  onToggle: (id: string) => void;
}) {
  const canReadServices = useAuth().hasPermission("services", "read");
  const { data: companies = [] } = useGetServiceCompanies(serviceId, {
    query: { queryKey: apiKeys.getGetServiceCompaniesQueryKey(serviceId), enabled: canReadServices && !!serviceId },
  });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const selectedCompanies = companies.filter((c) => selectedCompanyIds.includes(c.id));
  const unselected = companies.filter((c) => !selectedCompanyIds.includes(c.id));

  if (!serviceId) {
    return (
      <div className="company-chip-select" style={{ cursor: "default" }}>
        <span className="company-chip-empty">Select a service first</span>
      </div>
    );
  }

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <div
        className={`company-chip-select ${open ? "open" : ""}`}
        onClick={() => companies.length > 0 && setOpen((v) => !v)}
        style={{ cursor: companies.length > 0 ? "pointer" : "default" }}
      >
        {selectedCompanies.map((c) => (
          <span key={c.id} className="company-chip">
            {c.name}
            <button
              className="company-chip-x"
              onClick={(e) => { e.stopPropagation(); onToggle(c.id); }}
              title={`Remove ${c.name}`}
            >×</button>
          </span>
        ))}
        {selectedCompanies.length === 0 && (
          <span className="company-chip-empty">
            {companies.length === 0 ? "No companies linked to this service" : "Click to select companies…"}
          </span>
        )}
        {companies.length > 0 && (
          <ChevronDown
            size={14}
            style={{
              marginLeft: "auto",
              color: "var(--text-muted)",
              flexShrink: 0,
              transform: open ? "rotate(180deg)" : "none",
              transition: "transform 150ms ease",
            }}
          />
        )}
      </div>
      {open && companies.length > 0 && (
        <div className="company-select-dropdown" style={{ position: "absolute", top: "calc(100% + 4px)", left: 0, right: 0 }}>
          {companies.map((c) => {
            const isSelected = selectedCompanyIds.includes(c.id);
            return (
              <button
                key={c.id}
                className={`company-select-option ${isSelected ? "selected" : ""}`}
                onClick={() => onToggle(c.id)}
              >
                {c.name}
                {isSelected && <Check size={13} style={{ marginLeft: "auto", flexShrink: 0 }} />}
              </button>
            );
          })}
          {unselected.length === 0 && selectedCompanies.length === companies.length && (
            <div style={{ padding: "8px 10px", fontSize: "var(--text-xs)", color: "var(--text-muted)", textAlign: "center" }}>
              All companies selected
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Notes section ────────────────────────────────────
function NotesSection({ leadId, targetNoteId }: { leadId: string; targetNoteId?:string }) {
  const history = useGetLeadNotes(leadId);
  const targetRef = useRef<HTMLDivElement>(null);
  const reached = useRef(false);
  const [highlighted, setHighlighted] = useState<string>();
  // Separate from the navigation effect: refetches must not reset the clock.
  useEffect(() => {
    if (!highlighted) return;
    const timer = window.setTimeout(() => setHighlighted(undefined), 5800);
    return () => window.clearTimeout(timer);
  }, [highlighted]);
  // Never flash a previously cached note while checking a targeted link.
  const checkingTarget = !!targetNoteId && !reached.current && history.fetchStatus !== 'idle';
  const notes = history.isError || checkingTarget ? undefined : history.data;
  const [missing,setMissing]=useState(false);
  const queryClient    = useQueryClient();
  const { user, token } = useAuth();
  const [newNote, setNewNote]     = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const defaultFollowUpDate = format(addDays(new Date(), 2), "yyyy-MM-dd");
  const [followUpDate, setFollowUpDate] = useState(defaultFollowUpDate);
  const submittingRef  = useRef(false);

  const addMutation = useAddLeadNote({
    mutation: {
      onError: error => toast.error(failureMessage(error,"add a note")),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [`/api/leads/${leadId}/notes`] });
        queryClient.invalidateQueries({ queryKey: getGetLeadActivitiesQueryKey(leadId || "") });
        queryClient.invalidateQueries({ queryKey: getGetLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLeadQueryKey(leadId) });
        setNewNote("");
        setFollowUpDate(defaultFollowUpDate);
      },
    },
  });
  const deleteMutation = useDeleteLeadNote({
    mutation: {
      onError: error => toast.error(failureMessage(error,"delete this note")),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: [`/api/leads/${leadId}/notes`] });
        queryClient.invalidateQueries({ queryKey: getGetLeadActivitiesQueryKey(leadId || "") });
        queryClient.invalidateQueries({ queryKey: getGetLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetLeadQueryKey(leadId) });
      },
    },
  });

  const handleAddNote = () => {
    if (!newNote.trim() || submittingRef.current || addMutation.isPending) return;
    submittingRef.current = true;
    addMutation.mutate(
      { id: leadId, data: { content: newNote, stageContext: null, followUpDate: followUpDate || null } as any },
      { onSettled: () => { submittingRef.current = false; } },
    );
  };

  // The API orders by creation time and UUID ascending, retaining sub-ms precision.
  const allNotes = (notes || []).slice().reverse();
  useEffect(()=>{
    if (!targetNoteId || reached.current || history.isFetching || !notes) return;
    if (noteSearch) { setNoteSearch(''); return; }
    const item=targetRef.current;
    if(!item){
      reached.current=true;
      setMissing(true);
      void queryClient.invalidateQueries({queryKey:getGetLeadsQueryKey()});
      return;
    }
    const body=item.closest<HTMLElement>('.sheet-body');
    if(!body)return;
    let cancelled = false;
    const frame=requestAnimationFrame(()=>{
      const observer=new IntersectionObserver(entries=>{
        if(cancelled || reached.current || !entries.some(entry=>entry.isIntersecting))return;
        observer.disconnect();
        reached.current=true;
        item.focus({preventScroll:true});
        setHighlighted(targetNoteId);
      },{root:body});
      body.scrollTop+=item.getBoundingClientRect().top-body.getBoundingClientRect().top-16;
      observer.observe(item);
      stop=()=>observer.disconnect();
    });
    let stop=()=>{};
    return ()=>{cancelled = true;cancelAnimationFrame(frame);stop()};
  },[targetNoteId,notes,history.isFetching,noteSearch,queryClient]);
  const filteredNotes = noteSearch.trim()
    ? allNotes.filter((n) => n.content.toLowerCase().includes(noteSearch.toLowerCase()))
    : allNotes;

  return (
    <div className="notes-tab">
      {/* Input area */}
      <PermissionCheck resource="leads" action="create"><NoteComposer input={
        <textarea
          className="notes-textarea"
          placeholder="Type a new note…"
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          rows={3}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !addMutation.isPending) handleAddNote();
          }}
        />
        }>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", minWidth: 0, gap: "var(--sp-2)" }}>
            <NoteDate aria-label="Note follow-up date" value={followUpDate} onChange={e=>setFollowUpDate(e.target.value)} day={followUpDate ? formatFullDate(followUpDate) : undefined} title={followUpDate ? formatFullDate(followUpDate) : "Follow-up date for this note"}/>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)", marginLeft: "auto" }}>
            <span className="notes-hint">⌘ + Enter to submit</span>
            <button
              className="btn btn-primary btn-sm"
              onClick={handleAddNote}
              disabled={!newNote.trim() || addMutation.isPending}
              type="button"
            >
              <Send size={13} /> {addMutation.isPending ? "Adding…" : "Add Note"}
            </button>
          </div>
      </NoteComposer>
      </PermissionCheck>
      {/* Search bar */}
      {allNotes.length > 0 && (
        <HistorySearch value={noteSearch} change={setNoteSearch} placeholder="Search notes…"/>
      )}

      {/* Notes list */}
      <div className="notes-list">
        {missing && <p role="status">This note is no longer available. The list has been refreshed.</p>}
        {history.isError ? <button className="btn btn-secondary" onClick={()=>void history.refetch()}>Unable to load notes · Retry</button> :
          history.isPending || checkingTarget ? <p role="status">Loading notes…</p> : filteredNotes.length === 0 ? (
          <div className="empty-state" style={{ padding: "var(--sp-10) var(--sp-6)" }}>
            <div className="empty-state-icon"><MessageSquare size={20} /></div>
            <div className="empty-state-title">{noteSearch ? "No matching notes" : "No notes yet"}</div>
            <div className="empty-state-desc">{noteSearch ? "Try a different search term" : "Add context, follow-up reminders, or any notes about this lead"}</div>
          </div>
        ) : (
          filteredNotes.map((n) => (
            <div key={n.id} className={highlighted === n.id ? "note-item fu-target" : "note-item"} data-note-id={n.id} ref={targetNoteId===n.id?targetRef:undefined} tabIndex={targetNoteId===n.id?-1:undefined}>
              <div className="note-header">
                <NoteAuthor name={n.authorName} stamp={targetNoteId ? new Date(n.createdAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' IST' : format(new Date(n.createdAt), "MMM d, h:mm a")}/>
                <div style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}>
                  {(n as any).followUpDate && (
                    <span style={{
                      display: "inline-flex", alignItems: "center", gap: 4,
                      fontSize: "var(--text-xs)", fontWeight: 600,
                      color: "hsl(30 95% 62%)",
                      background: "hsl(30 95% 62% / 0.12)",
                      border: "1px solid hsl(30 95% 62% / 0.25)",
                      borderRadius: 5, padding: "2px 8px",
                      whiteSpace: "nowrap",
                    }}>
                      <CalendarClock size={11} />
                      Follow-up: {formatFullDate((n as any).followUpDate)}
                    </span>
                  )}
                  {n.userId === user?.id && (
                    <div className="note-actions">
                      <button
                        className="icon-btn"
                        onClick={() => deleteMutation.mutate({ id: leadId, noteId: n.id })}
                        title="Delete note"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <ExpandableText className="note-content" text={n.content}/>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ─── Document activity payload helpers ────────────────
type DocActivityPayload = {
  docId?: string;
  fileName?: string;
  fileUrl?: string;
  stage?: string | null;
};

function parseDocPayload(raw: string | null | undefined): DocActivityPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// ─── Document timeline entry (view/download actions) ──
function DocTimelineEntry({
  actorName,
  verb,
  payload,
  isDocDeleted, canSeeFiles,
}: {
  canSeeFiles: boolean;
  actorName: string | null | undefined;
  verb: "uploaded" | "deleted";
  payload: DocActivityPayload;
  isDocDeleted: boolean;
}) {
  const isDeleted = verb === "deleted" || isDocDeleted;
  const url = !isDocDeleted && payload.fileUrl ? payload.fileUrl : null;
  return (
    <>
      <strong>{actorName}</strong> {verb === "uploaded" ? "uploaded" : "deleted"} a document
      <div className={`doc-timeline-card ${isDeleted ? "is-deleted" : ""}`.trim()}>
        <FileText size={14} className="doc-timeline-icon" />
        <div className="doc-timeline-meta">
          <span className="doc-timeline-name" title={payload.fileName || "Document"}>
            {payload.fileName || "Document"}
            {verb === "uploaded" && isDocDeleted && (
              <span className="doc-timeline-deleted-tag">Deleted</span>
            )}
          </span>
          {payload.stage && (
            <span className="doc-timeline-stage"><GitBranch size={12} /> {payload.stage}</span>
          )}
        </div>
        {canSeeFiles && verb === "uploaded" && (
          <div className="doc-timeline-actions">
            {url ? (
              <>
                <DocumentAction
                  url={url} name={payload.fileName || "Document"}
                  className="doc-timeline-btn"
                  title="View document"
                >
                  <ExternalLink size={12} />
                  <span className="doc-timeline-btn-label">View</span>
                </DocumentAction>
                <DocumentAction
                  url={url} name={payload.fileName || "Document"}
                  download
                  className="doc-timeline-btn"
                  title="Download document"
                >
                  <Download size={12} />
                  <span className="doc-timeline-btn-label">Download</span>
                </DocumentAction>
              </>
            ) : (
              <span
                className="doc-timeline-btn is-disabled"
                title="This document has been deleted."
                aria-disabled="true"
              >
                <ExternalLink size={12} />
                <span className="doc-timeline-btn-label">View</span>
              </span>
            )}
          </div>
        )}
      </div>
    </>
  );
}

// ─── Activity log ─────────────────────────────────────
function ActivityLog({ leadId }: { leadId: string }) {
  const { data: activities }       = useGetLeadActivities(leadId);
  const { resolveName }            = useUserMap();
  const services = useServiceOptions();
  const companies = useCompanyOptions();
  const { data: stages = [] }      = usePipelineStages();
  const allStatuses                = (stages as any[]).flatMap((s: any) => s.statuses ?? []);

  const resolve = (field: string, raw: string | null | undefined) =>
    resolveValue(field, raw, resolveName, services, companies, allStatuses, stages);

  const uniqueActivities = activities
    ? Array.from(new Map(activities.filter((a) => a.id).map((a) => [a.id, a])).values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];

  if (!uniqueActivities.length) return null;

  return (
    <div className="activity-log">
      <div className="activity-log-title">Activity Log</div>
      {uniqueActivities.map((a) => (
        <div key={a.id} className="activity-item">
          <div className="activity-avatar">{(a.actorName || "?")[0].toUpperCase()}</div>
          <div className="activity-content">
            <div className="activity-action">
              {a.action === "note_added" ? (
                <>
                  <strong>{a.actorName}</strong> added a note
                  {a.noteContent && (
                    <div style={{ marginTop: 4, padding: "4px 8px", background: "hsl(220 20% 12%)", borderRadius: 4, fontSize: "var(--text-xs)", color: "var(--text-secondary)", fontStyle: "italic", lineHeight: 1.4 }}>
                      "{a.noteContent}"
                    </div>
                  )}
                  {a.newValue && (
                    <div style={{ marginTop: 4 }}>
                      <span style={{ display: "inline-block", padding: "2px 7px", borderRadius: 4, fontSize: "var(--text-xs)", background: "hsl(35 100% 50% / 0.12)", color: "hsl(35 100% 62%)", border: "1px solid hsl(35 100% 50% / 0.25)" }}>
                        <CalendarClock size={12} aria-hidden="true" /> Follow-up: {format(calendarDate(a.newValue), "MMM d, yyyy")}
                      </span>
                    </div>
                  )}
                </>
              ) : a.fieldName ? (
                <>
                  Updated <strong>{fieldLabel(a.fieldName)}</strong> from{" "}
                  <em style={{ opacity: 0.7 }}>{resolve(a.fieldName, a.oldValue) || "none"}</em> →{" "}
                  <span className="action-tag">{resolve(a.fieldName, a.newValue)}</span>
                </>
              ) : (
                <><strong>{a.actorName}</strong> created this lead</>
              )}
            </div>
            <div className="activity-time">
              <Clock size={10} style={{ display: "inline", marginRight: 3, verticalAlign: "middle" }} />
              {formatDistanceToNow(new Date(a.createdAt), { addSuffix: true })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Details tab ──────────────────────────────────────
function DetailsTab({
  lead,
  localStageId,
  localStatusId,
  localServiceId,
  localCompanyIds,
  onStageChange,
  onStatusChange,
  onServiceChange,
  onCompanyToggle,
  handleUpdate,
  stages,
  users,
  pendingLostStatusId,
  localKillReason,
  setLocalKillReason,
  killReasonError,
  onConfirmLost,
  onCancelPendingLost,
  onKillReasonSave,
}: any) {
  const { hasPermission } = useAuth();
  const services = useServiceOptions();
  if (!hasPermission('leads','update')) {
    const name = (id: string) => users.find((u: any) => u.id === id)?.displayName ?? (id ? 'Unavailable' : 'Unassigned');
    const fields = [
      ['Stage', lead.stageName], ['Status', lead.statusName], ['Lead name',lead.leadName], ['Lead reference',lead.company],
      ['Lead type',lead.leadType], ['Deal value (₹)',lead.dealValue], ['Description',lead.description],
      ['Email',lead.contactEmail], ['Phone',lead.phone], ['Service',lead.serviceName],
      ['Companies',lead.companies?.map((c:any)=>c.name).join(', ')], ['Lead owner',name(lead.leadOwner)],
      ['Deal handler',name(lead.dealHandler)], ['Next action',lead.nextAction],
      ...(lead.statusIsWon ? [['Final closed value (₹)',lead.finalValue],['Closure note',lead.closureNote]] : []),
      ...(lead.statusIsLost ? [['Loss reason',lead.leadKillReason]] : []),
    ];
    return <div className="details-section"><dl className="lead-read-fields">
      {fields.map(([label,value]) => <div key={label}><dt className="field-label">{label}</dt><dd>{value ?? '—'}</dd></div>)}
    </dl><FollowersSection leadId={lead.id} ownerId={lead.leadOwner} handlerId={lead.dealHandler} /></div>;
  }
  const selectedStage = stages.find((s: any) => s.id === localStageId) ?? null;
  const availableStatuses = selectedStage?.statuses?.filter((s: any) => s.isActive) ?? [];

  const isCurrentlyLost = lead.statusIsLost === true && !pendingLostStatusId;
  const showKillReason = isCurrentlyLost || !!pendingLostStatusId;

  return (
    <div className="details-section">

      {/* ── Section: Pipeline ── */}
      <div>
        <div className="details-section-label">Pipeline Stage &amp; Status</div>
        <div className="details-row">
          <div className="form-field">
            <label className="field-label">Stage</label>
            <CustomSelect
              value={localStageId}
              placeholder="Select stage…"
              onChange={onStageChange}
              options={stages.filter((s: any) => s.isActive).map((s: any) => ({
                value: s.id,
                label: s.displayName,
                color: s.color,
              }))}
            />
          </div>
          <div className="form-field">
            <label className="field-label">Status</label>
            <CustomSelect
              value={localStatusId}
              placeholder={localStageId ? "Select status…" : "Pick stage first…"}
              disabled={!localStageId}
              onChange={onStatusChange}
              options={availableStatuses.map((s: any) => ({
                value: s.id,
                label: s.displayName,
                color: s.color,
              }))}
            />
          </div>
        </div>

        {/* ── Kill Reason (shows when status is Lost or pending Lost) ── */}
        {showKillReason && (
          <div style={{
            marginTop: "var(--sp-3)",
            background: "hsl(0 70% 50% / 0.06)",
            border: `1px solid ${killReasonError ? "hsl(0 70% 55% / 0.6)" : "hsl(0 70% 55% / 0.25)"}`,
            borderRadius: 10,
            padding: "var(--sp-4)",
          }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 6,
              fontSize: "var(--text-xs)", fontWeight: 700, letterSpacing: "0.06em",
              color: "hsl(0 70% 60%)", textTransform: "uppercase",
              marginBottom: "var(--sp-2)",
            }}>
              <AlertTriangle size={12} />
              {pendingLostStatusId ? "Why is this lead being closed as lost?" : "Kill Reason"}
              {pendingLostStatusId && (
                <span style={{ color: "hsl(0 70% 60%)", marginLeft: 2 }}>*</span>
              )}
            </div>
            <textarea
              className="field-input"
              value={localKillReason}
              onChange={(e) => {
                setLocalKillReason(e.target.value);
              }}
              onBlur={isCurrentlyLost ? (e) => onKillReasonSave(e.target.value) : undefined}
              placeholder="e.g. Budget constraints, went with competitor, project cancelled…"
              rows={3}
              style={{
                resize: "vertical", minHeight: "68px",
                fontFamily: "inherit", lineHeight: 1.5,
                borderColor: killReasonError ? "hsl(0 70% 55% / 0.7)" : undefined,
              }}
            />
            {killReasonError && (
              <p style={{ fontSize: "var(--text-xs)", color: "hsl(0 70% 60%)", marginTop: "var(--sp-1)", marginBottom: 0 }}>
                A kill reason is required to close this lead as lost.
              </p>
            )}
            {pendingLostStatusId && (
              <div style={{ display: "flex", gap: "var(--sp-2)", marginTop: "var(--sp-3)" }}>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={onConfirmLost}
                  style={{ flex: 1 }}
                  type="button"
                >
                  Confirm Closed — Lost
                </button>
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={onCancelPendingLost}
                  type="button"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Won Closure Panel ── */}
        {lead.statusIsWon && (
          <div style={{
            marginTop: "var(--sp-3)",
            background: "hsl(145 65% 42% / 0.07)",
            border: "1px solid hsl(145 65% 42% / 0.30)",
            borderRadius: 10,
            padding: "var(--sp-4)",
          }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 6,
              fontSize: "var(--text-xs)", fontWeight: 700, letterSpacing: "0.06em",
              color: "hsl(145 65% 52%)", textTransform: "uppercase",
              marginBottom: "var(--sp-3)",
            }}>
              <TrendingUp size={12} />
              Won — Closure Details
            </div>

            <div className="details-row" style={{ marginBottom: "var(--sp-3)" }}>
              <div className="form-field">
                <label className="field-label">Final Closed Value (₹)</label>
                <input
                  className="field-input"
                  type="number"
                  key={lead.id + "-finalValue"}
                  defaultValue={lead.finalValue ?? lead.dealValue ?? ""}
                  onBlur={(e) => handleUpdate("finalValue", e.target.value || null)}
                  placeholder="e.g. 480000"
                  style={{ borderColor: "hsl(145 65% 42% / 0.45)" }}
                />
                {lead.finalValue && lead.dealValue && Number(lead.finalValue) !== Number(lead.dealValue) && (
                  <div style={{
                    fontSize: "var(--text-xs)", marginTop: "var(--sp-1)",
                    display: "flex", alignItems: "center", gap: 6,
                  }}>
                    <span style={{ color: "var(--text-muted)", textDecoration: "line-through" }}>
                      Original: {formatCurrency(lead.dealValue)}
                    </span>
                    {Number(lead.finalValue) > Number(lead.dealValue) ? (
                      <span style={{ color: "hsl(145 65% 52%)", fontWeight: 700 }}>
                        ▲ {formatCurrency(lead.finalValue)}
                      </span>
                    ) : (
                      <span style={{ color: "hsl(35 90% 55%)", fontWeight: 700 }}>
                        ▼ {formatCurrency(lead.finalValue)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="form-field">
              <label className="field-label">Closure Note</label>
              <textarea
                className="field-input"
                key={lead.id + "-closureNote"}
                defaultValue={lead.closureNote || ""}
                onBlur={(e) => handleUpdate("closureNote", e.target.value || null)}
                placeholder="Key success factors, next steps, referral potential…"
                rows={3}
                style={{
                  resize: "vertical", minHeight: "72px",
                  fontFamily: "inherit", lineHeight: 1.5,
                  borderColor: "hsl(145 65% 42% / 0.35)",
                }}
              />
            </div>
          </div>
        )}
      </div>

      <hr className="details-divider" />

      {/* ── Section: Lead Info ── */}
      <div>
        <div className="details-section-label">Lead Information</div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-4)" }}>
          <div className="form-field">
            <label className="field-label">Lead Name</label>
            <input
              className="field-input"
              defaultValue={lead.leadName}
              onBlur={(e) => handleUpdate("leadName", e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="field-label">Lead Reference</label>
            <input
              className="field-input"
              defaultValue={lead.company || ""}
              onBlur={(e) => handleUpdate("company", e.target.value)}
              placeholder="e.g. Acme Corp"
            />
          </div>
          <div className="form-field">
            <label className="field-label">Description</label>
            <textarea
              className="field-input"
              key={lead.id + "-desc"}
              defaultValue={lead.description || ""}
              onBlur={(e) => handleUpdate("description", e.target.value)}
              placeholder="Brief overview of this lead — context, source, or initial notes…"
              rows={3}
              style={{ resize: "vertical", minHeight: "72px", fontFamily: "inherit", lineHeight: 1.5 }}
            />
          </div>
          <div className="details-row">
            <div className="form-field">
              <label className="field-label">Lead Type</label>
              <CustomSelect
                value={lead.leadType ?? null}
                placeholder="Select type…"
                onChange={(v) => handleUpdate("leadType", v)}
                options={leadTypeSelectOptions(14)}
              />
            </div>
            <div className="form-field">
              <label className="field-label">Deal Value (₹)</label>
              <input
                className="field-input"
                type="number"
                defaultValue={lead.dealValue || ""}
                onBlur={(e) => handleUpdate("dealValue", e.target.value)}
                placeholder="e.g. 500000"
              />
            </div>
          </div>
          <div className="details-row">
            <div className="form-field">
              <label className="field-label">Contact Email</label>
              <input
                className="field-input"
                type="email"
                defaultValue={lead.contactEmail || ""}
                onBlur={(e) => handleUpdate("contactEmail", e.target.value)}
              />
            </div>
            <div className="form-field">
              <label className="field-label">Phone</label>
              <input
                className="field-input"
                type="tel"
                defaultValue={lead.phone || ""}
                onBlur={(e) => handleUpdate("phone", e.target.value)}
              />
            </div>
          </div>
        </div>
      </div>

      <hr className="details-divider" />

      {/* ── Section: Service & Companies ── */}
      <div>
        <div className="details-section-label">Service &amp; Companies</div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-4)" }}>
          <div className="form-field">
            <label className="field-label">Service</label>
            <CustomSelect
              value={localServiceId ?? null}
              placeholder="Select a service…"
              onChange={onServiceChange}
              options={services.map((s: any) => ({ value: s.id, label: s.name }))}
              searchable
            />
          </div>
          <div className="form-field">
            <label className="field-label">Companies</label>
            <CompanyChipSelect
              serviceId={localServiceId || ""}
              selectedCompanyIds={localCompanyIds}
              onToggle={onCompanyToggle}
            />
          </div>
        </div>
      </div>

      <hr className="details-divider" />

      {/* ── Section: Assignment ── */}
      <div>
        <div className="details-section-label">Assignment</div>
        <div className="details-row">
          <div className="form-field">
            <label className="field-label">Lead Owner</label>
            <CustomSelect
              value={lead.leadOwner ?? null}
              placeholder="Unassigned"
              onChange={(v) => handleUpdate("leadOwner", v || null)}
              searchable
              options={[
                { value: "", label: "Unassigned" },
                ...users
                  .map((u: any) => ({
                    value: u.id,
                    label: u.displayName,
                    prefix: (
                      <span style={{
                        width: 20, height: 20, borderRadius: "50%",
                        background: "var(--teal-dim)", color: "var(--teal)",
                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                        fontSize: 11, fontWeight: 700, flexShrink: 0,
                      }}>
                        {(u.displayName)[0].toUpperCase()}
                      </span>
                    ),
                  })),
              ]}
            />
          </div>
          <div className="form-field">
            <label className="field-label">Deal Handler</label>
            <CustomSelect
              value={lead.dealHandler ?? null}
              placeholder="Unassigned"
              onChange={(v) => handleUpdate("dealHandler", v || null)}
              searchable
              options={[
                { value: "", label: "Unassigned" },
                ...users
                  .map((u: any) => ({
                    value: u.id,
                    label: u.displayName,
                    prefix: (
                      <span style={{
                        width: 20, height: 20, borderRadius: "50%",
                        background: "var(--teal-dim)", color: "var(--teal)",
                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                        fontSize: 11, fontWeight: 700, flexShrink: 0,
                      }}>
                        {(u.displayName)[0].toUpperCase()}
                      </span>
                    ),
                  })),
              ]}
            />
          </div>
        </div>
        <div className="details-row" style={{ marginTop: "var(--sp-4)" }}>
          <div className="form-field">
            <label className="field-label">Next Action</label>
            <input
              className="field-input"
              defaultValue={lead.nextAction || ""}
              onBlur={(e) => handleUpdate("nextAction", e.target.value)}
              placeholder="e.g. Follow up call"
            />
          </div>
        </div>
      </div>

      <hr className="details-divider" />

      {/* ── Section: Followers ── */}
      <FollowersSection leadId={lead.id} ownerId={lead.leadOwner} handlerId={lead.dealHandler} />
    </div>
  );
}

// ─── Followers section (Details tab) ──────────────────
const FOLLOWERS_PREVIEW_LIMIT = 5;

function FollowerRow({
  follower,
  ownerId,
  handlerId,
  showDate,
}: {
  follower: any;
  ownerId: string | null;
  handlerId: string | null;
  showDate?: boolean;
}) {
  const isOwner = follower.userId === ownerId;
  const isHandler = follower.userId === handlerId;
  const tag = isOwner ? "Owner" : isHandler ? "Handler" : "Follower";
  const tagClass = isOwner ? "is-owner" : isHandler ? "is-handler" : "";
  return (
    <div className="follower-row">
      <span className="follower-avatar" aria-hidden>
        {(follower.displayName || follower.email || "?")[0].toUpperCase()}
      </span>
      <div className="follower-meta">
        <div className="follower-name">{follower.displayName}</div>
        <div className="follower-email">{follower.email}</div>
      </div>
      {showDate && follower.createdAt && (
        <span className="follower-since" title={formatFullDate(follower.createdAt)}>
          <CalendarClock size={11} />
          {format(new Date(follower.createdAt), "d MMM yyyy")}
        </span>
      )}
      <span className={`follower-role-tag ${tagClass}`.trim()}>{tag}</span>
    </div>
  );
}

function FollowersSection({
  leadId,
  ownerId,
  handlerId,
}: {
  leadId: string;
  ownerId: string | null;
  handlerId: string | null;
}) {
  const { data: followers = [] } = useGetLeadFollowers(leadId);
  const [modalOpen, setModalOpen] = useState(false);
  const list = followers as any[];
  const visible = list.slice(0, FOLLOWERS_PREVIEW_LIMIT);
  const hasMore = list.length > FOLLOWERS_PREVIEW_LIMIT;

  return (
    <div>
      <div className="details-section-label followers-section-header">
        <Users size={13} style={{ opacity: 0.7 }} />
        Followers
        <span className="followers-count-pill">{list.length}</span>
      </div>

      {list.length === 0 ? (
        <div className="followers-empty">
          No followers yet. Anyone except the Owner and Handler can follow this lead.
        </div>
      ) : (
        <>
          <div className="followers-list">
            {visible.map((f: any) => (
              <FollowerRow
                key={f.id}
                follower={f}
                ownerId={ownerId}
                handlerId={handlerId}
                showDate
              />
            ))}
          </div>
          {hasMore && (
            <button
              type="button"
              className="followers-view-all"
              onClick={() => setModalOpen(true)}
            >
              <Users size={13} />
              View All Followers ({list.length})
            </button>
          )}
          {!hasMore && list.length >= 3 && (
            <button
              type="button"
              className="followers-view-all"
              onClick={() => setModalOpen(true)}
            >
              <Search size={12} />
              Search Followers
            </button>
          )}
        </>
      )}

      {modalOpen && (
        <FollowersModal
          followers={list}
          ownerId={ownerId}
          handlerId={handlerId}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}

// ─── Followers modal (View All + search) ──────────────
function FollowersModal({
  followers,
  ownerId,
  handlerId,
  onClose,
}: {
  followers: any[];
  ownerId: string | null;
  handlerId: string | null;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  // ESC to close, lock background scroll, restore focus to opener
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (opener && typeof opener.focus === "function") {
        try {
          opener.focus();
        } catch {
          /* opener no longer in DOM */
        }
      }
    };
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? followers.filter(
        (f) =>
          (f.displayName || "").toLowerCase().includes(q) ||
          (f.email || "").toLowerCase().includes(q),
      )
    : followers;

  return createPortal(
    <div
      className="followers-modal-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="All followers"
    >
      <div className="followers-modal">
        <div className="followers-modal-header">
          <h3 className="followers-modal-title">
            <Users size={16} style={{ color: "var(--teal)" }} />
            Followers ({followers.length})
          </h3>
          <button
            type="button"
            className="followers-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="followers-modal-search">
          <div className="followers-modal-search-wrap">
            <Search size={14} className="followers-modal-search-icon" />
            <input
              type="text"
              className="followers-modal-search-input"
              placeholder="Search followers by name or email…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        <div className="followers-modal-body">
          {filtered.length === 0 ? (
            <div className="followers-modal-empty">
              No followers match "{query}".
            </div>
          ) : (
            filtered.map((f: any) => (
              <FollowerRow
                key={f.id}
                follower={f}
                ownerId={ownerId}
                handlerId={handlerId}
                showDate
              />
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ─── Follow / Unfollow button (header) ────────────────
function FollowButton({ leadId, lead }: { leadId: string; lead: any }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: followers = [] } = useGetLeadFollowers(leadId);

  const followMutation = useFollowLead({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetLeadFollowersQueryKey(leadId) });
        queryClient.invalidateQueries({ queryKey: getGetLeadActivitiesQueryKey(leadId || "") });
        toast.success("You're now following this lead");
      },
      onError: (err: any) => {
        toast.error(failureMessage(err,"follow this lead"));
      },
    },
  });
  const unfollowMutation = useUnfollowLead({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetLeadFollowersQueryKey(leadId) });
        queryClient.invalidateQueries({ queryKey: getGetLeadActivitiesQueryKey(leadId || "") });
        toast.success("Unfollowed");
      },
      onError: (err: any) => {
        toast.error(failureMessage(err,"unfollow this lead"));
      },
    },
  });

  if (!user || !lead) return null;

  const isOwner = lead.leadOwner === user.id;
  const isHandler = lead.dealHandler === user.id;

  // Owner/handler already receive updates — show informational pill
  if (isOwner || isHandler) {
    return (
      <span
        className="follow-pill-static"
        title="You already receive updates as Owner or Handler"
      >
        <Eye size={12} />
        <span className="follow-btn-label">Already Receiving Updates</span>
      </span>
    );
  }

  const isFollowing = (followers as any[]).some((f: any) => f.userId === user.id);
  const busy = followMutation.isPending || unfollowMutation.isPending;

  const onClick = () => {
    if (busy) return;
    if (isFollowing) unfollowMutation.mutate({ id: leadId });
    else followMutation.mutate({ id: leadId });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title={isFollowing ? "Unfollow this lead" : "Follow this lead to receive updates"}
      className={`follow-pill ${isFollowing ? "is-following" : ""}`.trim()}
    >
      {isFollowing ? <UserMinus size={13} /> : <UserPlus size={13} />}
      <span className="follow-btn-label">{isFollowing ? "Following" : "Follow Lead"}</span>
    </button>
  );
}

// ─── Timeline tab ─────────────────────────────────────
function TimelineTab({ leadId, canSeeFiles }: { leadId: string; canSeeFiles: boolean }) {
  const { data: activities }       = useGetLeadActivities(leadId);
  const { resolveName }            = useUserMap();
  const services = useServiceOptions();
  const companies = useCompanyOptions();
  const { data: stages = [] }      = usePipelineStages();
  const allStatuses                = (stages as any[]).flatMap((s: any) => s.statuses ?? []);

  const resolve = (field: string, raw: string | null | undefined) =>
    resolveValue(field, raw, resolveName, services, companies, allStatuses, stages);

  // Docs that have a later "document_deleted" activity — used to disable View/Download
  const deletedDocIds = new Set(
    (activities ?? [])
      .filter((a: any) => a.action === "document_deleted")
      .map((a: any) => parseDocPayload(a.newValue)?.docId)
      .filter(Boolean),
  );

  // Deduplicate by id, then sort newest first
  const uniqueActivities = activities
    ? Array.from(new Map(activities.filter((a) => a.id).map((a) => [a.id, a])).values())
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];

  if (!uniqueActivities.length) {
    return (
      <div className="timeline-tab timeline-empty">
        <History size={32} style={{ opacity: 0.25 }} />
        <p>No activity recorded yet.</p>
      </div>
    );
  }

  return (
    <div className="timeline-tab">
      {uniqueActivities.map((a, idx) => (
        <ActivityEntry key={a.id} actor={a.actorName} at={a.createdAt} connected={idx < uniqueActivities.length-1}>
              {a.action === "note_added" ? (
                <>
                  <strong>{a.actorName}</strong>
                  <span style={{ color: "var(--text-secondary)" }}> added a note</span>
                  {a.noteContent && (
                    <ActivityNote text={a.noteContent}/>
                  )}
                  {a.newValue && (
                    <div style={{ marginTop: 6 }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 4, fontSize: "var(--text-xs)", background: "hsl(35 100% 50% / 0.12)", color: "hsl(35 100% 62%)", border: "1px solid hsl(35 100% 50% / 0.25)" }}>
                        <CalendarClock size={12} aria-hidden="true" /> Follow-up: {format(calendarDate(a.newValue), "MMM d, yyyy")}
                      </span>
                    </div>
                  )}
                </>
              ) : a.action === "follower_added" ? (
                <>
                  <strong>{a.actorName}</strong>
                  <span style={{ color: "var(--text-secondary)" }}> started following this lead</span>
                </>
              ) : a.action === "follower_removed" ? (
                <>
                  <strong>{a.actorName}</strong>
                  <span style={{ color: "var(--text-secondary)" }}> unfollowed this lead</span>
                </>
              ) : a.action === "document_uploaded" || a.action === "document_deleted" ? (
                (() => {
                  const payload: DocActivityPayload = parseDocPayload(a.newValue) || { fileName: a.newValue ?? undefined };
                  const verb = a.action === "document_uploaded" ? "uploaded" as const : "deleted" as const;
                  const isDocDeleted = !payload.docId || deletedDocIds.has(payload.docId);
                  return (
                    <DocTimelineEntry
                      actorName={a.actorName}
                      verb={verb}
                      payload={payload}
                      canSeeFiles={canSeeFiles} isDocDeleted={isDocDeleted}
                    />
                  );
                })()
              ) : a.fieldName ? (
                <>
                  <strong>{a.actorName}</strong> updated{" "}
                  <span className="timeline-field">{fieldLabel(a.fieldName)}</span>
                  <span className="timeline-arrow"> → </span>
                  <span className="timeline-new-val">{resolve(a.fieldName, a.newValue)}</span>
                  {a.oldValue && (
                    <span className="timeline-old-val"> (was: {resolve(a.fieldName, a.oldValue)})</span>
                  )}
                </>
              ) : (
                <>
                  <strong>{a.actorName}</strong>
                  <span className="timeline-created"> created this lead</span>
                </>
              )}
        </ActivityEntry>
      ))}
    </div>
  );
}

// ─── Main sheet component ─────────────────────────────
export function LeadDetailSheet({
  targetNoteId,
  leadId,
  open,
  onOpenChange,
}: {
  leadId: string | null;
  targetNoteId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { token, hasPermission, user } = useAuth();
  const { data: lead, isError: leadFailed, refetch: retryLead } = useGetLead(leadId || "", { query: { queryKey: apiKeys.getGetLeadQueryKey(leadId || ""), enabled: !!leadId } });
  const { data: notesData } = useGetLeadNotes(leadId || "", { query: { queryKey: apiKeys.getGetLeadNotesQueryKey(leadId || ""), enabled: !!leadId, ...(targetNoteId ? {staleTime:0,refetchOnMount:"always" as const} : {}) } });
  const {can,request}=useDelivery();
  const [,openRoute]=useLocation();
  const link=useQuery<{id:string|null}>({queryKey:['/api/projects/linked',leadId,lead?.pipelineStatusId,lead?.outcome],queryFn:()=>request('linked/'+leadId),enabled:open&&!!leadId&&!!lead&&can('read')});
  // Files have a stricter record scope than the general member lead list.
  const canSeeFiles = !!user && !!lead && hasPermission('leads','read') && (
    user.role === 'admin' || user.id === lead.dealHandler ||
    (user.role !== 'deal_handler' && user.id === lead.leadOwner));
  const notesCount                     = (notesData as any[])?.length ?? 0;
  const { users } = useUserMap();
  const queryClient                    = useQueryClient();
  const { data: pipelineStages = [] }  = usePipelineStages();
  const [leftTargetTab, setLeftTargetTab] = useState(false);
  const [activeTab, setActiveTab]      = useState<"details" | "notes" | "timeline" | "documents">("notes");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const canDelete = hasPermission("leads", "delete");
  useEffect(() => {
    if (!canDelete) setConfirmingDelete(false);
  }, [canDelete]);
  const bodyRef = useRef<HTMLDivElement>(null);

  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.focus({preventScroll: true});
    return () => { if (previous?.isConnected) previous.focus({preventScroll:true}); };
  }, [open]);

  // Focus may return to the document body after a portaled preview closes.
  useEffect(() => {
    if (!open) return;
    function dismissLead(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.isComposing || event.repeat || !panelRef.current) return;
      if (document.querySelector('dialog.doc-preview[open], .followers-modal-overlay, .cselect-portal-panel, #slh-session-warning-title')) return;
      event.preventDefault();
      event.stopPropagation();
      if (confirmingDelete) {
        setConfirmingDelete(false);
        requestAnimationFrame(() => panelRef.current?.querySelector<HTMLButtonElement>('[aria-label="Delete lead"]')?.focus());
      }
      else onOpenChange(false);
    }
    window.addEventListener('keydown', dismissLead, true);
    return () => window.removeEventListener('keydown', dismissLead, true);
  }, [open, confirmingDelete, onOpenChange]);

  // ── Reset scroll to top whenever a new lead is loaded ──
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (!open) return;
    const target = new URLSearchParams(window.location.search);
    setLeftTargetTab(false);
    const tab = targetNoteId ? "notes" : target.get("lead") === leadId ? target.get("tab") : null;
    setActiveTab(tab === "details" || tab === "timeline" || tab === "documents" ? tab : "notes");
    setConfirmingDelete(false);
  }, [leadId, open, targetNoteId]);

  // ── Local pipeline state — sync on lead change ──
  const [localStageId,    setLocalStageId]    = useState<string | null>(null);
  const [localStatusId,   setLocalStatusId]   = useState<string | null>(null);
  const [localServiceId,  setLocalServiceId]  = useState<string | null>(null);
  const [localCompanyIds, setLocalCompanyIds] = useState<string[]>([]);

  // ── Kill reason state ──
  const [pendingLostStatusId, setPendingLostStatusId] = useState<string | null>(null);
  const [localKillReason,     setLocalKillReason]     = useState<string>("");
  const [killReasonError,     setKillReasonError]     = useState<boolean>(false);

  useEffect(() => {
    if (lead) {
      setLocalStageId(lead.pipelineStageId ?? null);
      setLocalStatusId(lead.pipelineStatusId ?? null);
      setLocalServiceId(lead.serviceId ?? null);
      setLocalCompanyIds(lead.companies?.map((c: any) => c.id) ?? []);
      setLocalKillReason((lead as any).leadKillReason ?? "");
      setPendingLostStatusId(null);
      setKillReasonError(false);
    }
  }, [lead?.id, lead?.pipelineStageId, lead?.pipelineStatusId, lead?.serviceId]);

  // ── Body scroll lock + reset confirmation on close ──
  useEffect(() => {
    if (open) {
      const scrollY = window.scrollY;
      document.body.style.position = "fixed";
      document.body.style.top      = `-${scrollY}px`;
      document.body.style.width    = "100%";
      document.body.style.overflow = "hidden";
      // Always reset the drawer's own scroll to top
      if (bodyRef.current) bodyRef.current.scrollTop = 0;
    } else {
      setConfirmingDelete(false);
      const scrollY = document.body.style.top;
      document.body.style.position = "";
      document.body.style.top      = "";
      document.body.style.width    = "";
      document.body.style.overflow = "";
      window.scrollTo(0, parseInt(scrollY || "0") * -1);
    }
    return () => {
      document.body.style.position = "";
      document.body.style.top      = "";
      document.body.style.width    = "";
      document.body.style.overflow = "";
    };
  }, [open]);

  const updateLeadMutation = useUpdateLead({
    mutation: {
      onError: error => toast.error(failureMessage(error, "edit this lead")),
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetLeadsQueryKey() });
        queryClient.invalidateQueries({ queryKey: [`/api/leads/${leadId}`] });
        queryClient.invalidateQueries({ queryKey: getGetLeadActivitiesQueryKey(leadId || "") });
        toast.success("Lead updated");
      },
    },
  });

  const deleteLeadMutation = useDeleteLead({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetLeadsQueryKey() });
        toast.success("Lead deleted");
        onOpenChange(false);
      },
      onError: (error: any) => {
        toast.error(failureMessage(error, "delete this lead"));
        setConfirmingDelete(false);
      },
    },
  });

  const handleDeleteConfirm = () => {
    if (!lead) return;
    deleteLeadMutation.mutate({ id: lead.id });
  };

  const [, setLocation] = useLocation();
  const handleDuplicate = () => {
    if (!lead) return;
    const payload = {
      leadName:       lead.leadName,
      company:        lead.company,
      leadType:       lead.leadType,
      contactEmail:   lead.contactEmail,
      phone:          lead.phone,
      serviceId:      lead.serviceId,
      leadOwner:      lead.leadOwner,
      dealHandler:    lead.dealHandler,
      dealValue:      lead.dealValue,
      pipelineStageId: lead.pipelineStageId,
      companyIds:     Array.isArray(lead.companies)
                        ? [...new Set(lead.companies.map((c: any) => c.id).filter(Boolean))]
                        : [],
    };
    sessionStorage.setItem("slh_duplicate_lead", JSON.stringify(payload));
    onOpenChange(false);
    setLocation("/leads/new");
  };

  const handleUpdate = (field: string, value: any) => {
    if (!lead || !hasPermission("leads","update")) return;
    if (lead[field as keyof typeof lead] === value) return;
    updateLeadMutation.mutate({ id: lead.id, data: { [field]: value } });
  };

  const handleStageChange = (stageId: string) => {
    setLocalStageId(stageId || null);
    setLocalStatusId(null);
    setPendingLostStatusId(null);
    setKillReasonError(false);
    if (!lead) return;
    updateLeadMutation.mutate({
      id: lead.id,
      data: { pipelineStageId: stageId || null, pipelineStatusId: null },
    });
  };

  const handleStatusChange = (statusId: string) => {
    const selectedStatus = pipelineStages
      .flatMap((s: any) => s.statuses ?? [])
      .find((st: any) => st.id === statusId);

    if (selectedStatus?.isLost) {
      // Intercept — don't save until kill reason is provided
      setLocalStatusId(statusId || null);
      setPendingLostStatusId(statusId || null);
      setLocalKillReason((lead as any)?.leadKillReason ?? "");
      setKillReasonError(false);
      return;
    }

    // Non-lost status — clear pending state, save immediately
    setPendingLostStatusId(null);
    setKillReasonError(false);
    setLocalStatusId(statusId || null);
    if (!lead) return;
    updateLeadMutation.mutate({
      id: lead.id,
      data: { pipelineStatusId: statusId || null },
    });
  };

  const handleConfirmLost = () => {
    if (!localKillReason.trim()) {
      setKillReasonError(true);
      toast.error("A kill reason is required to close this lead as Lost");
      return;
    }
    if (!lead || !pendingLostStatusId) return;
    updateLeadMutation.mutate({
      id: lead.id,
      data: { pipelineStatusId: pendingLostStatusId, leadKillReason: localKillReason.trim() } as any,
    });
    setPendingLostStatusId(null);
    setKillReasonError(false);
  };

  const handleCancelPendingLost = () => {
    // Revert to previous status
    setLocalStatusId(lead?.pipelineStatusId ?? null);
    setPendingLostStatusId(null);
    setKillReasonError(false);
  };

  const handleKillReasonSave = (val: string) => {
    if (!lead) return;
    const existing = (lead as any).leadKillReason ?? "";
    if (val === existing) return;
    updateLeadMutation.mutate({
      id: lead.id,
      data: { leadKillReason: val || null } as any,
    });
  };

  const handleServiceChange = (serviceId: string) => {
    setLocalServiceId(serviceId || null);
    setLocalCompanyIds([]);
    handleUpdate("serviceId", serviceId || null);
    handleUpdate("companyIds", []);
  };

  const handleCompanyToggle = (companyId: string) => {
    const currentIds = localCompanyIds;
    const newIds = currentIds.includes(companyId)
      ? currentIds.filter((id) => id !== companyId)
      : [...currentIds, companyId];
    setLocalCompanyIds(newIds);
    handleUpdate("companyIds", newIds);
  };

  if (!open || typeof document === "undefined" || !document.body) return null;

  return createPortal(
    <>
      {/* ── Backdrop ── */}
      <DrawerBackdrop onClick={()=>onOpenChange(false)}/>

      {/* ── Sheet panel ── */}
      <div className="lead-sheet" ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Lead details"
        onKeyDown={(event) => {
          if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node) || document.querySelector('dialog.doc-preview[open], .followers-modal-overlay, .cselect-portal-panel')) return;
          if (event.key !== 'Tab') return;
          const targets = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href], [tabindex]'))
            .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
          const first = targets[0], last = targets[targets.length - 1];
          if (event.shiftKey && (event.target === first || event.target === event.currentTarget)) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
        }}>

        {can('read')&&link.data?.id&&<div className="pj-row" style={{padding:'6px 18px',background:'var(--bg-subtle)',display:'flex',alignItems:'center',justifyContent:'space-between',fontSize:12}}><span>Converted to project</span><button className="btn btn-secondary btn-sm" onClick={()=>{onOpenChange(false);if(window.location.pathname!='/projects')openRoute('/projects?project='+link.data.id)}}>View Project</button></div>}
        {/* ── Top bar ── */}
        <div className="sheet-topbar">
          <div className="sheet-lead-identity">
            <h2 className="sheet-lead-name">
              {lead ? lead.leadName : "Loading…"}
            </h2>
            {lead && (
              <div className="sheet-lead-meta">
                {lead.stageName && <StageBadge color={lead.stageColor}>{lead.stageName}</StageBadge>}
                {lead.statusName && <StageBadge status color={lead.statusColor}>{lead.statusName}</StageBadge>}
                {lead.leadType && (
                  <LeadTypeBadge type={lead.leadType} size={13} />
                )}
                {(lead.dealValue || lead.finalValue) && (() => {
                  const isWon = lead.statusIsWon;
                  const hasFinal = isWon && lead.finalValue != null;
                  const differs = hasFinal && Number(lead.finalValue) !== Number(lead.dealValue);
                  if (!hasFinal) {
                    return (
                      <span className="sheet-value-chip">
                        {formatCurrency(lead.dealValue)}
                      </span>
                    );
                  }
                  if (!differs) {
                    return (
                      <span className="sheet-value-chip" style={{ background: "hsl(145 65% 42% / 0.15)", color: "hsl(145 65% 60%)", borderColor: "hsl(145 65% 42% / 0.35)" }}>
                        {formatCurrency(lead.finalValue)} Won
                      </span>
                    );
                  }
                  return (
                    <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                      <span style={{
                        fontSize: "var(--text-xs)", color: "var(--text-muted)",
                        textDecoration: "line-through", fontFamily: "var(--font-mono)",
                      }}>
                        {formatCurrency(lead.dealValue)}
                      </span>
                      <span className="sheet-value-chip" style={{ background: "hsl(145 65% 42% / 0.15)", color: "hsl(145 65% 60%)", borderColor: "hsl(145 65% 42% / 0.35)" }}>
                        {Number(lead.finalValue) > Number(lead.dealValue) ? "▲" : "▼"} {formatCurrency(lead.finalValue)} Won
                      </span>
                    </span>
                  );
                })()}
                {(() => {
                  const fup = (lead as any).activeFollowUpDate;
                  if (!fup) return null;
                  const today = new Date(); today.setHours(0,0,0,0);
                  const d = calendarDate(fup); d.setHours(0,0,0,0);
                  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
                  const isOverdue = diff < 0;
                  const isToday   = diff === 0;
                  const color = isOverdue ? "hsl(0 80% 58%)" : isToday ? "hsl(45 95% 55%)" : "var(--teal)";
                  const bg    = isOverdue ? "hsl(0 80% 58% / 0.12)" : isToday ? "hsl(45 95% 55% / 0.12)" : "var(--teal-dim)";
                  const border= isOverdue ? "hsl(0 80% 58% / 0.25)" : isToday ? "hsl(45 95% 55% / 0.25)" : "hsl(196 100% 46% / 0.35)";
                  const label = isOverdue
                    ? `${Math.abs(diff)}d overdue`
                    : isToday ? "Due today" : format(d, "MMM d, yyyy");
                  return (
                    <span style={{
                      display: "inline-flex", alignItems: "center", gap: 5,
                      fontSize: "var(--text-xs)", fontWeight: 600,
                      color, background: bg,
                      border: `1px solid ${border}`,
                      borderRadius: 6, padding: "3px 9px",
                      whiteSpace: "nowrap",
                    }}>
                      <CalendarClock size={11} />
                      {label}
                    </span>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Actions: follow + duplicate + delete + close */}
          <div className="sheet-topbar-actions">
            {lead && !confirmingDelete && (
              <FollowButton leadId={lead.id} lead={lead} />
            )}
            {!confirmingDelete && (
              <PermissionCheck resource="leads" action="create"><button
                className="sheet-delete-btn"
                onClick={handleDuplicate}
                aria-label="Duplicate lead"
                title="Duplicate lead"
              >
                <Copy size={15} />
              </button></PermissionCheck>
            )}
            <PermissionCheck resource="leads" action="delete">
              {confirmingDelete ? (
                <>
                  <span className="sheet-delete-confirm-label">Delete this lead?</span>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={handleDeleteConfirm}
                    disabled={deleteLeadMutation.isPending}
                  >
                    {deleteLeadMutation.isPending ? "Deleting…" : "Yes, delete"}
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleteLeadMutation.isPending}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  className="sheet-delete-btn"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Delete lead"
                  title="Delete lead"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </PermissionCheck>
            <DrawerClose close={()=>onOpenChange(false)}/>
          </div>
        </div>

        {/* ── Pipeline Progress Bar ── */}
        {lead && pipelineStages.length > 0 && (
          <PipelineProgressBar
            stages={pipelineStages}
            currentStageId={localStageId}
            currentStatusId={localStatusId}
          />
        )}

        {/* ── Tabs ── */}
        <div className="sheet-tabs" aria-label="Lead detail sections">
          {[
            { id: "details",   label: "Details",       icon: <FileText size={13} /> },
            { id: "notes",     label: notesCount > 0 ? `Notes & Follow-Up (${notesCount})` : "Notes & Follow-Up", icon: <MessageSquare size={13} /> },
            { id: "timeline",  label: "Timeline",       icon: <History size={13} /> },
            { id: "documents", label: "Documents",      icon: <Folder size={13} /> },
          ].filter(tab => tab.id !== "documents" || canSeeFiles).map((tab) => (
            <DrawerTab key={tab.id} active={activeTab===tab.id}
              onClick={() => {
                if (tab.id !== "notes") setLeftTargetTab(true);
                setActiveTab(tab.id as "details" | "notes" | "timeline" | "documents");
              }}
              type="button"
            >
              {tab.icon}
              {tab.label}
            </DrawerTab>
          ))}
        </div>

        {/* ── Scrollable body ── */}
        <div
          className="sheet-body"
          ref={bodyRef}
          onWheel={(e) => e.stopPropagation()}
          onTouchMove={(e) => e.stopPropagation()}
        >
          {leadFailed ? <button className="btn btn-secondary" onClick={()=>void retryLead()}>Lead unavailable · Retry</button> : !lead ? (
            <div style={{ padding: "var(--sp-8)", textAlign: "center", color: "var(--text-muted)" }}>
              Loading…
            </div>
          ) : activeTab === "details" || (activeTab === "documents" && !canSeeFiles) ? (
            <DetailsTab
              lead={lead}
              localStageId={localStageId}
              localStatusId={localStatusId}
              localServiceId={localServiceId}
              localCompanyIds={localCompanyIds}
              onStageChange={handleStageChange}
              onStatusChange={handleStatusChange}
              onServiceChange={handleServiceChange}
              onCompanyToggle={handleCompanyToggle}
              handleUpdate={handleUpdate}
              stages={pipelineStages}
              users={users}
              pendingLostStatusId={pendingLostStatusId}
              localKillReason={localKillReason}
              setLocalKillReason={setLocalKillReason}
              killReasonError={killReasonError}
              onConfirmLost={handleConfirmLost}
              onCancelPendingLost={handleCancelPendingLost}
              onKillReasonSave={handleKillReasonSave}
            />
          ) : activeTab === "timeline" ? (
            <TimelineTab leadId={lead.id} canSeeFiles={canSeeFiles} />
          ) : activeTab === "documents" && canSeeFiles ? (
            <DocumentsTab
              leadId={lead.id}
              leadStageName={(lead as any).stageName ?? null}
              leadStatusName={(lead as any).statusName ?? null}
              token={token ?? ""}
            />
          ) : (
            <NotesSection key={`${lead.id}:${targetNoteId ?? ""}`} leadId={lead.id} targetNoteId={leftTargetTab ? undefined : targetNoteId} />
          )}
        </div>
      </div>
    </>,
    document.body
  );
}
