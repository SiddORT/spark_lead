import { labels, urgency, useProjectDay } from "./projects/deadlines";
import type { GetDeliveryReminders200Item } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDelivery } from "./projects/data";
import { calendarDate } from "@/lib/utils";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Bell,
  BellRing,
  BellOff,
  X,
  Briefcase,
  User,
  CalendarDays,
  CircleAlert,
  Clock,
  CalendarClock,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "./auth-provider";

import { useLocation } from "wouter";
import { formatShortDate } from "@/lib/utils";
import { differenceInCalendarDays } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";

type Status = "OVERDUE" | "TODAY" | "UPCOMING";

function getStatus(dateStr: string): Status {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = calendarDate(dateStr);
  d.setHours(0, 0, 0, 0);
  const diff = differenceInCalendarDays(d, today);
  if (diff < 0) return "OVERDUE";
  if (diff === 0) return "TODAY";
  return "UPCOMING";
}

const STATUS_CFG: Record<
  Status,
  { className: string; label: string; PillIcon: LucideIcon; iconClass: string }
> = {
  OVERDUE: {
    className: "bell-pill bell-pill--overdue",
    label: "Overdue",
    PillIcon: CircleAlert,
    iconClass: "bell-item-icon--overdue",
  },
  TODAY: {
    className: "bell-pill bell-pill--today",
    label: "Today",
    PillIcon: Clock,
    iconClass: "bell-item-icon--today",
  },
  UPCOMING: {
    className: "bell-pill bell-pill--upcoming",
    label: "Upcoming",
    PillIcon: CalendarClock,
    iconClass: "bell-item-icon--upcoming",
  },
};

function StatusPill({ status, label }: { status: Status; label?: string }) {
  const c = STATUS_CFG[status];
  const PillIcon = c.PillIcon;
  return (
    <span className={c.className}>
      <PillIcon size={11} strokeWidth={2.25} aria-hidden="true" />
      {label || c.label}
    </span>
  );
}

interface Props {
  onLeadClick: (id: string) => void;
}

