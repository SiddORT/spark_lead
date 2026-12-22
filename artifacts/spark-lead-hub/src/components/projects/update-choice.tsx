import { useState } from "react";
import { ChevronDown, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import {
  Command,
  CommandInput,
  CommandItem,
  CommandEmpty,
  CommandList,
} from "../ui/command";

type Choice = { id: string; name: string; color?: string; disabled?: boolean };
export function UpdateChoice({
  label,
  value,
  options,
  change,
  disabled,
  placeholder = "Unassigned",
}: {
  label: string;
  value?: string | null;
  options: Choice[];
  change: (id: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [open, toggle] = useState(false);
  const selected = options.find((x) => x.id === value);
  const name = selected?.name || placeholder;
  return (
    <Popover open={open && !disabled} onOpenChange={toggle} modal>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="cselect-trigger pj-choice"
          aria-label={`${label}: ${name}`}
          disabled={disabled}
          title={name}
        >
          {selected?.color && (
            <i className="cselect-dot" style={{ background: selected.color }} />
          )}
          <span
            className={
              label.startsWith("Project ") ? "cselect-value" : undefined
            }
          >
            {name}
          </span>
          <ChevronDown size={14} className="cselect-chevron" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="pj-choice-menu" collisionPadding={8}>
        <Command label={label}>
          <CommandInput placeholder={`Search ${label.toLowerCase()}…`} />
          <CommandList>
            <CommandEmpty>No matches</CommandEmpty>
            {options.map((item) => (
              <CommandItem
                key={item.id}
                value={item.id || "unassigned"}
                keywords={[item.name]}
                disabled={item.disabled}
                onSelect={() => {
                  toggle(false);
                  if (item.id !== value) change(item.id);
                }}
              >
                {item.color && (
                  <span
                    className="size-2 rounded-full shrink-0"
                    style={{ background: item.color }}
                  />
                )}
                {item.name}
                {item.id === value && (
                  <Check size={13} className="ml-auto shrink-0" />
                )}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
