import React, { type ReactNode } from "react";
import {
  Clock,
  Search,
  FolderOpen,
  CloudUpload,
  Loader2,
  GitBranch,
  CircleDot,
  CalendarClock,
  X,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ExpandableText } from "./expandable-text";

// The shell and content are visual only. Record queries, actions and access stay with each caller.
export const DrawerBackdrop = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<"div">
>((props, ref) => (
  <div
    {...props}
    ref={ref}
    className="lead-sheet-backdrop"
    onWheel={(e) => e.stopPropagation()}
    onTouchMove={(e) => e.preventDefault()}
  />
));
export function DrawerClose({ close }: { close: () => void }) {
  return (
    <button className="sheet-close-btn" onClick={close} aria-label="Close">
      <X size={16} />
    </button>
  );
}
export function StageBadge({
  status,
  color,
  children,
}: {
  status?: boolean;
  color?: string | null;
  children: ReactNode;
}) {
  return (
    <span
      className={"sheet-badge sheet-badge-" + (status ? "status" : "stage")}
      style={
        {
          "--c": color ?? (status ? "var(--text-muted)" : "var(--teal)"),
        } as React.CSSProperties
      }
    >
      <span className="sheet-badge-dot" />
      {children}
    </span>
  );
}
export function DrawerTab({
  active,
  ...props
}: React.ComponentPropsWithoutRef<"button"> & { active: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`sheet-tab ${active ? "is-active" : ""}`}
    />
  );
}
export function ActivityEntry({
  actor,
  connected,
  at,
  children,
}: {
  actor?: string | null;
  connected: boolean;
  at: string | Date;
  children: ReactNode;
}) {
  const recorded = new Date(at);
  return (
    <div className="timeline-entry">
      <div className="timeline-left">
        <div className="timeline-avatar">{(actor || "?")[0].toUpperCase()}</div>
        {connected && <div className="timeline-line" />}
      </div>
      <div className="timeline-body">
        <div className="timeline-action">{children}</div>
        <div className="timeline-time" title={recorded.toLocaleString()}>
          <Clock
            size={10}
            style={{
              display: "inline",
              marginRight: 3,
              verticalAlign: "middle",
            }}
          />
          <time
            dateTime={recorded.toISOString()}
            aria-label={recorded.toLocaleString()}
          >
            {formatDistanceToNow(recorded, { addSuffix: true })}
          </time>
        </div>
      </div>
    </div>
  );
}
export function ActivityNote({ text }: { text: string }) {
  return (
    <div
      style={{
        marginTop: 6,
        padding: "6px 10px",
        background: "var(--bg-subtle)",
        borderLeft: "2px solid hsl(196 100% 46% / 0.4)",
        borderRadius: "0 4px 4px 0",
        fontSize: "var(--text-xs)",
        color: "var(--text-secondary)",
        fontStyle: "italic",
        lineHeight: 1.5,
      }}
    >
      <ExpandableText text={text} />
    </div>
  );
}
export function HistorySearch({
  value,
  change,
  placeholder,
}: {
  value: string;
  change: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div
      style={{
        padding: "var(--sp-2) var(--sp-4)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div style={{ position: "relative" }}>
        <Search
          size={13}
          style={{
            position: "absolute",
            left: 8,
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--text-muted)",
            pointerEvents: "none",
          }}
        />
        <input
          className="field-input"
          style={{ paddingLeft: 28, fontSize: "var(--text-xs)", height: 30 }}
          aria-label={placeholder.replace(/…$/, "")}
          placeholder={placeholder}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      </div>
    </div>
  );
}
export function NoteAuthor({
  name,
  stamp,
}: {
  name?: string | null;
  stamp: ReactNode;
}) {
  return (
    <div className="note-author">
      <div className="avatar avatar-sm">{(name || "?")[0].toUpperCase()}</div>
      <span className="note-author-name">{name}</span>
      <span className="note-time">
        <Clock
          size={11}
          style={{ display: "inline", verticalAlign: "middle" }}
        />{" "}
        {stamp}
      </span>
    </div>
  );
}
export function NoteComposer({
  input,
  children,
}: {
  input: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="notes-input-wrap">
      {input}
      <div className="notes-input-footer">{children}</div>
    </div>
  );
}
export function NoteDate({
  day,
  children,
  ...props
}: React.ComponentPropsWithoutRef<"input"> & { day?: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        minWidth: 0,
        gap: "var(--sp-2)",
      }}
    >
      <CalendarClock
        size={13}
        style={{ color: "var(--text-muted)", flexShrink: 0 }}
      />
      <input
        {...props}
        type="date"
        className="field-input"
        style={{
          fontSize: "var(--text-xs)",
          padding: "2px 6px",
          height: "auto",
          width: 140,
        }}
      />
      {children}
      {day && (
        <span
          style={{
            fontSize: "var(--text-xs)",
            color: "var(--text-muted)",
            whiteSpace: "normal",
            overflowWrap: "anywhere",
          }}
        >
          {day}
        </span>
      )}
    </div>
  );
}
export function UploadControl({
  stage,
  status,
  busy,
  disabled,
  choose,
  title,
}: {
  stage?: string | null;
  status?: string | null;
  busy: boolean;
  disabled: boolean;
  choose: () => void;
  title: string;
}) {
  return (
    <>
      <button
        className="btn btn-primary btn-sm"
        onClick={choose}
        disabled={disabled}
        type="button"
        title={title}
        style={{ display: "flex", alignItems: "center", gap: 6 }}
      >
        {busy ? (
          <Loader2 size={14} className="spin" />
        ) : (
          <CloudUpload size={15} />
        )}
        {busy ? "Uploading…" : "Upload Files"}
      </button>
      {(stage || status) && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
          }}
        >
          {stage && (
            <span className="docs-context-chip is-stage">
              <GitBranch size={12} />
              {stage}
            </span>
          )}
          {status && (
            <span className="docs-context-chip is-status">
              <CircleDot size={12} />
              {status}
            </span>
          )}
        </div>
      )}
    </>
  );
}
export function EmptyDocuments({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        padding: "var(--sp-10)",
        textAlign: "center",
        color: "var(--text-muted)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "var(--sp-3)",
      }}
    >
      <FolderOpen size={32} style={{ opacity: 0.22 }} />
      <div
        style={{
          fontSize: "var(--text-sm)",
          fontWeight: 600,
          color: "var(--text-secondary)",
        }}
      >
        No documents uploaded yet
      </div>
      <div
        style={{ fontSize: "var(--text-xs)", maxWidth: 240, lineHeight: 1.5 }}
      >
        {children}
      </div>
    </div>
  );
}
