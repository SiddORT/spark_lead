import { useId, useState, useEffect, useRef, useLayoutEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Search, X } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  prefix?: React.ReactNode;
  color?: string;
  disabled?: boolean;
}

interface CustomSelectProps {
  value: string | null;
  options: SelectOption[];
  placeholder?: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
}

export function CustomSelect({
  value,
  options,
  placeholder = "Select…",
  onChange,
  disabled,
  className = "",
  searchable = false,
}: CustomSelectProps) {
  const listId = useId();
  const [open, setOpen]       = useState(false);
  const [query, setQuery]     = useState("");
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});
  const containerRef          = useRef<HTMLDivElement>(null);
  const triggerRef            = useRef<HTMLDivElement>(null);
  const searchRef             = useRef<HTMLInputElement>(null);
  const selected              = options.find((o) => o.value === value);

  const PANEL_MAX_HEIGHT = 240;
  const PANEL_MIN_WIDTH  = 160;

  const calcPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const dropUp = spaceBelow < PANEL_MAX_HEIGHT + 8 && spaceAbove > spaceBelow;

    setPanelStyle({
      position: "fixed",
      left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(rect.width, PANEL_MIN_WIDTH) - 8)),
      width: Math.min(window.innerWidth - 16, Math.max(rect.width, PANEL_MIN_WIDTH)),
      maxHeight: Math.max(90, Math.min(PANEL_MAX_HEIGHT, (dropUp ? spaceAbove : spaceBelow) - 10)),
      zIndex: 9999,
      ...(dropUp
        ? { bottom: window.innerHeight - rect.top + 4 }
        : { top: rect.bottom + 4 }),
    });
  }, []);

  useLayoutEffect(() => {
    if (open) calcPosition();
  }, [open, calcPosition]);

  useEffect(() => {
    if (!open) { setQuery(""); return; }

    const onScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.cselect-portal-panel')) return;
      calcPosition();
    };
    const onResize = () => calcPosition();

    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, calcPosition]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current && !containerRef.current.contains(e.target as Node) &&
        !(e.target as Element)?.closest?.(".cselect-portal-panel")
      ) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (searchable) searchRef.current?.focus({preventScroll: true});
    else document.getElementById(listId)?.querySelector<HTMLElement>('[role=option]:not([aria-disabled=true])')?.focus({preventScroll:true});
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        setOpen(false);
        triggerRef.current?.focus({preventScroll: true});
        return;
      }
      const list = document.getElementById(listId);
      if (!list) return;
      const items = Array.from(list.querySelectorAll<HTMLElement>('[role=option]:not([aria-disabled=true])'));
      const index = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = event.key === 'ArrowDown' ? index + 1 : index - 1;
        if (next < 0 && searchable) searchRef.current?.focus();
        else items[next < 0 ? items.length - 1 : next % items.length]?.focus();
      } else if ((event.key === 'Enter' || (index >= 0 && event.key === ' ')) &&
          (index >= 0 || event.target === searchRef.current)) {
        event.preventDefault();
        items[Math.max(index, 0)]?.click();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, searchable, listId]);

  const filtered = searchable && query.trim()
    ? options.filter(o => o.label.toLowerCase().includes(query.toLowerCase()))
    : options;

  const panel = (
    <div
      className="cselect-portal-panel"
      style={panelStyle}
      onMouseDown={e => e.stopPropagation()}
    >
      {searchable && (
        <div className="cselect-search-row">
          <Search size={12} className="cselect-search-icon" />
          <input
            ref={searchRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search…"
            className="cselect-search-input"
            aria-label={`Search ${placeholder}`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search" className="cselect-search-clear"
            >
              <X size={11} />
            </button>
          )}
        </div>
      )}

      <div id={listId} role="listbox" aria-label={placeholder} className="cselect-options-scroll">
        {filtered.map((option) => (
          <div
            key={option.value}
            className={`cselect-option ${value === option.value ? "is-selected" : ""} ${option.disabled ? "is-disabled" : ""}`}
            onClick={() => {
              if (!option.disabled) {
                triggerRef.current?.focus({preventScroll:true});
                onChange(option.value);
                setOpen(false);
                setQuery("");
              }
            }}
            tabIndex={-1} aria-disabled={!!option.disabled} role="option"
            aria-selected={value === option.value}
          >
            {option.color && (
              <span className="cselect-dot" style={{ background: option.color }} />
            )}
            {option.prefix && (
              <span className="cselect-prefix">{option.prefix}</span>
            )}
            <span className="cselect-option-label">{option.label}</span>
            {value === option.value && (
              <Check size={13} className="cselect-check" />
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="cselect-empty">No results</div>
        )}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className={`cselect ${className} ${disabled ? "disabled" : ""}`}>
      <div
        ref={triggerRef}
        className={`cselect-trigger ${open ? "open" : ""} ${!value ? "placeholder" : ""}`}
        onClick={() => !disabled && setOpen((o) => !o)}
        role="combobox" aria-expanded={open} aria-controls={open ? listId : undefined} aria-label={placeholder} aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
            e.preventDefault();
            if (!disabled) setOpen((o) => !o);
          }
        }}
      >
        <span className="cselect-value">
          {selected ? (
            <>
              {selected.color && (
                <span className="cselect-dot" style={{ background: selected.color }} />
              )}
              {selected.prefix && (
                <span className="cselect-prefix">{selected.prefix}</span>
              )}
              {selected.label}
            </>
          ) : (
            <span className="cselect-placeholder">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          size={14}
          className="cselect-chevron"
          style={{
            transform: open ? "rotate(180deg)" : "none",
            transition: "transform 150ms ease",
          }}
        />
      </div>

      {open && createPortal(panel, document.body)}
    </div>
  );
}
