"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { navGroups, shortcuts } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CircleHelp, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { CommandPalette } from "./command-palette";
import { CompanySwitcher } from "./company-switcher";
import { MenuBar } from "./menu-bar";
import { PeriodPicker } from "./period-picker";
import { ThemeToggle } from "./theme-toggle";

async function runDesktopUpdateCheck(
  toast: (msg: string, kind?: "success" | "error" | "info") => void,
  router: ReturnType<typeof useRouter>,
) {
  const updater = typeof window !== "undefined" ? window.sussexPms?.updater : undefined;
  if (!updater) {
    toast("Open Setup → Database & audit log to manage updates on this install.", "error");
    router.push("/setup/system");
    return;
  }
  try {
    toast("Checking for updates…");
    const result = await updater.check();
    if (!result.updateAvailable) {
      toast(`You're up to date (${result.currentVersion}).`);
      return;
    }
    toast(`Update ${result.latestVersion} found — downloading…`);
    const off = updater.onProgress((p) => {
      /* progress shown via toasts sparingly */
      if (p.percent === 25 || p.percent === 50 || p.percent === 75 || p.percent === 100) {
        toast(`Downloading ${result.latestVersion}: ${p.percent}%`);
      }
    });
    try {
      await updater.download();
    } finally {
      off();
    }
    toast(`Installing ${result.latestVersion}… app will close.`);
    await updater.install();
  } catch (err) {
    toast(err instanceof Error ? err.message : "Could not check for updates.", "error");
  }
}

function isActive(href: string, path: string) {
  if (href === "/") return path === "/";
  if (href === "/employees") return path === "/employees" || (path.startsWith("/employees/") && path !== "/employees/new");
  return path === href || path.startsWith(href + "/");
}

/** Shortcut is "current" when its page (and, for postings, its tab) is open. */
function shortcutActive(href: string, path: string, tab: string | null) {
  const [p, q] = href.split("?");
  if (p === "/postings") return path === "/postings" && (q ? q === `tab=${tab ?? "earnings"}` : true);
  return isActive(p, path);
}

