"use client";

import { menus, type MenuEntry } from "@/lib/nav";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

/**
 * Classic menu bar (Setup, Postings, Process, Reports, View / Edit, Tools, Help),
 * built to the WAI-ARIA menubar pattern: Left/Right between menus, Down/Up inside a
 * menu, Escape to close, Home/End, and hover to switch once one menu is open.
 */
export function MenuBar({ onAction }: { onAction: (a: "palette" | "help" | "updates") => void }) {
  const [open, setOpen] = useState<number | null>(null);
  const [rovingTop, setRovingTop] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const tops = useRef<(HTMLButtonElement | null)[]>([]);
  const items = useRef<(HTMLElement | null)[]>([]);
  const focusItem = useRef<number | null>(null);

  // after a menu opens by keyboard, move focus into it
  useEffect(() => {
    if (open !== null && focusItem.current !== null) {
      items.current[focusItem.current]?.focus();
      focusItem.current = null;
    }
  }, [open]);

  useEffect(() => {
    if (open === null) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const count = menus.length;

  function openMenu(i: number, itemIndex: number | null) {
    focusItem.current = itemIndex;
    items.current = [];
    setRovingTop(i);
    setOpen(i);
  }

  function onTopKey(e: KeyboardEvent, i: number) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const n = (i + (e.key === "ArrowRight" ? 1 : count - 1)) % count;
      setRovingTop(n);
      tops.current[n]?.focus();
      if (open !== null) openMenu(n, null);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu(i, e.key === "ArrowDown" ? 0 : menus[i].entries.length - 1);
    } else if (e.key === "Escape") {
      setOpen(null);
    }
  }

  function onItemKey(e: KeyboardEvent, mi: number, ei: number) {
    const len = menus[mi].entries.length;
    const go = (n: number) => {
      e.preventDefault();
      items.current[n]?.focus();
    };
    if (e.key === "ArrowDown") go((ei + 1) % len);
    else if (e.key === "ArrowUp") go((ei + len - 1) % len);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(len - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(null);
      tops.current[mi]?.focus();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const n = (mi + (e.key === "ArrowRight" ? 1 : count - 1)) % count;
      openMenu(n, 0);
      tops.current[n]?.focus();
      // focus moves into the new menu by the effect above
    } else if (e.key === "Tab") {
      setOpen(null);
    }
  }

  function run(entry: MenuEntry) {
    setOpen(null);
    if ("action" in entry) onAction(entry.action);
  }

  return (
    <div ref={root} role="menubar" aria-label="Main menu" className="flex items-center">
      {menus.map((m, mi) => {
        const isOpen = open === mi;
        return (
          <div key={m.label} className="relative">
            <button
              ref={(el) => {
                tops.current[mi] = el;
              }}
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={isOpen}
              tabIndex={rovingTop === mi ? 0 : -1}
              onClick={() => (isOpen ? setOpen(null) : openMenu(mi, null))}
              onMouseEnter={() => open !== null && open !== mi && openMenu(mi, null)}
              onKeyDown={(e) => onTopKey(e, mi)}
              className={cn("rounded px-3 py-1.5 text-sm hover:bg-surface-2", isOpen && "bg-brand-soft text-brand-soft-fg")}
            >
              {m.label}
            </button>
            {isOpen && (
              <div role="menu" aria-label={m.label} className="absolute left-0 top-full z-50 mt-0.5 min-w-56 rounded border border-line bg-surface py-1 shadow-lg">
                {m.entries.map((entry, ei) => {
                  const cls = "flex w-full items-center justify-between gap-6 px-4 py-2 text-left text-sm hover:bg-brand-soft hover:text-brand-soft-fg focus:bg-brand-soft focus:text-brand-soft-fg focus:outline-none";
                  const hint = entry.hint && <span className="text-xs text-muted">{entry.hint}</span>;
                  return "href" in entry ? (
                    <Link
                      key={entry.label}
                      ref={(el) => {
                        items.current[ei] = el;
                      }}
                      href={entry.href}
                      role="menuitem"
                      tabIndex={-1}
                      onClick={() => run(entry)}
                      onKeyDown={(e) => onItemKey(e, mi, ei)}
                      className={cls}
                    >
                      {entry.label}
                      {hint}
                    </Link>
                  ) : (
                    <button
                      key={entry.label}
                      ref={(el) => {
                        items.current[ei] = el;
                      }}
                      type="button"
                      role="menuitem"
                      tabIndex={-1}
                      onClick={() => run(entry)}
                      onKeyDown={(e) => onItemKey(e, mi, ei)}
                      className={cls}
                    >
                      {entry.label}
                      {hint}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
