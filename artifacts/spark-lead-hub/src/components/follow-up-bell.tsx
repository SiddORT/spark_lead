import { useQuery } from "@tanstack/react-query";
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

function StatusPill({ status }: { status: Status }) {
  const c = STATUS_CFG[status];
  const PillIcon = c.PillIcon;
  return (
    <span className={c.className}>
      <PillIcon size={11} strokeWidth={2.25} aria-hidden="true" />
      {c.label}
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
  const reminders = useQuery<
    {
      id: string;
      projectId: string;
      name: string;
      time: string;
      date: string;
    }[]
  >({
    queryKey: ["/api/projects/reminders", user?.id],
    queryFn: () => request("reminders"),
    enabled: !!user?.id && can("read"),
    retry: false,
    notifyOnChangeProps: ["data", "isError", "isLoading", "dataUpdatedAt"],
    refetchInterval: 60000,
  });
  const projectItems =
    can("read") && !reminders.isError
      ? Array.from(
          new Map((reminders.data || []).map((r) => [r.id, r])).values(),
        ).map((r) => ({
          id: r.id,
          projectId: r.projectId,
          leadName: "Project · " + r.name,
          activeFollowUpDate: r.date,
          time: r.time,
        }))
      : [];
  const enriched = [...projectItems, ...(showLeads ? leads : [])]
    .filter(
      (l: any) => !!l.activeFollowUpDate && !l.statusIsWon && !l.statusIsLost,
    )
    .map((l: any) => {
      const status = getStatus(l.activeFollowUpDate);
      return {
        ...l,
        orderDate: new Date(l.activeFollowUpDate).getTime(),
        _status:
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
      return b.orderDate - a.orderDate;
    });

  const badgeCount = enriched.filter(
    (l: any) => l._status === "OVERDUE" || l._status === "TODAY",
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

  const badgeLabel = badgeCount > 9 ? "9+" : String(badgeCount);

  const panelContent = (
    <>
      {/* Header */}
      <div className="bell-header">
        <span className="bell-header-title">
          <BellRing size={15} strokeWidth={2} aria-hidden="true" />
          {onSelect ? "Project follow-ups" : "Follow-Ups"}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {badgeCount > 0 && (
            <span
              className="bell-pill bell-pill--overdue"
              style={{ borderRadius: 999, padding: "2px 10px", fontSize: 11 }}
            >
              {badgeCount} urgent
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
        aria-label="Follow-up notifications"
      >
        {can("read") && reminders.isError && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => reminders.refetch()}
          >
            Project reminders unavailable. Retry
          </button>
        )}
        {can("read") && reminders.isLoading && (
          <span role="status">Loading project reminders…</span>
        )}
        {displayItems.length === 0 &&
        !(can("read") && (reminders.isLoading || reminders.isError)) ? (
          <div className="bell-empty">
            <span className="bell-empty-icon" aria-hidden="true">
              <BellOff size={20} strokeWidth={1.75} />
            </span>
            <span className="bell-empty-title">No notifications</span>
            <span className="bell-empty-sub">
              You're all caught up — no follow-ups pending.
            </span>
          </div>
        ) : (
          displayItems.map((item: any) => {
            const status = item._status as Status;
            return (
              <button
                key={`${item.projectId ? "project" : "lead"}:${item.id}`}
                onClick={() => {
                  trigger.current?.focus();
                  item.projectId
                    ? onSelect
                      ? onSelect(item.projectId, item.id, trigger.current)
                      : setLocation(
                          `/projects?project=${item.projectId}&tab=update&reminder=${item.id}`,
                        )
                    : onLeadClick?.(item.id);
                  setOpen(false);
                }}
                className="bell-item"
                aria-label={`${item.leadName}, ${STATUS_CFG[status].label}${item.activeFollowUpDate ? `, due ${formatShortDate(item.activeFollowUpDate)}` : ""}${item.time ? ", " + item.time : ""}`}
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
                    <StatusPill status={status} />
                  </span>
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
        aria-label={`${onSelect ? "Project follow-up" : "Follow-up"} notifications, ${badgeCount} urgent`}
        title="Follow-up notifications"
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
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            zIndex: 9999,
            width: 320,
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
              ref={sheet}
              role="dialog"
              aria-modal="true"
              aria-label="Follow-up notifications"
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
