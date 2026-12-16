"use client";

import { navGroups } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/misc";
import { CircleHelp, LogOut, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CommandPalette } from "./command-palette";
import { CompanySwitcher } from "./company-switcher";
import { PeriodPicker } from "./period-picker";
import { ThemeToggle } from "./theme-toggle";

function isActive(href: string, path: string) {
  if (href === "/") return path === "/";
  if (href === "/employees") return path === "/employees" || (path.startsWith("/employees/") && path !== "/employees/new");
  return path === href || path.startsWith(href + "/");
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user, signOut, periodState } = useStore();
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);

  // demo auth guard
  useEffect(() => {
    if (ready && !user) router.replace("/login");
  }, [ready, user, router]);

  // close the mobile drawer after navigating
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
  }, [path]);

  // global shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      }
      if (e.key === "?" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) {
        setHelp(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted" role="status">
        Loading...
      </div>
    );
  }

  const nav = (
    <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {navGroups.map((g) => (
        <div key={g.label}>
          <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wide text-side-muted">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((it) => {
              const active = isActive(it.href, path);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-side-active text-white" : "text-side-fg hover:bg-white/10",
                    )}
                  >
                    <it.icon aria-hidden className="size-4.5 shrink-0" />
                    {it.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
      <span aria-hidden className="flex size-9 items-center justify-center rounded bg-white text-sm font-bold text-[#0f6b5c]">
        ON
      </span>
      <div className="leading-tight">
        <p className="text-sm font-semibold text-side-fg">ONIT PMS</p>
        <p className="text-xs text-side-muted">Payroll</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only z-50 rounded bg-brand px-3 py-2 text-brand-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to main content
      </a>

      {/* desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-side lg:flex">
        {brand}
        {nav}
        <div className="border-t border-white/10 p-3 text-xs text-side-muted">Prototype - demo data only</div>
      </aside>

      {/* mobile drawer */}
      {drawer && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-side shadow-xl" aria-label="Navigation drawer">
            <div className="flex items-center justify-between pr-2">
              {brand}
              <Button variant="ghost" onClick={() => setDrawer(false)} aria-label="Close menu" className="px-2.5 text-side-fg hover:bg-white/10">
                <X aria-hidden className="size-5" />
              </Button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2.5 sm:px-6">
          <Button variant="ghost" className="px-2.5 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu aria-hidden className="size-5" />
          </Button>
          <CompanySwitcher />
          <PeriodPicker />
          {periodState.closed && <Badge tone="warn">Period closed</Badge>}
          <div className="ml-auto flex items-center gap-1">
            <Button variant="secondary" onClick={() => setPalette(true)} className="gap-2" aria-label="Search (Ctrl+K)">
              <Search aria-hidden className="size-4" />
              <span className="hidden md:inline">Search</span>
              <kbd className="hidden rounded border border-line px-1.5 text-xs text-muted md:inline">Ctrl K</kbd>
            </Button>
            <Button variant="ghost" className="px-2.5" onClick={() => setHelp(true)} aria-label="Help and shortcuts">
              <CircleHelp aria-hidden className="size-5" />
            </Button>
            <ThemeToggle />
            <Button
              variant="ghost"
              onClick={() => {
                signOut();
                router.replace("/login");
              }}
              className="gap-2"
              aria-label={`Sign out ${user}`}
            >
              <LogOut aria-hidden className="size-4" />
              <span className="hidden lg:inline">{user}</span>
            </Button>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          {children}
        </main>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <Dialog open={help} onClose={() => setHelp(false)} title="Help and shortcuts" footer={<Button variant="primary" onClick={() => setHelp(false)}>Close</Button>}>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-4"><dt>Search everything</dt><dd><kbd className="rounded border border-line px-1.5">Ctrl</kbd> + <kbd className="rounded border border-line px-1.5">K</kbd></dd></div>
          <div className="flex justify-between gap-4"><dt>This help</dt><dd><kbd className="rounded border border-line px-1.5">?</kbd></dd></div>
          <div className="flex justify-between gap-4"><dt>Close a dialog</dt><dd><kbd className="rounded border border-line px-1.5">Esc</kbd></dd></div>
          <div className="flex justify-between gap-4"><dt>Move between tabs</dt><dd><kbd className="rounded border border-line px-1.5">Left</kbd> <kbd className="rounded border border-line px-1.5">Right</kbd></dd></div>
        </dl>
        <p className="mt-4 text-sm text-muted">
          This is a design prototype. All people, salaries and bank accounts are invented, and nothing is saved when you reload the page.
        </p>
      </Dialog>
    </div>
  );
}
