import { useEffect, useRef, useState } from "react";
import { Eye, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetLeadsQueryKey,
  getGetLeadNotesQueryKey,
  useGetLatestLeadNotes,
  type LeadNote,
} from "@workspace/api-client-react";
import { useAuth } from "./auth-provider";
import { Popover, PopoverAnchor, PopoverContent } from "./ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";
import { LEAD_TYPE_CONFIG } from "@/lib/lead-type-config";
import { formatFullDate } from "@/lib/utils";
import "./follow-up-note.css";

const stamp = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
export function TypeMarker({ type }: { type: string }) {
  const config = LEAD_TYPE_CONFIG[type];
  if (!config) return null;
  const label = config.label + " Lead";
  return (
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={label}
          className={"fu-type " + config.badgeClass}
        >
          <config.icon size={16} />
        </span>
      </TooltipTrigger>
      <TooltipContent className="fu-tip">{label}</TooltipContent>
    </Tooltip>
  );
}

export function usePageNotes(ids: string, selected: string | null) {
  const { user, token } = useAuth();
  const cache = useQueryClient();
  const current = useRef(selected);
  current.current = selected;
  const result = useGetLatestLeadNotes(
    { ids },
    {
      query: {
        queryKey: [
          ...getGetLeadsQueryKey(),
          "latest-notes",
          user?.id,
          user?.role,
          ids,
        ],
        enabled: !!ids && !!user,
        staleTime: 0,
        gcTime: 0,
        retry: false,
      },
    },
  );
  useEffect(() => {
    if (!token) return;
    const abort = new AbortController();
    let reconnect: number,
      refresh: number,
      delay = 1000;
    function update() {
      clearTimeout(refresh);
      refresh = window.setTimeout(() => {
        void cache.invalidateQueries(
          { queryKey: getGetLeadsQueryKey() },
          { cancelRefetch: false },
        );
        if (current.current)
          void cache.invalidateQueries(
            { queryKey: getGetLeadNotesQueryKey(current.current) },
            { cancelRefetch: false },
          );
      }, 150);
    }
    // Fetch, not EventSource: use the same bearer header as normal requests, never a URL token.
    async function connect(recovering = false) {
      try {
        const response = await fetch(
          import.meta.env.BASE_URL + "api/leads/follow-up-changes",
          {
            headers: { Authorization: "Bearer " + token },
            signal: abort.signal,
          },
        );
        if ([401, 403].includes(response.status)) return;
        if (!response.ok || !response.body)
          throw new Error("Follow Up stream unavailable");
        const reader = response.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = "";
        if (recovering) update();
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (buffer + value).split("\n");
          buffer = lines.pop() || "";
          if (lines.includes("data: changed")) update();
          if (lines.includes(": keepalive")) delay = 1000;
        }
      } catch {
        if (abort.signal.aborted) return;
      }
      if (!abort.signal.aborted) {
        reconnect = window.setTimeout(() => connect(true), delay);
        delay = Math.min(delay * 2, 30000);
      }
    }
    void connect();
    return () => {
      abort.abort();
      clearTimeout(reconnect);
      clearTimeout(refresh);
    };
  }, [cache, token]);
  const [active, setActive] = useState<string>();
  const notes = new Map(result.data?.map((n) => [n.leadId, n]));
  useEffect(() => setActive(undefined), [ids, selected, result.isError]);
  return {
    notes,
    active,
    setActive,
    failed: result.isError,
    loading: result.isPending,
    retry: result.refetch,
  };
}
export function NoteCell({
  page,
  leadId,
  open,
}: {
  page: ReturnType<typeof usePageNotes>;
  leadId: string;
  open: (id?: string) => void;
}) {
  const note = page.notes.get(leadId);
  if (page.failed)
    return (
      <button
        className="fu-muted"
        onClick={(e) => {
          e.stopPropagation();
          void page.retry();
        }}
      >
        Notes unavailable · Retry
      </button>
    );
  if (page.loading) return <span className="fu-muted">Loading notes…</span>;
  if (!note)
    return (
      <button
        className="fu-muted"
        onClick={(e) => {
          e.stopPropagation();
          open();
        }}
      >
        No notes added yet
      </button>
    );
  return (
    <Preview
      key={note.id}
      note={note}
      active={page.active === note.id}
      select={page.setActive}
      open={open}
    />
  );
}
function Preview({
  note,
  active,
  select,
  open,
}: {
  note: LeadNote;
  active: boolean;
  select: React.Dispatch<React.SetStateAction<string | undefined>>;
  open: (id: string) => void;
}) {
  const timer = useRef<number | undefined>(undefined);
  const pinned = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const keep = () => clearTimeout(timer.current);
  const close = () => {
    keep();
    pinned.current = false;
    select((id) => (id === note.id ? undefined : id));
  };
  const leave = () => {
    keep();
    if (!pinned.current) timer.current = window.setTimeout(close, 240);
  };
  useEffect(() => {
    if (!active) pinned.current = false;
    return keep;
  }, [active]);
  const date = stamp.format(new Date(note.createdAt));
  return (
    <Popover
      open={active}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <PopoverAnchor asChild>
        <div
          className="fu-cell"
          onClick={(e) => e.stopPropagation()}
          onPointerLeave={leave}
          onPointerEnter={keep}
        >
          <button
            className="fu-note"
            onPointerEnter={(e) => {
              const el = e.currentTarget.firstElementChild!;
              if (
                e.pointerType === "mouse" &&
                el.scrollHeight > el.clientHeight + 1
              ) {
                keep();
                timer.current = window.setTimeout(() => select(note.id), 180);
              }
            }}
            onClick={() => {
              close();
              open(note.id);
            }}
          >
            <span>{note.content}</span>
            <time dateTime={note.createdAt}>{date} IST</time>
          </button>
          <button
            type="button"
            className="fu-eye"
            ref={trigger}
            aria-label="Preview full note"
            aria-haspopup="dialog"
            aria-expanded={active}
            onClick={() => {
              keep();
              if (active && pinned.current) close();
              else {
                pinned.current = true;
                select(note.id);
              }
            }}
          >
            <Eye size={16} />
          </button>
        </div>
      </PopoverAnchor>
      {active && (
        <PopoverContent
          className="fu-pop"
          aria-label="Full lead note"
          collisionPadding={12}
          sideOffset={5}
          onClick={(e) => e.stopPropagation()}
          onPointerEnter={keep}
          onPointerLeave={leave}
          onOpenAutoFocus={(e) => {
            if (!pinned.current) e.preventDefault();
          }}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={() => {
            if (pinned.current) trigger.current?.focus();
          }}
          onInteractOutside={(e) => {
            if (trigger.current?.contains(e.target as Node)) e.preventDefault();
          }}
        >
          <div className="fu-by">
            <strong>{note.authorName}</strong>
            <button
              className="fu-eye"
              aria-label="Close note preview"
              onClick={() => {
                close();
                trigger.current?.focus();
              }}
            >
              <X size={16} />
            </button>
          </div>
          <time>{date} IST</time>
          {note.followUpDate && (
            <div className="fu-historical">
              Follow-up recorded with this note:{" "}
              {formatFullDate(note.followUpDate)}
            </div>
          )}
          <div className="fu-copy" tabIndex={0}>
            {note.content}
          </div>
        </PopoverContent>
      )}
    </Popover>
  );
}
