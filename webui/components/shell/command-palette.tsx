"use client";

import { reports } from "@/lib/demo-data";
import { allNavItems } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CornerDownLeft, FileBarChart, Search, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

type Cmd = { id: string; label: string; hint: string; href: string; icon: typeof Search; text: string };

/** Ctrl+K: jump to any screen, report or employee by typing a few letters. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { companyEmployees } = useStore();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const dlg = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const all = useMemo<Cmd[]>(
    () => [
      ...allNavItems.map((n) => ({ id: `n-${n.href}`, label: n.label, hint: "Go to screen", href: n.href, icon: n.icon as typeof Search, text: `${n.label} ${n.keywords ?? ""}` })),
      ...reports.map((r) => ({ id: `r-${r.id}`, label: r.name, hint: `Report - ${r.group}`, href: `/reports/${r.id}`, icon: FileBarChart, text: `${r.name} ${r.group} report` })),
      ...companyEmployees.map((e) => ({ id: `e-${e.id}`, label: `${e.empNo} ${e.name}`, hint: `Employee - ${e.department}`, href: `/employees/${e.id}`, icon: UserRound, text: `${e.empNo} ${e.name} ${e.department} employee` })),
    ],
    [companyEmployees],
  );

  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((c) => terms.every((t) => c.text.toLowerCase().includes(t))).slice(0, 30);
  }, [all, q]);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    }
    if (!open && d.open) d.close();
  }, [open]);

  function go(i: number) {
    const r = results[i];
    if (!r) return;
    onClose();
    setQ("");
    router.push(r.href);
  }

  return (
    <dialog
      ref={dlg}
      aria-label="Command palette"
      onClose={() => {
        onClose();
        setQ("");
        setActive(0);
      }}
      onClick={(e) => e.target === dlg.current && onClose()}
      className="mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl rounded-xl border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/50"
    >
      {open && (
        <div
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(results.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(active);
            }
          }}
        >
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Search aria-hidden className="size-5 text-muted" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={results[active] ? `${listId}-${results[active].id}` : undefined}
              aria-label="Search screens, reports and employees"
              placeholder="Search screens, reports and employees"
              className="h-14 flex-1 bg-transparent text-base placeholder:text-muted focus:outline-none"
            />
            <kbd className="rounded border border-line px-1.5 py-0.5 text-xs text-muted">Esc</kbd>
          </div>
          <ul id={listId} role="listbox" aria-label="Results" className="max-h-80 overflow-y-auto p-2">
            {results.map((r, i) => (
              <li
                key={r.id}
                id={`${listId}-${r.id}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(i)}
                className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm", i === active && "bg-brand-soft")}
              >
                <r.icon aria-hidden className="size-4 shrink-0 text-muted" />
                <span className="flex-1 truncate font-medium">{r.label}</span>
                <span className="text-xs text-muted">{r.hint}</span>
                {i === active && <CornerDownLeft aria-hidden className="size-4 text-muted" />}
              </li>
            ))}
            {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nothing matches &quot;{q}&quot;.</li>}
          </ul>
        </div>
      )}
    </dialog>
  );
}
