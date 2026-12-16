"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  companies,
  initialBanks,
  initialCodes,
  initialCostCentres,
  initialDepartments,
  initialEmployees,
  initialGrades,
  type Bank,
  type Code,
  type Company,
  type Employee,
  type Simple,
} from "./demo-data";

export type Period = { year: number; month: number }; // month 0-11
export type Loan = { id: string; companyId: string; empId: string; code: string; amount: number; instalments: number; recovered: number; start: string };
export type NoPay = { id: string; companyId: string; empId: string; days: number; periodKey: string };
export type Increment = { id: string; companyId: string; empId: string; oldBasic: number; newBasic: number; effective: string };
export type StepId = "postings" | "process" | "reports" | "monthend";
export type PeriodState = { done: StepId[]; closed: boolean };

export const periodKey = (p: Period) => `${p.year}-${String(p.month + 1).padStart(2, "0")}`;

type Store = {
  ready: boolean;
  user: string | null;
  signIn: (user: string) => void;
  signOut: () => void;
  company: Company;
  setCompanyId: (id: string) => void;
  period: Period;
  setPeriod: (p: Period) => void;

  employees: Employee[]; // all companies
  companyEmployees: Employee[]; // current company
  saveEmployee: (e: Employee) => void;
  nextEmpNo: () => string;

  banks: Bank[];
  setBanks: (b: Bank[]) => void;
  codes: Code[];
  setCodes: (c: Code[]) => void;
  departments: Simple[];
  setDepartments: (d: Simple[]) => void;
  grades: Simple[];
  setGrades: (d: Simple[]) => void;
  costCentres: Simple[];
  setCostCentres: (d: Simple[]) => void;
  payslipOrder: string[];
  setPayslipOrder: (o: string[]) => void;
  updateCompany: (c: Company) => void;

  /** saved earnings/deductions postings: key = companyId|periodKey|code -> empId -> amount */
  postings: Record<string, Record<string, number>>;
  savePosting: (code: string, values: Record<string, number>) => void;
  loans: Loan[];
  addLoan: (l: Omit<Loan, "id" | "companyId">) => void;
  nopay: NoPay[];
  addNoPay: (n: Omit<NoPay, "id" | "companyId" | "periodKey">) => void;
  increments: Increment[];
  addIncrement: (i: Omit<Increment, "id" | "companyId">) => void;

  periodState: PeriodState;
  completeStep: (s: StepId) => void;

  favourites: string[];
  toggleFavourite: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useStore outside StoreProvider");
  return c;
}

