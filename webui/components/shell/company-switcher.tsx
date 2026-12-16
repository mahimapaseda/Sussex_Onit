"use client";

import { companies } from "@/lib/demo-data";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Building2, Check, ChevronsUpDown, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

/** Searchable company picker (replaces the old drop-down with 50 entries). */
export function CompanySwitcher() {
  const { company, setCompanyId } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const list = companies.filter((c) => `${c.code} ${c.name}`.toLowerCase().includes(q.toLowerCase()));

  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const onDoc = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function choose(i: number) {
    const c = list[i];
    if (!c) return;
    setCompanyId(c.id);
    setOpen(false);
  }

  return (
    <div ref={root} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setQ("");
          setActive(0);
          setOpen((o) => !o);
        }}
        className="flex h-10 max-w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm hover:bg-surface-2"
      >
        <Building2 aria-hidden className="size-4 shrink-0 text-muted" />
        <span className="sr-only">Company:</span>
        <span className="truncate font-medium">
          <span className="text-muted">{company.code}</span> {company.name}
        </span>
        <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      {open && (
        <div
          className="absolute left-0 top-12 z-40 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-2 shadow-xl"
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(list.length - 1, a + 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              choose(active);
            }
          }}
        >
          <div className="relative mb-2">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted" />
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-label="Search companies by code or name"
              placeholder="Search by code or name"
              className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-3 text-sm"
            />
          </div>
          <ul id={listId} role="listbox" aria-label="Companies" className="max-h-72 overflow-y-auto">
            {list.map((c, i) => (
              <li
                key={c.id}
                role="option"
                aria-selected={c.id === company.id}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(i)}
                className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm", i === active && "bg-brand-soft")}
              >
                <span className="w-9 shrink-0 text-muted">{c.code}</span>
                <span className="flex-1">{c.name}</span>
                {c.id === company.id && <Check aria-hidden className="size-4 text-brand" />}
              </li>
            ))}
            {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">No company matches &quot;{q}&quot;.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
