import {
  Banknote,
  Building2,
  CalendarClock,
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
    ],
  },
];

export const allNavItems = navGroups.flatMap((g) => g.items);
