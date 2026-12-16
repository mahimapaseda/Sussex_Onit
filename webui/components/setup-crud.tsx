"use client";

import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { SelectField, TextField } from "@/components/ui/form";
import { Card, CardHeader, EmptyState } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

export type FieldDef = {
  key: string;
  label: string;
  kind?: "text" | "select" | "checkbox";
  options?: string[];
  required?: boolean;
  /** treat this value as a unique code and upper-case it */
  code?: boolean;
  pattern?: RegExp;
  patternMsg?: string;
  maxLength?: number;
  hint?: string;
};

type Values = Record<string, string | boolean>;

/** Generic list + dialog editor used by every simple setup page. */
export function SetupCrud<T extends { id: string }>({
  title,
  description,
  noun,
  fields,
  rows,
  setRows,
  idPrefix,
  top,
}: {
  title: string;
  description: string;
  noun: string;
  fields: FieldDef[];
  rows: T[];
  setRows: (r: T[]) => void;
  idPrefix: string;
  top?: ReactNode;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState<T | "new" | null>(null);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<T | null>(null);

  const rec = (r: T) => r as unknown as Record<string, string | boolean>;

  function openNew() {
    setValues(Object.fromEntries(fields.map((f) => [f.key, f.kind === "checkbox" ? false : f.kind === "select" ? (f.options?.[0] ?? "") : ""])));
    setErrors({});
    setEditing("new");
  }
  function openEdit(r: T) {
    setValues({ ...rec(r) });
    setErrors({});
    setEditing(r);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    for (const f of fields) {
      const v = values[f.key];
      if (f.kind === "checkbox") continue;
      const s = String(v ?? "").trim();
      if (f.required && !s) er[f.key] = `${f.label} is required.`;
      else if (s && f.pattern && !f.pattern.test(s)) er[f.key] = f.patternMsg ?? `${f.label} is not valid.`;
      else if (f.code && rows.some((r) => r.id !== (editing !== "new" && editing ? editing.id : "") && String(rec(r)[f.key]).toUpperCase() === s.toUpperCase())) er[f.key] = `${f.label} "${s}" already exists.`;
    }
    setErrors(er);
    if (Object.keys(er).length) return;
    const clean: Values = {};
    for (const f of fields) clean[f.key] = f.kind === "checkbox" ? Boolean(values[f.key]) : f.code ? String(values[f.key]).trim().toUpperCase() : String(values[f.key] ?? "").trim();
    if (editing === "new") {
      setRows([...rows, { id: `${idPrefix}${Date.now()}`, ...clean } as unknown as T]);
      toast(`${noun} added.`);
    } else if (editing) {
      const id = editing.id;
      setRows(rows.map((r) => (r.id === id ? ({ ...r, ...clean } as T) : r)));
      toast(`${noun} updated.`);
    }
    setEditing(null);
  }

  const columns: Column<T>[] = [
    ...fields.map<Column<T>>((f) => ({
      key: f.key,
      header: f.label,
      sortable: f.kind !== "checkbox",
      value: (r) => (f.kind === "checkbox" ? (rec(r)[f.key] ? "Yes" : "No") : String(rec(r)[f.key] ?? "")),
    })),
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={() => openEdit(r)} aria-label={`Edit ${String(rec(r)[fields[0].key])}`}>
            <Pencil aria-hidden className="size-4" />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(r)} aria-label={`Delete ${String(rec(r)[fields[0].key])}`}>
            <Trash2 aria-hidden className="size-4 text-danger" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      {top}
      <Card>
        <CardHeader
          title={title}
          description={description}
          actions={
            <Button variant="primary" onClick={openNew}>
              <Plus aria-hidden className="size-4" /> Add {noun.toLowerCase()}
            </Button>
          }
        />
        <DataTable
          caption={title}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          pageSize={12}
          initialSort={{ key: fields[0].key, dir: "asc" }}
          empty={<EmptyState title={`No ${noun.toLowerCase()} yet`} description="Add the first one to get started." action={<Button variant="primary" onClick={openNew}>Add {noun.toLowerCase()}</Button>} />}
        />
      </Card>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === "new" ? `Add ${noun.toLowerCase()}` : `Edit ${noun.toLowerCase()}`}
        footer={
          <>
            <Button onClick={() => setEditing(null)}>Cancel</Button>
            <Button variant="primary" type="submit" form="setup-form">
              Save
            </Button>
          </>
        }
      >
        <form id="setup-form" onSubmit={submit} noValidate className="space-y-4">
          {fields.map((f) =>
            f.kind === "checkbox" ? (
              <label key={f.key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4" checked={Boolean(values[f.key])} onChange={(e) => setValues({ ...values, [f.key]: e.target.checked })} />
                {f.label}
              </label>
            ) : f.kind === "select" ? (
              <SelectField key={f.key} label={f.label} required={f.required} value={String(values[f.key] ?? "")} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} error={errors[f.key]}>
                {f.options?.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </SelectField>
            ) : (
              <TextField key={f.key} label={f.label} required={f.required} maxLength={f.maxLength} hint={f.hint} value={String(values[f.key] ?? "")} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} error={errors[f.key]} />
            ),
          )}
        </form>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        danger
        title={`Delete ${noun.toLowerCase()}?`}
        description={<>This removes <strong>{deleting ? String(rec(deleting)[fields[0].key]) : ""}</strong> from the list (demo data only).</>}
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleting) {
            setRows(rows.filter((r) => r.id !== deleting.id));
            toast(`${noun} deleted.`);
          }
        }}
      />
    </>
  );
}
