import { SlidersHorizontal } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
export function CompactFilters({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const [open, toggle] = useState(false),
    id = useId();
  return (
    <>
      <button
        className="btn btn-secondary compact-filter-toggle"
        type="button"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <SlidersHorizontal size={16} /> Filter{count ? ` (${count})` : ""}
      </button>
      <div className="compact-filter-fields" id={id} data-expanded={open}>
        {children}
      </div>
    </>
  );
}
