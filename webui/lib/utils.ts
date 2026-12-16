import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { buildXlsxBytes, type XlsxBuildOptions } from "./xlsx";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function money(n: number) {
  return n.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function downloadExcel(filename: string, rows: (string | number)[][], opts?: XlsxBuildOptions) {
  const xlsxName = filename.replace(/\.csv$/i, ".xlsx").endsWith(".xlsx")
    ? filename.replace(/\.csv$/i, ".xlsx")
    : `${filename}.xlsx`;
  const bytes = buildXlsxBytes(rows, opts);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = xlsxName;
  a.click();
  URL.revokeObjectURL(url);
}
