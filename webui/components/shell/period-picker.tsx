"use client";

import { months } from "@/lib/demo-data";
import { useStore } from "@/lib/store";
import { BareSelect } from "@/components/ui/form";
import { CalendarDays } from "lucide-react";

/** Month and year are always set, so a report can never be run with "month 00". */
export function PeriodPicker() {
  const { period, setPeriod } = useStore();
  const years = Array.from({ length: 8 }, (_, i) => 2022 + i);
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Payroll period">
      <CalendarDays aria-hidden className="hidden size-4 text-muted sm:block" />
      <BareSelect
        aria-label="Month"
        value={period.month}
        onChange={(e) => setPeriod({ ...period, month: Number(e.target.value) })}
        className="h-10 w-32"
      >
        {months.map((m, i) => (
          <option key={m} value={i}>
            {m}
          </option>
        ))}
      </BareSelect>
      <BareSelect
        aria-label="Year"
        value={period.year}
        onChange={(e) => setPeriod({ ...period, year: Number(e.target.value) })}
        className="h-10 w-24"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </BareSelect>
    </div>
  );
}