export function FollowUpBell(
  props: Props & { leads: unknown[]; resolveName: (id: string) => string },
) {
  return <ReminderPanel {...props} />;
}
type SelectReminder = (
  projectId: string,
  reminderId: string,
  trigger: HTMLButtonElement | null,
) => void;
export function ProjectBell({ onSelect }: { onSelect: SelectReminder }) {
  return <ReminderPanel onSelect={onSelect} />;
}
function ReminderPanel({
  onLeadClick,
  onSelect,
  resolveName,
  leads = [],
}: Partial<Props> & {
  onSelect?: SelectReminder;
  resolveName?: (id: string) => string;
  leads?: unknown[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const [, setLocation] = useLocation();
  const isMobile = useIsMobile();
  const { user, hasPermission } = useAuth();
  const showLeads = !onSelect && hasPermission("leads", "read");
  const { can, request } = useDelivery();
  const today = useProjectDay();
  const cache = useQueryClient();
  const version = useRef<string | null>(null);
  const reminders = useQuery<GetDeliveryReminders200Item[]>({
    queryKey: ["/api/projects/reminders", user?.id, today],
    queryFn: () => {
      const started = Date.now();
      return request("reminders", "GET", undefined, (response) => {
        // Reuse the bell refresh to detect remote edits and scope changes.
        const next = response.headers.get("X-Project-Version");
        if (version.current && version.current !== next) {
          const related = (key: unknown) =>
            typeof key === "string" &&
            /^\/api\/projects($|\/[a-f0-9-]{36}|\/linked|\/recipients)/i.test(
              key,
            );
          cache.removeQueries({
            type: "inactive",
            predicate: (q) => related(q.queryKey[0]),
          });
          void cache.invalidateQueries(
            {
              type: "active",
              predicate: (q) =>
                related(q.queryKey[0]) &&
                q.state.fetchStatus === "idle" &&
                q.state.dataUpdatedAt < started,
            },
            { cancelRefetch: false },
          );
        }
        version.current = next;
      });
    },
    enabled: !!user?.id && can("read"),
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 60000,
  });
  const denied =
    [401, 403].includes(
      (reminders.error as { status?: number } | null)?.status ?? 0,
    ) ||
    (!!onSelect && !can("read"));
  const waiting =
    can("read") &&
    (reminders.isPending ||
      reminders.isPaused ||
      (reminders.isFetching && !reminders.data));
  const unavailable = denied || (can("read") && (waiting || reminders.isError));
  const projectItems =
    can("read") && !unavailable
      ? (reminders.data || []).map((r) => ({
          id: r.id,
          projectId: r.projectId,
          leadName: r.name,
          obligation: labels[r.kind] + (r.held ? " · On Hold" : ""),
          urgency: urgency(r.date, today),
          activeFollowUpDate: r.date,
          time: r.time,
        }))
      : [];
  const enriched = [...projectItems, ...(showLeads ? leads : [])]
    .filter(
      (l: any) => !!l.activeFollowUpDate && !l.statusIsWon && !l.statusIsLost,
    )
    .map((l: any) => {
      const status = l.projectId
        ? l.activeFollowUpDate < today
          ? "OVERDUE"
          : l.activeFollowUpDate === today
            ? "TODAY"
            : "UPCOMING"
        : getStatus(l.activeFollowUpDate);
      return {
        ...l,
        orderDate: new Date(l.activeFollowUpDate).getTime(),
        _status:
          !l.projectId &&
          l.time &&
          status === "TODAY" &&
          l.time < new Date().toTimeString().slice(0, 5)
            ? "OVERDUE"
            : status,
      };
    })
    .sort((a: any, b: any) => {
      const order: Record<Status, number> = {
        OVERDUE: 0,
        TODAY: 1,
        UPCOMING: 2,
      };
      if (order[a._status as Status] !== order[b._status as Status])
        return order[a._status as Status] - order[b._status as Status];
      if (!!a.projectId !== !!b.projectId) return a.projectId ? -1 : 1;
      if (a.projectId && b.projectId)
        return (
          a.orderDate - b.orderDate ||
          a.time.localeCompare(b.time) ||
          a.projectId.localeCompare(b.projectId) ||
          a.id.localeCompare(b.id)
        );
      return b.orderDate - a.orderDate;
    });

  const badgeCount = enriched.filter(
    (l: any) => l.projectId || l._status === "OVERDUE" || l._status === "TODAY",
  ).length;
  let leadCount = 0;
  const displayItems = enriched.filter((x) => x.projectId || ++leadCount <= 5);

  useEffect(() => {
    if (!open) return;
    // On mobile the sheet is portaled to body, so an outside-click handler
    // bound to `ref` would close it immediately. The overlay click already
    // handles dismissal on mobile; only run outside-click logic on desktop.
    if (isMobile) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open, isMobile]);

  // ESC closes; lock body scroll while open on mobile
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
      if (e.key !== "Tab" || !sheet.current) return;
      const controls = sheet.current.querySelectorAll("button");
      const first = controls[0],
        last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      }
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    if (isMobile) sheet.current?.querySelector("button")?.focus();
    document.addEventListener("keydown", onKey);
    if (isMobile) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      if (isMobile) document.body.style.overflow = previousOverflow;
    };
  }, [open, isMobile]);

  const badgeLabel = !onSelect && badgeCount > 9 ? "9+" : String(badgeCount);

  const panelContent = (
    <>
      {/* Header */}
      <div className="bell-header" data-project={!!onSelect}>
        <span className="bell-header-title">
          <BellRing size={15} strokeWidth={2} aria-hidden="true" />
          {onSelect ? "Project reminders" : "Follow-Ups"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {badgeCount > 0 && (
            <span
              className="bell-pill bell-pill--overdue"
              style={{ borderRadius: 999, padding: "2px 10px", fontSize: 11 }}
            >
              {badgeCount} {onSelect ? "due" : "urgent"}
            </span>
          )}
          {isMobile && (
            <button
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
              className="bell-icon-btn"
              aria-label="Close notifications"
              style={{
                borderRadius: 8,
                width: 28,
                height: 28,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Divider */}
      <div className="bell-divider" />

      {/* Mobile handle bar */}
      {isMobile && <div className="bell-handle" />}

      {/* Items list */}
      <div
        className="bell-list"
        style={{ maxHeight: isMobile ? "55svh" : 300 }}
        role="group"
        aria-label={onSelect ? "Project reminders" : "Follow-up notifications"}
      >
        {denied ? (
          <span role="alert">Project reminder access denied.</span>
        ) : can("read") && (reminders.isPaused || reminders.isError) ? (
          <button
            type="button"
            className="btn btn-secondary"
            disabled={reminders.isFetching}
            onClick={() => reminders.refetch()}
          >
            {reminders.isFetching
              ? "Retrying…"
              : reminders.isPaused
                ? "Offline. Waiting to reconnect…"
                : "Project reminders unavailable. Retry"}
          </button>
        ) : (
          waiting && <span role="status">Loading project reminders…</span>
        )}
        {displayItems.length === 0 && !unavailable ? (
          <div className="bell-empty">
            <span className="bell-empty-icon" aria-hidden="true">
              <BellOff size={20} strokeWidth={1.75} />
            </span>
            <span className="bell-empty-title">No notifications</span>
            <span className="bell-empty-sub">
              {onSelect
                ? "No Project reminders require your attention."
                : "You're all caught up — no follow-ups pending."}
            </span>
          </div>
        ) : (
          displayItems.map((item: any) => {
            const status = item._status as Status;
            return (
              <button
                key={`${item.projectId ? "project" : "lead"}:${item.projectId || ""}:${item.id}`}
                onClick={() => {
                  trigger.current?.focus();
                  item.projectId
                    ? onSelect
                      ? onSelect(item.projectId, item.id, trigger.current)
                      : setLocation(
                          `/projects?project=${item.projectId}&tab=${item.id === "target" || item.id === "plannedStart" ? "details" : "update"}&reminder=${item.id}`,
                        )
                    : onLeadClick?.(item.id);
                  setOpen(false);
                }}
                className="bell-item"
                aria-label={`${item.leadName}, ${item.obligation ? item.obligation + ", " + item.urgency : STATUS_CFG[status].label}${item.activeFollowUpDate ? `, due ${formatShortDate(item.activeFollowUpDate)}` : ""}${item.time ? ", " + item.time : ""}`}
                type="button"
              >
                <span
                  className={`bell-item-icon ${STATUS_CFG[status].iconClass}`}
                  aria-hidden="true"
                >
                  <Briefcase size={15} strokeWidth={1.9} />
                </span>
                <span className="bell-item-body">
                  <span className="bell-item-top">
                    <span className="bell-item-name" title={item.leadName}>
                      {item.projectId ? "" : "Lead · "}
                      {item.leadName}
                    </span>
                    {!item.projectId && <StatusPill status={status} />}
                  </span>
                  {item.projectId && (
                    <span className="bell-project-line">
                      <span>{item.obligation}</span>
                      <StatusPill status={status} label={item.urgency} />
                    </span>
                  )}
                  {item.dealHandler && (
                    <span className="bell-item-meta bell-item-meta--user">
                      <User size={12} strokeWidth={2} aria-hidden="true" />
                      <span>{resolveName?.(item.dealHandler)}</span>
                    </span>
                  )}
                  <span className="bell-item-meta">
                    <CalendarDays
                      size={12}
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>
                      {item.activeFollowUpDate
                        ? formatShortDate(item.activeFollowUpDate)
                        : "—"}{" "}
                      {item.time}
                    </span>
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Divider */}
      <div className="bell-divider" />

      {/* Footer */}
      {showLeads && (
        <div className="bell-footer">
          <button
            onClick={() => {
              setLocation("/follow-up");
              setOpen(false);
            }}
            className="bell-cta"
            type="button"
          >
            View Lead Follow-Ups
            <ArrowRight size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );

  return (
    <div
      className="bell-anchor"
      ref={ref}
      style={{ position: "relative", flexShrink: 0 }}
    >
      {/* ── Bell button ── */}
      <button
        onClick={() => {
          if (!open && can("read") && !reminders.isFetching)
            void reminders.refetch();
          setOpen((v) => !v);
        }}
        ref={trigger}
        aria-expanded={open}
        aria-label={`${onSelect ? "Project reminder" : "Follow-up"} notifications, ${unavailable ? (waiting ? "loading" : "unavailable") : `${badgeCount} ${onSelect ? "due" : "urgent"}`}`}
        title={onSelect ? "Project reminders" : "Follow-up notifications"}
        className={`bell-trigger${open ? " bell-trigger--open" : ""}${badgeCount > 0 ? " bell-trigger--alert" : ""}`}
        style={{
          position: "relative",
          borderRadius: 12,
          padding: "8px 10px",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          minWidth: 44,
          minHeight: 44,
          justifyContent: "center",
        }}
      >
        <Bell size={20} strokeWidth={1.75} />
        {badgeCount > 0 && <span className="bell-count">{badgeLabel}</span>}
      </button>

      {/* ── Desktop popover ── */}
      {open && !isMobile && (
        <div
          className="bell-panel"
          onBlur={(e) => {
            if (e.relatedTarget && !ref.current?.contains(e.relatedTarget))
              setOpen(false);
          }}
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            zIndex: 9999,
            width: "min(340px, calc(100vw - 40px))",
            borderRadius: 18,
            overflow: "hidden",
          }}
        >
          {panelContent}
        </div>
      )}

      {/* ── Mobile bottom sheet (portaled to body to escape any ancestor
              stacking-context / transform / overflow:hidden) ── */}
      {open &&
        isMobile &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              onClick={() => setOpen(false)}
              aria-hidden="true"
              className="bell-sheet-overlay-portal"
              style={{
                position: "fixed",
                inset: 0,
                backdropFilter: "blur(4px)",
                WebkitBackdropFilter: "blur(4px)",
                zIndex: 100000,
                animation: "fade-in 180ms ease both",
              }}
            />
            <div
              className="bell-mobile-sheet"
              ref={sheet}
              role="dialog"
              aria-modal="true"
              aria-label={
                onSelect ? "Project reminders" : "Follow-up notifications"
              }
              style={{
                position: "fixed",
                left: 0,
                right: 0,
                bottom: 0,
                width: "100%",
                maxHeight: "80svh",
                background: "var(--bg-elevated)",
                borderTop: "1px solid var(--border-subtle)",
                borderTopLeftRadius: 18,
                borderTopRightRadius: 18,
                boxShadow:
                  "0 -8px 40px rgba(0,0,0,0.35), 0 0 0 1px var(--border-subtle)",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                paddingBottom: "env(safe-area-inset-bottom, 16px)",
                zIndex: 100001,
                animation: "sheet-up 220ms ease both",
              }}
            >
              {panelContent}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
