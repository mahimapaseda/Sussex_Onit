import {
  Banknote,
  Building2,
  CalendarClock,
  CalendarOff,
  Clock,
  Database,
  HandCoins,
  LogOut,
  Scale,
  ShieldCheck,
  UserRound,
  FileBarChart,
  Landmark,
  LayoutDashboard,
  ListOrdered,
  Network,
  Tags,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { label: string; href: string; icon: LucideIcon; keywords?: string };
export type NavGroup = { label: string; items: NavItem[] };

export const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", href: "/", icon: LayoutDashboard, keywords: "home period checklist month end" }],
  },
  {
    label: "People",
    items: [
      { label: "Employees", href: "/employees", icon: Users, keywords: "staff list search" },
      { label: "Add employee", href: "/employees/new", icon: UserPlus, keywords: "new wizard setup" },
    ],
  },
  {
    label: "Payroll",
    items: [{ label: "Postings", href: "/postings", icon: Wallet, keywords: "earnings deductions overtime nopay loans increments" }],
  },
  {
    label: "Reports",
    items: [{ label: "Reports", href: "/reports", icon: FileBarChart, keywords: "payslip register epf etf paye bank" }],
  },
  {
    label: "Setup",
    items: [
      { label: "Company", href: "/setup/company", icon: Building2, keywords: "registration epf etf number" },
      { label: "Earnings and deductions", href: "/setup/codes", icon: Tags, keywords: "master codes allowance" },
      { label: "Banks", href: "/setup/banks", icon: Landmark, keywords: "branch" },
      { label: "Departments", href: "/setup/departments", icon: Network, keywords: "master codes" },
      { label: "Grades", href: "/setup/grades", icon: Banknote, keywords: "entitlement" },
      { label: "Cost centres", href: "/setup/cost-centres", icon: CalendarClock, keywords: "cost centers" },
      { label: "Payslip order", href: "/setup/payslip-order", icon: ListOrdered, keywords: "print sequence" },
      { label: "Tax & statutory rules", href: "/setup/statutory", icon: Scale, keywords: "apit paye slabs epf etf relief" },
      { label: "Users & passwords", href: "/setup/users", icon: ShieldCheck, keywords: "security login accounts password" },
      { label: "Database & audit log", href: "/setup/system", icon: Database, keywords: "backup sqlite audit import" },
    ],
  },
];

export const allNavItems = navGroups.flatMap((g) => g.items);

/* ------------------------------------------------------------------------- *
 * Same arrangement as the old ONIT PMS window: a menu bar
 * (Setup, Postings, Process, Reports, View/Edit, Tools, Help) and a
 * "Shortcuts" strip (Company, Employee, Loans, Nopay, Overtime, Reports, Exit).
 * ------------------------------------------------------------------------- */

export type MenuEntry =
  | { label: string; href: string; hint?: string }
  | { label: string; action: "palette" | "help" | "updates"; hint?: string };
export type MenuDef = { label: string; entries: MenuEntry[] };

export const menus: MenuDef[] = [
  {
    label: "Setup",
    entries: [
      { label: "Company", href: "/setup/company" },
      { label: "Earnings and deductions", href: "/setup/codes" },
      { label: "Banks", href: "/setup/banks" },
      { label: "Departments", href: "/setup/departments" },
      { label: "Grades", href: "/setup/grades" },
      { label: "Cost centres", href: "/setup/cost-centres" },
      { label: "Payslip order", href: "/setup/payslip-order" },
      { label: "Tax & statutory rules", href: "/setup/statutory" },
    ],
  },
  {
    label: "Postings",
    entries: [
      { label: "Earnings and deductions", href: "/postings?tab=earnings" },
      { label: "Overtime", href: "/postings?tab=overtime" },
      { label: "No pay", href: "/postings?tab=nopay" },
      { label: "Loans", href: "/postings?tab=loans" },
      { label: "Increments", href: "/postings?tab=increments" },
    ],
  },
  {
    label: "Process",
    entries: [{ label: "Month checklist (process and month end)", href: "/" }],
  },
  {
    label: "Reports",
    entries: [
      { label: "All reports", href: "/reports" },
      { label: "Payroll Register", href: "/reports/payroll-register" },
      { label: "Pay Slips", href: "/reports/pay-slips" },
      { label: "Bank Salary Listing", href: "/reports/bank-salary-listing" },
      { label: "EPF Monthly Report", href: "/reports/epf-monthly" },
      { label: "ETF Monthly Report", href: "/reports/etf-monthly" },
    ],
  },
  {
    label: "View / Edit",
    entries: [
      { label: "Employees", href: "/employees" },
      { label: "Add employee", href: "/employees/new" },
    ],
  },
  {
    label: "Tools",
    entries: [
      { label: "Manage users & passwords", href: "/setup/users" },
      { label: "Database backup & audit log", href: "/setup/system" },
      { label: "Check for updates", action: "updates" },
      { label: "Tax & statutory rules", href: "/setup/statutory" },
      { label: "Search everything", action: "palette", hint: "Ctrl K" },
    ],
  },
  {
    label: "Help",
    entries: [
      { label: "Check for updates", action: "updates" },
      { label: "Help and shortcuts", action: "help", hint: "?" },
    ],
  },
];

export type Shortcut = { label: string; href?: string; icon: LucideIcon; exit?: boolean };

export const shortcuts: Shortcut[] = [
  { label: "Company", href: "/setup/company", icon: Building2 },
  { label: "Employee", href: "/employees", icon: UserRound },
  { label: "Loans", href: "/postings?tab=loans", icon: HandCoins },
  { label: "Nopay", href: "/postings?tab=nopay", icon: CalendarOff },
  { label: "Overtime", href: "/postings?tab=overtime", icon: Clock },
  { label: "Reports", href: "/reports", icon: FileBarChart },
  { label: "Exit", icon: LogOut, exit: true },
];
