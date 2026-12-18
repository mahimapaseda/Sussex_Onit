"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  companies as fallbackCompanies,
  initialBanks,
  initialCodes,
  initialCostCentres,
  initialDepartments,
  initialEmployees,
  initialGrades,
} from "./demo-data";
import { calculateEmployeePayslip, FALLBACK_STATUTORY_CONFIG, pickStatutoryConfig } from "./payroll-engine";
import type {
  AuditLogEntry,
  Bank,
  BootstrapPayload,
  Code,
  Company,
  Employee,
  Increment,
  Loan,
  ManagedUser,
  NoPay,
  PayslipCalc,
  Period,
  PeriodState,
  Simple,
  StatutoryConfig,
  StepId,
} from "./types";

export type { Period, Loan, NoPay, Increment, StepId, PeriodState };

export const periodKey = (p: Period) => `${p.year}-${String(p.month + 1).padStart(2, "0")}`;

type Store = {
  ready: boolean;
  user: string | null;
  signIn: (user: string, password?: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  companies: Company[];
  company: Company;
  setCompanyId: (id: string) => void;
  period: Period;
  setPeriod: (p: Period) => void;

  employees: Employee[];
  companyEmployees: Employee[];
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

  statutoryConfigs: StatutoryConfig[];
  activeStatutoryConfig: StatutoryConfig;
  saveStatutoryConfig: (sc: StatutoryConfig) => Promise<void>;

  /** saved earnings/deductions postings: key = companyId|periodKey|code -> empId -> amount */
  postings: Record<string, Record<string, number>>;
  savePosting: (code: string, values: Record<string, number>) => void;
  /** saved overtime hours: key = companyId|periodKey -> empId -> { n, d } */
  overtime: Record<string, Record<string, { n: number; d: number }>>;
  saveOvertime: (hours: Record<string, { n: number; d: number }>) => void;
  loans: Loan[];
  addLoan: (l: Omit<Loan, "id" | "companyId">) => void;
  nopay: NoPay[];
  addNoPay: (n: Omit<NoPay, "id" | "companyId" | "periodKey">) => void;
  increments: Increment[];
  addIncrement: (i: Omit<Increment, "id" | "companyId">) => void;
  applyIncrements: () => Promise<number>;

  periodState: PeriodState;
  completeStep: (s: StepId) => void;
  reopenPeriod: () => Promise<void>;

  calcEmployeePay: (e: Employee, customPeriodKey?: string) => PayslipCalc;
  loadPeriodHistory: (companyId: string, periodKey: string) => Promise<void>;
  processedPayslips: Record<string, Record<string, PayslipCalc>>;

  managedUsers: ManagedUser[];
  createUser: (username: string, password: string, role: ManagedUser["role"]) => Promise<{ ok: boolean; error?: string }>;
  resetUserPassword: (userId: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  toggleUserActive: (userId: string, active: boolean) => Promise<{ ok: boolean; error?: string }>;

  auditLogs: AuditLogEntry[];
  triggerBackup: () => Promise<{ filename: string; sizeBytes: number } | null>;
  refresh: () => Promise<void>;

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
const defaultPayslipOrder = [
  "Basic salary",
  "Cost of living allowance",
  "Special allowance",
  "Travelling allowance",
  "Overtime",
  "Salary advance",
  "Welfare society",
  "Loan recovery",
];

async function postCommand(payload: Record<string, unknown>) {
  const res = await fetch("/api/payroll", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({ ok: false }));
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [companyId, setCompanyIdState] = useState(fallbackCompanies[0].id);
  const [period, setPeriodState] = useState<Period>(defaultPeriod);
  const [companyList, setCompanyList] = useState<Company[]>(fallbackCompanies);
  const [employees, setEmployees] = useState<Employee[]>(initialEmployees);
  const [banks, setBanksState] = useState<Bank[]>(initialBanks);
  const [codes, setCodesState] = useState<Code[]>(initialCodes);
  const [departments, setDepartmentsState] = useState<Simple[]>(initialDepartments);
  const [grades, setGradesState] = useState<Simple[]>(initialGrades);
  const [costCentres, setCostCentresState] = useState<Simple[]>(initialCostCentres);
  const [payslipOrder, setPayslipOrderState] = useState<string[]>(defaultPayslipOrder);
  const [statutoryConfigs, setStatutoryConfigs] = useState<StatutoryConfig[]>([FALLBACK_STATUTORY_CONFIG]);
  const [postings, setPostings] = useState<Record<string, Record<string, number>>>({});
  const [overtime, setOvertime] = useState<Record<string, Record<string, { n: number; d: number }>>>({});
  const [loans, setLoans] = useState<Loan[]>([]);
  const [nopay, setNopay] = useState<NoPay[]>([]);
  const [increments, setIncrements] = useState<Increment[]>([]);
  const [periodStates, setPeriodStates] = useState<Record<string, PeriodState>>({});
  const [processedPayslips, setProcessedPayslips] = useState<Record<string, Record<string, PayslipCalc>>>({});
  const [historyLoaded, setHistoryLoaded] = useState<Record<string, true>>({});
  const [managedUsers, setManagedUsers] = useState<ManagedUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [favourites, setFavourites] = useState<string[]>(["payroll-register", "pay-slips"]);

  const applyBootstrap = useCallback((data: BootstrapPayload) => {
    if (data.companies?.length) setCompanyList(data.companies);
    if (data.employees) setEmployees(data.employees);
    if (data.banks?.length) setBanksState(data.banks);
    if (data.codes?.length) setCodesState(data.codes);
    if (data.departments) setDepartmentsState(data.departments);
    if (data.grades) setGradesState(data.grades);
    if (data.costCentres) setCostCentresState(data.costCentres);
    if (data.payslipOrder?.length) setPayslipOrderState(data.payslipOrder);
    if (data.statutoryConfigs?.length) setStatutoryConfigs(data.statutoryConfigs);
    if (data.postings) setPostings(data.postings);
    if (data.overtime) setOvertime(data.overtime);
    if (data.loans) setLoans(data.loans);
    if (data.nopay) {
      setNopay((prev) => {
        const byId = new Map(prev.map((n) => [n.id, n]));
        for (const n of data.nopay!) byId.set(n.id, n);
        return [...byId.values()];
      });
    }
    if (data.increments) setIncrements(data.increments);
    if (data.periodStates) setPeriodStates(data.periodStates);
    // Merge bootstrap slips into any already-loaded pre-2024 history (do not wipe).
    if (data.processedPayslips) {
      setProcessedPayslips((prev) => {
        const next = { ...prev };
        for (const [key, slips] of Object.entries(data.processedPayslips!)) {
          next[key] = { ...(prev[key] ?? {}), ...slips };
        }
        return next;
      });
    }
    if (data.managedUsers) setManagedUsers(data.managedUsers);
    if (data.auditLogs) setAuditLogs(data.auditLogs);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as BootstrapPayload;
      if (data.user?.username) {
        setUser(data.user.username);
        applyBootstrap(data);
      } else {
        setUser(null);
      }
    } catch {
      /* ignore */
    }
  }, [applyBootstrap]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const s = JSON.parse(sessionStorage.getItem("onit-session") ?? "null");
        if (s?.companyId) setCompanyIdState(s.companyId);
        if (s?.period) setPeriodState(s.period);
        const f = JSON.parse(localStorage.getItem("onit-favourites") ?? "null");
        if (Array.isArray(f)) setFavourites(f);

        const res = await fetch("/api/bootstrap", { cache: "no-store" });
        if (res.ok && active) {
          const data = (await res.json()) as BootstrapPayload;
          if (data.user?.username) {
            setUser(data.user.username);
            applyBootstrap(data);
            if (s?.companyId && data.companies?.some((c) => c.id === s.companyId)) {
              setCompanyIdState(s.companyId);
            }
          } else {
            setUser(null);
          }
        }
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [applyBootstrap]);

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
  const periodState = useMemo<PeriodState>(
    () => periodStates[stateKey] ?? { done: [], closed: false },
    [periodStates, stateKey],
  );
  const activeStatutoryConfig = useMemo(
    () => pickStatutoryConfig(statutoryConfigs, pKey),
    [statutoryConfigs, pKey],
  );

  const calcEmployeePay = useCallback(
    (emp: Employee, customPeriodKey?: string): PayslipCalc => {
      const targetPeriod = customPeriodKey ?? pKey;
      const targetKey = `${emp.companyId}|${targetPeriod}`;
      // Prefer ReadyPay/stored slips whenever present (closed or not).
      const stored = processedPayslips[targetKey]?.[emp.id];
      if (stored) return stored;
      const empComp = companyList.find((c) => c.id === emp.companyId) ?? company;
      const cfg = pickStatutoryConfig(statutoryConfigs, targetPeriod);
      const codePostings: Record<string, Record<string, number>> = {};
      for (const c of codes) {
        const p = postings[`${emp.companyId}|${targetPeriod}|${c.code}`];
        if (p) codePostings[c.code] = p;
      }
      const otHours = overtime[targetKey]?.[emp.id];
      const nopayEntries = nopay.filter((n) => n.companyId === emp.companyId && n.periodKey === targetPeriod);
      const compLoans = loans.filter((l) => l.companyId === emp.companyId);

      return calculateEmployeePayslip(emp, {
        company: empComp,
        periodKey: targetPeriod,
        config: cfg,
        codes,
        codePostings,
        overtimeHours: otHours,
        nopayEntries,
        loans: compLoans,
      });
    },
    [pKey, processedPayslips, companyList, company, statutoryConfigs, codes, postings, overtime, nopay, loans],
  );

  const value = useMemo<Store>(
    () => ({
      ready,
      user,
      signIn: async (u, pw = "") => {
        try {
          const res = await fetch("/api/auth", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "login", username: u, password: pw }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            user?: { username: string };
          };
          if (!res.ok || !data.ok || !data.user?.username) {
            return { ok: false, error: data.error ?? "Invalid user name or password." };
          }
          setUser(data.user.username);
          await refresh();
          return { ok: true };
        } catch {
          return { ok: false, error: "Could not reach authentication service." };
        }
      },
      signOut: async () => {
        setUser(null);
        sessionStorage.removeItem("onit-session");
        await fetch("/api/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "logout" }),
        }).catch(() => null);
      },
      companies: companyList,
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
      saveEmployee: (e) => {
        setEmployees((l) => (l.some((x) => x.id === e.id) ? l.map((x) => (x.id === e.id ? e : x)) : [...l, e]));
        void postCommand({ action: "save_employee", employee: e });
      },
      nextEmpNo: () => {
        const nums = employees.filter((e) => e.companyId === company.id).map((e) => Number(e.empNo) || 0);
        return String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, "0");
      },
      banks,
      setBanks: (rows) => {
        setBanksState(rows);
        void postCommand({ action: "set_banks", rows });
      },
      codes,
      setCodes: (rows) => {
        setCodesState(rows);
        void postCommand({ action: "set_codes", rows });
      },
      departments,
      setDepartments: (rows) => {
        setDepartmentsState(rows);
        void postCommand({ action: "set_master", kind: "department", rows });
      },
      grades,
      setGrades: (rows) => {
        setGradesState(rows);
        void postCommand({ action: "set_master", kind: "grade", rows });
      },
      costCentres,
      setCostCentres: (rows) => {
        setCostCentresState(rows);
        void postCommand({ action: "set_master", kind: "cost_centre", rows });
      },
      payslipOrder,
      setPayslipOrder: (order) => {
        setPayslipOrderState(order);
        void postCommand({ action: "set_payslip_order", order, companyId: company.id });
      },
      updateCompany: (c) => {
        setCompanyList((l) => l.map((x) => (x.id === c.id ? c : x)));
        void postCommand({ action: "update_company", company: c });
      },
      statutoryConfigs,
      activeStatutoryConfig,
      saveStatutoryConfig: async (config) => {
        setStatutoryConfigs((list) =>
          list.some((x) => x.id === config.id) ? list.map((x) => (x.id === config.id ? config : x)) : [config, ...list],
        );
        await postCommand({ action: "save_statutory_config", config });
        await refresh();
      },
      postings,
      savePosting: (code, values) => {
        setPostings((p) => ({ ...p, [`${company.id}|${pKey}|${code}`]: values }));
        void postCommand({ action: "save_posting", companyId: company.id, periodKey: pKey, code, values });
      },
      overtime,
      saveOvertime: (hours) => {
        setOvertime((o) => ({ ...o, [`${company.id}|${pKey}`]: hours }));
        void postCommand({ action: "save_overtime", companyId: company.id, periodKey: pKey, hours });
      },
      loans: loans.filter((l) => l.companyId === company.id),
      addLoan: (l) => {
        const loan: Loan = { ...l, id: `l${Date.now()}`, companyId: company.id };
        setLoans((x) => [loan, ...x]);
        void postCommand({ action: "add_loan", loan });
      },
      // All company no-pay rows (any period). Callers filter by periodKey for reports/history.
      nopay: nopay.filter((n) => n.companyId === company.id),
      addNoPay: (n) => {
        const entry: NoPay = { ...n, id: `n${Date.now()}`, companyId: company.id, periodKey: pKey };
        setNopay((x) => [entry, ...x]);
        void postCommand({ action: "add_nopay", entry });
      },
      increments: increments.filter((i) => i.companyId === company.id),
      addIncrement: (i) => {
        const inc: Increment = { ...i, id: `i${Date.now()}`, companyId: company.id, applied: false };
        setIncrements((x) => [inc, ...x]);
        void postCommand({ action: "add_increment", increment: inc });
      },
      applyIncrements: async () => {
        const res = (await postCommand({ action: "apply_increments", companyId: company.id })) as {
          appliedCount?: number;
        };
        await refresh();
        return Number(res.appliedCount ?? 0);
      },
      periodState,
      completeStep: (s) => {
        setPeriodStates((m) => {
          const cur = m[stateKey] ?? { done: [], closed: false };
          return {
            ...m,
            [stateKey]: {
              done: cur.done.includes(s) ? cur.done : [...cur.done, s],
              closed: s === "monthend" ? true : cur.closed,
            },
          };
        });
        void postCommand({ action: "complete_step", companyId: company.id, periodKey: pKey, step: s }).then(() =>
          refresh(),
        );
      },
      reopenPeriod: async () => {
        await postCommand({ action: "reopen_period", companyId: company.id, periodKey: pKey });
        await refresh();
      },
      calcEmployeePay,
      loadPeriodHistory: async (targetCompId, targetPeriodKey) => {
        const key = `${targetCompId}|${targetPeriodKey}`;
        if (historyLoaded[key] || processedPayslips[key]) {
          if (!historyLoaded[key]) setHistoryLoaded((prev) => ({ ...prev, [key]: true }));
          return;
        }
        try {
          const res = await fetch(
            `/api/history?companyId=${encodeURIComponent(targetCompId)}&periodKey=${encodeURIComponent(targetPeriodKey)}`,
            { cache: "no-store" },
          );
          if (!res.ok) return;
          const data = (await res.json()) as { payslips?: Record<string, PayslipCalc>; nopay?: NoPay[] };
          // Remember empty results so we do not keep refetching.
          setProcessedPayslips((prev) => ({ ...prev, [key]: data.payslips ?? {} }));
          setHistoryLoaded((prev) => ({ ...prev, [key]: true }));
          if (data.nopay && data.nopay.length > 0) {
            setNopay((prev) => {
              const ids = new Set(prev.map((x) => x.id));
              return [...prev, ...data.nopay!.filter((x) => !ids.has(x.id))];
            });
          }
        } catch {
          /* ignore */
        }
      },
      processedPayslips,
      managedUsers,
      createUser: async (username, password, role) => {
        const res = (await postCommand({ action: "create_user", username, password, role })) as {
          ok?: boolean;
          error?: string;
        };
        if (res.ok) await refresh();
        return { ok: Boolean(res.ok), error: res.error };
      },
      resetUserPassword: async (userId, password) => {
        const res = (await postCommand({ action: "reset_user_password", userId, password })) as {
          ok?: boolean;
          error?: string;
        };
        if (res.ok) await refresh();
        return { ok: Boolean(res.ok), error: res.error };
      },
      toggleUserActive: async (userId, active) => {
        const res = (await postCommand({ action: "toggle_user_active", userId, active })) as {
          ok?: boolean;
          error?: string;
        };
        if (res.ok) await refresh();
        return { ok: Boolean(res.ok), error: res.error };
      },
      auditLogs,
      triggerBackup: async () => {
        const res = (await postCommand({ action: "backup_database" })) as {
          ok?: boolean;
          backup?: { filename: string; sizeBytes: number };
        };
        await refresh();
        return res.ok && res.backup ? res.backup : null;
      },
      refresh,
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
    [
      ready,
      user,
      companyList,
      company,
      period,
      employees,
      banks,
      codes,
      departments,
      grades,
      costCentres,
      payslipOrder,
      statutoryConfigs,
      activeStatutoryConfig,
      postings,
      overtime,
      loans,
      nopay,
      increments,
      periodState,
      calcEmployeePay,
      processedPayslips,
      historyLoaded,
      managedUsers,
      auditLogs,
      refresh,
      favourites,
      persist,
      pKey,
      stateKey,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