function ShortcutItems({ layout, onExit }: { layout: "rail" | "strip"; onExit: () => void }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  return (
    <ul className={cn(layout === "rail" ? "flex flex-col gap-1" : "flex gap-1")}>
      {shortcuts.map((s) => {
        const active = s.href ? shortcutActive(s.href, path, tab) : false;
        const inner = (
          <>
            <s.icon aria-hidden className="size-7 shrink-0" strokeWidth={1.75} />
            <span className="text-xs font-bold">{s.label}</span>
          </>
        );
        const cls = cn(
          "flex flex-col items-center gap-1 rounded px-2 py-2.5 text-center hover:bg-brand-soft hover:text-brand-soft-fg",
          layout === "rail" ? "w-full" : "min-w-[4.5rem]",
          active ? "bg-brand-soft text-brand-soft-fg" : "text-brand",
        );
        return (
          <li key={s.label}>
            {s.href ? (
              <Link href={s.href} aria-current={active ? "page" : undefined} className={cls}>
                {inner}
              </Link>
            ) : (
              <button type="button" onClick={onExit} className={cn(cls, "w-full")}>
                {inner}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user, signOut, periodState } = useStore();
  const path = usePathname();
  const router = useRouter();
  const toast = useToast();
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

  function exit() {
    signOut();
    router.replace("/login");
  }

  // full navigation for small screens (the menu bar needs room)
  const drawerNav = (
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

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only z-50 rounded bg-brand px-3 py-2 text-brand-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to main content
      </a>

      {/* mobile drawer */}
      {drawer && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-side shadow-xl" aria-label="Navigation drawer">
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
              <span className="font-semibold text-side-fg">Sussex PMS</span>
              <Button variant="ghost" onClick={() => setDrawer(false)} aria-label="Close menu" className="px-2.5 text-side-fg hover:bg-white/10">
                <X aria-hidden className="size-5" />
              </Button>
            </div>
            {drawerNav}
          </aside>
        </div>
      )}

      <header className="no-print z-30 border-b border-line bg-surface md:sticky md:top-0">
        {/* row 1: menu bar */}
        <div className="flex items-center gap-2 border-b border-line px-2 py-1 sm:px-3">
          <Button variant="ghost" className="px-2.5 lg:hidden" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu aria-hidden className="size-5" />
          </Button>
          <Link href="/" className="rounded px-2 text-sm font-bold text-brand">
            Sussex PMS
          </Link>
          <div className="hidden lg:block">
            <MenuBar
              onAction={(a) => {
                if (a === "palette") setPalette(true);
                else if (a === "updates") void runDesktopUpdateCheck(toast, router);
                else setHelp(true);
              }}
            />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" onClick={() => setPalette(true)} className="gap-2" aria-label="Search (Ctrl+K)">
              <Search aria-hidden className="size-4" />
              <kbd className="hidden rounded border border-line px-1.5 text-xs text-muted md:inline">Ctrl K</kbd>
            </Button>
            <Button variant="ghost" className="px-2.5" onClick={() => setHelp(true)} aria-label="Help and shortcuts">
              <CircleHelp aria-hidden className="size-5" />
            </Button>
            <ThemeToggle />
            <span className="hidden px-2 text-sm text-muted md:inline">User: {user}</span>
          </div>
        </div>

        {/* row 2: company and month, as in the old window */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5 sm:px-4 sm:py-2">
          <span className="hidden text-sm font-bold text-brand sm:inline" aria-hidden>
            Company
          </span>
          <div className="min-w-0 basis-full sm:basis-auto">
            <CompanySwitcher />
          </div>
          <span className="hidden text-sm font-bold text-brand sm:ml-2 sm:inline" aria-hidden>
            Month &amp; Year
          </span>
          <PeriodPicker />
          {periodState.closed && <Badge tone="warn">Period closed</Badge>}
        </div>
      </header>

      <div className="flex flex-1">
        {/* shortcuts rail, like the old window */}
        <nav aria-label="Shortcuts" className="no-print hidden w-24 shrink-0 border-r border-line bg-surface-2 lg:block">
          <div className="sticky top-28 p-2">
            <p className="mb-2 rounded border border-line bg-surface py-1 text-center text-xs font-bold">Shortcuts</p>
            <Suspense fallback={null}>
              <ShortcutItems layout="rail" onExit={exit} />
            </Suspense>
          </div>
        </nav>

        <div className="min-w-0 flex-1">
          {/* same shortcuts as a strip on small screens */}
          <nav aria-label="Shortcuts (small screens)" className="no-print overflow-x-auto border-b border-line bg-surface-2 p-1.5 lg:hidden">
            <Suspense fallback={null}>
              <ShortcutItems layout="strip" onExit={exit} />
            </Suspense>
          </nav>
          <main id="main" tabIndex={-1} className="w-full px-4 py-5 sm:px-6">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <Dialog open={help} onClose={() => setHelp(false)} title="Help and shortcuts" footer={<Button variant="primary" onClick={() => setHelp(false)}>Close</Button>}>
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-4"><dt>Search everything</dt><dd><kbd className="rounded border border-line px-1.5">Ctrl</kbd> + <kbd className="rounded border border-line px-1.5">K</kbd></dd></div>
          <div className="flex justify-between gap-4"><dt>This help</dt><dd><kbd className="rounded border border-line px-1.5">?</kbd></dd></div>
          <div className="flex justify-between gap-4"><dt>Close a dialog or menu</dt><dd><kbd className="rounded border border-line px-1.5">Esc</kbd></dd></div>
          <div className="flex justify-between gap-4"><dt>Move between menus</dt><dd><kbd className="rounded border border-line px-1.5">Left</kbd> <kbd className="rounded border border-line px-1.5">Right</kbd></dd></div>
        </dl>
        <p className="mt-4 text-sm text-muted">
          Software updates: use <strong>Help → Check for updates</strong> or <strong>Tools → Check for updates</strong>, or open{" "}
          <Link href="/setup/system" className="text-brand underline" onClick={() => setHelp(false)}>
            Setup → Database &amp; audit log
          </Link>
          .
        </p>
        <p className="mt-3 text-sm text-muted">
          The menus and the Shortcuts strip are arranged like the old ONIT PMS window. All data, postings, and statutory rules are saved to the local SQLite payroll database.
        </p>
      </Dialog>
    </div>
  );
}
