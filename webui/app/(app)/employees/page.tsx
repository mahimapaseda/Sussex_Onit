"use client";

import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { BareInput, BareSelect } from "@/components/ui/form";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import type { Employee } from "@/lib/demo-data";
import { useStore } from "@/lib/store";
import { downloadExcel, money } from "@/lib/utils";
import { Download, Search, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

export default function EmployeesPage() {
  const { companyEmployees, departments, grades, banks, company } = useStore();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");
  const [status, setStatus] = useState("");
  const [grade, setGrade] = useState("");

  const rows = useMemo(
    () =>
      companyEmployees.filter(
        (e) =>
          (!dept || e.department === dept) &&
          (!status || e.status === status) &&
          (!grade || e.grade === grade) &&
          `${e.empNo} ${e.name} ${e.nic}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [companyEmployees, q, dept, status, grade],
  );

  const columns: Column<Employee>[] = [
    { key: "empNo", header: "No.", value: (e) => e.empNo, sortable: true, className: "w-20" },
    {
      key: "name",
      header: "Name",
      value: (e) => e.name,
      sortable: true,
      render: (e) => (
        <Link href={`/employees/${e.id}`} className="font-medium text-brand hover:underline" onClick={(ev) => ev.stopPropagation()}>
          {e.name}
        </Link>
      ),
    },
    { key: "department", header: "Department", value: (e) => e.department, sortable: true },
    { key: "designation", header: "Designation", value: (e) => e.designation, sortable: true },
    { key: "grade", header: "Grade", value: (e) => e.grade, sortable: true },
    {
      key: "status",
      header: "Status",
      value: (e) => e.status,
      sortable: true,
      render: (e) => <Badge tone={e.status === "Active" ? "ok" : e.status === "New" ? "brand" : "neutral"}>{e.status}</Badge>,
    },
    { key: "basic", header: "Basic salary", align: "right", value: (e) => e.basic, sortable: true, render: (e) => money(e.basic) },
  ];

  const filtered = !!(q || dept || status || grade);

  return (
    <>
      <PageHeader
        title="Employees"
        description="Search, filter and open an employee. Click a column heading to sort."
        actions={
          <>
            <Button
              onClick={() =>
                downloadExcel(
                  `employees-${company.code}.xlsx`,
                  [
                    ["No", "Name", "NIC", "Department", "Designation", "Grade", "Status", "Basic", "Bank", "Account"],
                    ...rows.map((e) => [e.empNo, e.name, e.nic, e.department, e.designation, e.grade, e.status, e.basic, banks.find((b) => b.id === e.bankId)?.name ?? "", e.account]),
                  ],
                  { sheetName: `Employees ${company.code}`, numericColumns: [7] },
                )
              }
              disabled={rows.length === 0}
            >
              <Download aria-hidden className="size-4" /> Export Excel
            </Button>
            <Link href="/employees/new">
              <Button variant="primary">
                <UserPlus aria-hidden className="size-4" /> Add employee
              </Button>
            </Link>
          </>
        }
      />

      <Card>
        <div role="search" className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="relative min-w-60 flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted" />
            <BareInput aria-label="Search by number, name or NIC" placeholder="Search by number, name or NIC" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <BareSelect aria-label="Filter by department" value={dept} onChange={(e) => setDept(e.target.value)} className="w-44">
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id}>{d.name}</option>
            ))}
          </BareSelect>
          <BareSelect aria-label="Filter by grade" value={grade} onChange={(e) => setGrade(e.target.value)} className="w-36">
            <option value="">All grades</option>
            {grades.map((g) => (
              <option key={g.id}>{g.name}</option>
            ))}
          </BareSelect>
          <BareSelect aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="w-36">
            <option value="">All statuses</option>
            <option>Active</option>
            <option>New</option>
            <option>Resigned</option>
          </BareSelect>
          {filtered && (
            <Button
              variant="ghost"
              onClick={() => {
                setQ("");
                setDept("");
                setGrade("");
                setStatus("");
              }}
            >
              Clear filters
            </Button>
          )}
          <p className="ml-auto text-sm text-muted" aria-live="polite">
            {rows.length} of {companyEmployees.length} employees
          </p>
        </div>
        {companyEmployees.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No employees in this company"
            description="Add the first employee with the guided form."
            action={
              <Link href="/employees/new">
                <Button variant="primary">Add employee</Button>
              </Link>
            }
          />
        ) : (
          <DataTable
            caption="Employees"
            columns={columns}
            rows={rows}
            rowKey={(e) => e.id}
            onRowClick={(e) => router.push(`/employees/${e.id}`)}
            empty={<EmptyState icon={Search} title="No employees match these filters" description="Try a different search or clear the filters." />}
            initialSort={{ key: "empNo", dir: "asc" }}
          />
        )}
      </Card>
    </>
  );
}
