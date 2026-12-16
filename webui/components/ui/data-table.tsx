"use client";

import { cn } from "@/lib/utils";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "./button";

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  /** value used for sorting (and default rendering) */
  value?: (row: T) => string | number;
  sortable?: boolean;
  align?: "left" | "right";
  className?: string;
};

export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  onRowClick,
  pageSize = 10,
  empty,
  initialSort,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  pageSize?: number;
  empty?: ReactNode;
  initialSort?: { key: string; dir: "asc" | "desc" };
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [pageState, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.value) return rows;
    const v = col.value;
    return [...rows].sort((a, b) => {
      const x = v(a);
      const y = v(b);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return sort.dir === "asc" ? r : -r;
    });
  }, [rows, sort, columns]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const page = Math.min(pageState, pages - 1);
  const slice = sorted.slice(page * pageSize, page * pageSize + pageSize);

  function toggle(key: string) {
    setSort((s) => (s?.key === key ? (s.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }));
  }

  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div>
      <div className="overflow-x-auto" role="region" aria-label={`${caption} table`} tabIndex={0}>
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line bg-surface-2 text-left">
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("px-4 py-2.5 font-semibold", c.align === "right" && "text-right", c.className)}
                  >
                    {c.sortable && c.value ? (
                      <button
                        type="button"
                        onClick={() => toggle(c.key)}
                        className={cn("inline-flex items-center gap-1 rounded hover:text-brand", c.align === "right" && "flex-row-reverse")}
                      >
                        {c.header}
                        {active ? sort!.dir === "asc" ? <ArrowUp aria-hidden className="size-3.5" /> : <ArrowDown aria-hidden className="size-3.5" /> : <ChevronsUpDown aria-hidden className="size-3.5 text-muted" />}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {slice.map((r) => (
              <tr
                key={rowKey(r)}
                onClick={onRowClick ? () => onRowClick(r) : undefined}
                className={cn("border-b border-line last:border-0", onRowClick && "cursor-pointer hover:bg-surface-2")}
              >
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-2.5", c.align === "right" && "text-right tabular-nums", c.className)}>
                    {c.render ? c.render(r) : c.value ? c.value(r) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-sm text-muted">
          <span aria-live="polite">
            {page * pageSize + 1}-{Math.min(sorted.length, (page + 1) * pageSize)} of {sorted.length}
          </span>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setPage(page - 1)} disabled={page === 0} aria-label="Previous page">
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <span className="px-2">
              Page {page + 1} / {pages}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setPage(page + 1)} disabled={page >= pages - 1} aria-label="Next page">
              <ChevronRight aria-hidden className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
