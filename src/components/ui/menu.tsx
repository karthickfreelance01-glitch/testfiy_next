"use client";

import { EllipsisVertical, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface MenuItem {
  label: ReactNode;
  icon?: LucideIcon;
  onClick: () => void;
  danger?: boolean;
  hidden?: boolean;
  disabled?: boolean;
}

/** Row action menu (three dots) that closes on outside click / Escape. */
export function Menu({ items, label = "Actions", trigger }: { items: MenuItem[]; label?: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const visible = items.filter((i) => !i.hidden);
  if (!visible.length) return null;
  return (
    <div className="relative inline-block" ref={ref}>
      <button type="button" className="btn btn-ghost btn-sm btn-icon" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {trigger ?? <EllipsisVertical />}
      </button>
      {open && (
        <div className="dropdown min-w-[200px] z-50" role="menu">
          {visible.map((i, k) => (
            <button
              key={k}
              type="button"
              role="menuitem"
              disabled={i.disabled}
              className={`dropdown-item ${i.danger ? "danger" : ""}`}
              onClick={() => {
                setOpen(false);
                i.onClick();
              }}
            >
              {i.icon && <i.icon />} {i.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
