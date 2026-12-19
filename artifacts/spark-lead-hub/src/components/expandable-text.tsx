import { useId, useLayoutEffect, useRef, useState } from "react";

/** Measure laid-out lines rather than guessing from a character limit. */
export function ExpandableText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const id = useId(),
    node = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false),
    [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const el = node.current!;
    function measure() {
      if (!el.clientWidth) return;
      const limit = 3 * parseFloat(getComputedStyle(el).lineHeight);
      setLong(el.scrollHeight > limit + 1);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);
  return (
    <span className={"readable-copy " + className}>
      <span ref={node} id={id} className="readable-body" data-open={open}>
        {text}
      </span>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={(e) => {
            const button = e.currentTarget;
            setOpen(!open);
            if (open)
              requestAnimationFrame(() =>
                button.scrollIntoView({
                  block: "nearest",
                  behavior: "instant",
                }),
              );
          }}
        >
          View {open ? "Less" : "More"}
        </button>
      )}
    </span>
  );
}
