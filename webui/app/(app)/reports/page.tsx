"use client";

import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { BareInput } from "@/components/ui/form";
import { reportGroups, reports } from "@/lib/demo-data";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { FileSearch, Search, Star } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

export default function ReportsHubPage() {
  const { favourites, toggleFavourite, company } = useStore();
  const [q, setQ] = useState("");
  const [onlyFav, setOnlyFav] = useState(false);

  const filtered = useMemo(
    () =>
      reports.filter(
        (r) =>
          (!onlyFav || favourites.includes(r.id)) &&
          (r.name + " " + r.description + " " + r.group).toLowerCase().includes(q.trim().toLowerCase()),
      ),
    [q, onlyFav, favourites],
  );

  return (
    <>
      <PageHeader title="Reports" description={`${reports.length} reports for ${company.name}. Pick one, set filters, then preview, print or export.`} />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-md">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <BareInput aria-label="Search reports" placeholder="Search reports, e.g. EPF, bank, payslip" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" type="search" />
        </div>
        <button
          type="button"
          aria-pressed={onlyFav}
          onClick={() => setOnlyFav(!onlyFav)}
          className={cn("inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm", onlyFav ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface hover:bg-surface-2")}
        >
          <Star aria-hidden className={cn("size-4", onlyFav && "fill-current")} /> Favourites ({favourites.length})
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={FileSearch} title="No reports match" description={onlyFav ? "You have no favourites matching this search." : "Try a shorter search word."} />
      ) : (
        reportGroups.map((g) => {
          const list = filtered.filter((r) => r.group === g);
          if (!list.length) return null;
          return (
            <section key={g} aria-labelledby={`g-${g}`} className="mb-8">
              <h2 id={`g-${g}`} className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">
                {g} <span className="font-normal normal-case">({list.length})</span>
              </h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {list.map((r) => {
                  const fav = favourites.includes(r.id);
                  return (
                    <li key={r.id} className="relative rounded-xl border border-line bg-surface transition hover:border-brand">
                      <Link href={`/reports/${r.id}`} className="block rounded-xl p-4 pr-12">
                        <span className="font-medium">{r.name}</span>
                        <span className="mt-1 block text-sm text-muted">{r.description}</span>
                        {r.requiresEmployee && (
                          <span className="mt-2 inline-block">
                            <Badge>Needs an employee</Badge>
                          </span>
                        )}
                      </Link>
                      <button
                        type="button"
                        aria-pressed={fav}
                        aria-label={`${fav ? "Remove" : "Add"} ${r.name} ${fav ? "from" : "to"} favourites`}
                        onClick={() => toggleFavourite(r.id)}
                        className="absolute right-2 top-2 grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-warn"
                      >
                        <Star aria-hidden className={cn("size-5", fav && "fill-current text-warn")} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}
    </>
  );
}
