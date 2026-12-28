"use client";

import { EllipsisVertical, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface MenuItem {
  label: ReactNode;
  icon?: LucideIcon;
  onClick: () => void;
  danger?: boolean;
  hidden?: boolean;
  disabled?: boolean;
}

/** Gap to the button, and the least distance kept from the window edges. */
const GAP = 8;

/**
 * Row action menu (three dots) that closes on outside click / Escape.
 * The list is drawn on <body>, so a scrolling table around the button cannot cut it off.
 */
export function Menu({ items, label = "Actions", trigger }: { items: MenuItem[]; label?: string; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // Below the button, or above it when there is more room there. Runs before paint.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = button.current?.getBoundingClientRect();
      const el = list.current;
      if (!b || !el) return;
      const { offsetWidth: width, offsetHeight: height } = el;
      const below = window.innerHeight - b.bottom - 2 * GAP;
      const top = height <= below || below >= b.top - 2 * GAP ? b.bottom + GAP : b.top - GAP - height;
      el.style.top = `${Math.max(GAP, Math.min(top, window.innerHeight - height - GAP))}px`;
      el.style.left = `${Math.max(GAP, Math.min(b.right - width, window.innerWidth - width - GAP))}px`;
    };
    place();
    list.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!button.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    };
    // The list sits at the end of the page, so Tab and Escape go back to the button.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" && !(e.key === "Tab" && list.current?.contains(document.activeElement))) return;
      button.current?.focus();
      setOpen(false);
    };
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
    <div className="inline-block">
      <button ref={button} type="button" className="btn btn-ghost btn-sm btn-icon" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {trigger ?? <EllipsisVertical />}
      </button>
      {open &&
        createPortal(
          <div ref={list} className="dropdown min-w-[200px] whitespace-nowrap overflow-y-auto" style={{ position: "fixed", top: 0, left: 0, right: "auto", maxHeight: `calc(100vh - ${2 * GAP}px)` }} role="menu">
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
          </div>,
          document.body
        )}
    </div>
  );
}