const defaultPeriod: Period = { year: 2026, month: 11 };
const defaultPayslipOrder = ["Basic salary", "Cost of living allowance", "Special allowance", "Travelling allowance", "Overtime", "Salary advance", "Welfare society", "Loan recovery"];

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [companyId, setCompanyIdState] = useState(companies[0].id);
  const [period, setPeriodState] = useState<Period>(defaultPeriod);
  const [companyList, setCompanyList] = useState<Company[]>(companies);
  const [employees, setEmployees] = useState<Employee[]>(initialEmployees);
  const [banks, setBanks] = useState<Bank[]>(initialBanks);
  const [codes, setCodes] = useState<Code[]>(initialCodes);
  const [departments, setDepartments] = useState<Simple[]>(initialDepartments);
  const [grades, setGrades] = useState<Simple[]>(initialGrades);
  const [costCentres, setCostCentres] = useState<Simple[]>(initialCostCentres);
  const [payslipOrder, setPayslipOrder] = useState<string[]>(defaultPayslipOrder);
  const [postings, setPostings] = useState<Record<string, Record<string, number>>>({});
  const [loans, setLoans] = useState<Loan[]>([]);
  const [nopay, setNopay] = useState<NoPay[]>([]);
  const [increments, setIncrements] = useState<Increment[]>([]);
  const [periodStates, setPeriodStates] = useState<Record<string, PeriodState>>({});
  const [favourites, setFavourites] = useState<string[]>(["payroll-register", "pay-slips"]);

  // restore the (demo) session after hydration
  /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from browser storage */
  useEffect(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem("onit-session") ?? "null");
      if (s?.user) setUser(s.user);
      if (s?.companyId && companies.some((c) => c.id === s.companyId)) setCompanyIdState(s.companyId);
      if (s?.period) setPeriodState(s.period);
      const f = JSON.parse(localStorage.getItem("onit-favourites") ?? "null");
      if (Array.isArray(f)) setFavourites(f);
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  const persist = useCallback((patch: object) => {
    try {
      const cur = JSON.parse(sessionStorage.getItem("onit-session") ?? "{}");
      sessionStorage.setItem("onit-session", JSON.stringify({ ...cur, ...patch }));
    } catch {
      /* ignore */
    }
  }, []);

  const company = companyList.find((c) => c.id === companyId) ?? companyList[0];
  const pKey = periodKey(period);
  const stateKey = `${company.id}|${pKey}`;
  const periodState = useMemo<PeriodState>(() => periodStates[stateKey] ?? { done: [], closed: false }, [periodStates, stateKey]);

  const value = useMemo<Store>(
    () => ({
      ready,
      user,
      signIn: (u) => {
        setUser(u);
        persist({ user: u });
      },
      signOut: () => {
        setUser(null);
        sessionStorage.removeItem("onit-session");
      },
      company,
      setCompanyId: (id) => {
        setCompanyIdState(id);
        persist({ companyId: id });
      },
      period,
      setPeriod: (p) => {
        setPeriodState(p);
        persist({ period: p });
      },
      employees,
      companyEmployees: employees.filter((e) => e.companyId === company.id),
      saveEmployee: (e) =>
        setEmployees((l) => (l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [...l, e])),
      nextEmpNo: () => {
        const nums = employees.filter((e) => e.companyId === company.id).map((e) => Number(e.empNo) || 0);
        return String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, "0");
      },
      banks,
      setBanks,
      codes,
      setCodes,
      departments,
      setDepartments,
      grades,
      setGrades,
      costCentres,
      setCostCentres,
      payslipOrder,
      setPayslipOrder,
      updateCompany: (c) => setCompanyList((l) => l.map((x) => (x.id === c.id ? c : x))),
      postings,
      savePosting: (code, values) => setPostings((p) => ({ ...p, [`${company.id}|${pKey}|${code}`]: values })),
      loans: loans.filter((l) => l.companyId === company.id),
      addLoan: (l) => setLoans((x) => [...x, { ...l, id: `l${Date.now()}`, companyId: company.id }]),
      nopay: nopay.filter((n) => n.companyId === company.id && n.periodKey === pKey),
      addNoPay: (n) => setNopay((x) => [...x, { ...n, id: `n${Date.now()}`, companyId: company.id, periodKey: pKey }]),
      increments: increments.filter((i) => i.companyId === company.id),
      addIncrement: (i) => setIncrements((x) => [...x, { ...i, id: `i${Date.now()}`, companyId: company.id }]),
      periodState,
      completeStep: (s) =>
        setPeriodStates((m) => {
          const cur = m[stateKey] ?? { done: [], closed: false };
          return { ...m, [stateKey]: { done: cur.done.includes(s) ? cur.done : [...cur.done, s], closed: s === "monthend" ? true : cur.closed } };
        }),
      favourites,
      toggleFavourite: (id) =>
        setFavourites((f) => {
          const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
          try {
            localStorage.setItem("onit-favourites", JSON.stringify(n));
          } catch {
            /* ignore */
          }
          return n;
        }),
    }),
    [ready, user, company, period, employees, banks, codes, departments, grades, costCentres, payslipOrder, postings, loans, nopay, increments, periodState, favourites, persist, pKey, stateKey],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
