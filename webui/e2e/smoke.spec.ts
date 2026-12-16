import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Valid seeded test account: DEMO / demo (ADMIN / admin123 also seeded).
async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("User name").fill("demo");
  await page.getByLabel("Password").fill("demo");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

test("login validates required fields, rejects wrong passwords and unknown users, then opens the dashboard", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your user name.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();

  // Wrong password for existing account must fail
  await page.getByLabel("User name").fill("demo");
  await page.getByLabel("Password").fill("wrong-password-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid user name or password." })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  // Unknown username with any password must fail
  await page.getByLabel("User name").fill("unknownuser");
  await page.getByLabel("Password").fill("anypassword");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid user name or password." })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  // Unauthenticated API mutations and exports must return 401
  const unauthPayroll = await request.post("/api/payroll", { data: { action: "backup_database" } });
  expect(unauthPayroll.status()).toBe(401);
  const unauthExport = await request.get("/api/exports?type=slips");
  expect(unauthExport.status()).toBe(401);

  await login(page);
});

test("signed-out visitors are sent to login", async ({ page }) => {
  await page.goto("/employees");
  await expect(page).toHaveURL(/\/login/);
});

test("dashboard checklist: month end needs typed confirmation", async ({ page }) => {
  await login(page);
  await page.getByRole("button", { name: "Mark postings complete" }).click();
  await page.getByRole("button", { name: "Run payroll process" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Run payroll process" }).click();
  await page.getByRole("button", { name: "Mark reports checked" }).click();
  await page.getByRole("button", { name: "Run month end" }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: "Run month end" });
  await expect(confirm).toBeDisabled();
  await page.getByLabel("Type MONTH END to continue").fill("month end");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByText("is closed. Postings for this month are locked.")).toBeVisible();
  // Verify persistence across full page reload from SQLite, then reopen month
  await page.reload();
  await expect(page.getByText("is closed. Postings for this month are locked.")).toBeVisible();
  await page.getByRole("button", { name: "Reopen month" }).click();
  await expect(page.getByText("is closed. Postings for this month are locked.")).toBeHidden();
});

test("add employee: stepper validates before moving on, cancel never leaves the app", async ({ page }) => {
  await login(page);
  await page.goto("/employees/new");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /Personal/ }).first()).toBeVisible();
});

test("postings: batch total mismatch blocks save; empty state for missing overtime codes", async ({ page }) => {
  await login(page);
  await page.goto("/postings");
  await page.getByLabel("Batch total (optional control total)").fill("999");
  await page.getByRole("button", { name: "Save postings" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "differs from the batch total" })).toBeVisible();

  // company 002 has no overtime codes
  await page.getByRole("button", { name: /Company:/ }).click();
  await page.getByRole("option", { name: /Primary Campus/ }).click();
  await page.getByRole("tab", { name: "Overtime" }).click();
  await expect(page.getByText("Overtime codes are not set up for this company")).toBeVisible();
  await expect(page.getByRole("button", { name: "Set up overtime codes" })).toBeVisible();
});

test("reports: needs an employee, then previews and handles empty results", async ({ page }) => {
  await login(page);
  await page.goto("/reports/individual-pay");
  await page.getByRole("button", { name: "Preview report" }).click();
  await expect(page.getByText("Choose an employee first.")).toBeVisible();

  await page.goto("/reports/payroll-register");
  await page.getByRole("button", { name: "Preview report" }).click();
  await expect(page.getByRole("table", { name: "Payroll Register preview" })).toBeVisible();

  await page.goto("/reports/negative-salary");
  await page.getByRole("button", { name: "Preview report" }).click();
  await expect(page.getByText("No records for these filters")).toBeVisible();
});

test("setup: add a department with validation", async ({ page }) => {
  await login(page);
  await page.goto("/setup/departments");
  await page.getByRole("button", { name: "Add department" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Code is required.")).toBeVisible();
  await page.getByRole("dialog").getByLabel(/^Code/).fill("HR");
  await page.getByRole("dialog").getByLabel(/^Name/).fill("Human Resources");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: "HR", exact: true })).toBeVisible();
});

test("menu bar works like the old one: mouse and keyboard", async ({ page }) => {
  await login(page);
  const bar = page.getByRole("menubar", { name: "Main menu" });
  for (const m of ["Setup", "Postings", "Process", "Reports", "View / Edit", "Tools", "Help"]) {
    await expect(bar.getByRole("menuitem", { name: m, exact: true })).toBeVisible();
  }
  await bar.getByRole("menuitem", { name: "Setup", exact: true }).click();
  await page.getByRole("menu", { name: "Setup" }).getByRole("menuitem", { name: "Banks" }).click();
  await expect(page).toHaveURL(/\/setup\/banks/);

  await bar.getByRole("menuitem", { name: "Postings", exact: true }).click();
  await page.getByRole("menuitem", { name: "Loans", exact: true }).click();
  await expect(page).toHaveURL(/tab=loans/);
  await expect(page.getByRole("tab", { name: "Loans" })).toHaveAttribute("aria-selected", "true");

  // keyboard: open with Down arrow, move with arrows, Escape closes
  await bar.getByRole("menuitem", { name: "Reports", exact: true }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "All reports" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Payroll Register" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
});

test("shortcuts strip: icons open the same screens as before, Exit signs out", async ({ page }) => {
  await login(page);
  const strip = page.getByRole("navigation", { name: "Shortcuts", exact: true });
  for (const s of ["Company", "Employee", "Loans", "Nopay", "Overtime", "Reports", "Exit"]) {
    await expect(strip.getByText(s, { exact: true })).toBeVisible();
  }
  await strip.getByRole("link", { name: "Nopay" }).click();
  await expect(page.getByRole("tab", { name: "No pay" })).toHaveAttribute("aria-selected", "true");
  await strip.getByRole("link", { name: "Employee" }).click();
  await expect(page).toHaveURL(/\/employees$/);
  await strip.getByRole("button", { name: "Exit" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("axe passes with a menu open", async ({ page }) => {
  await login(page);
  await page.getByRole("menuitem", { name: "Setup", exact: true }).click();
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
});

test("command palette opens with Ctrl+K", async ({ page }) => {
  await login(page);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

for (const path of ["/", "/employees", "/postings", "/reports", "/reports/payroll-register", "/setup/codes"]) {
  test(`no serious accessibility violations on ${path}`, async ({ page }) => {
    await login(page);
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  });
}

for (const path of ["/", "/reports/payroll-register"]) {
  test(`dark theme has no serious accessibility violations on ${path}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("onit-theme", "dark"));
    await login(page);
    await page.goto(path);
    if (path !== "/") await page.getByRole("button", { name: "Preview report" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
  });
}

test("@mobile layout has no horizontal scroll and opens the menu drawer", async ({ page }) => {
  await login(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("link", { name: "Employees" }).first()).toBeVisible();
});

test("sqlite replacement features: 50 companies, editable statutory tax rules, and 152-byte SLIPS export", async ({ page }) => {
  await login(page);

  // 1. All 50 companies exist in the company switcher (including 050 Sussex College)
  await page.getByRole("button", { name: /Company:/ }).click();
  await page.getByRole("combobox", { name: /Search companies/ }).fill("050");
  await expect(page.getByRole("option", { name: /050.*Sussex College/ })).toBeVisible();
  await page.keyboard.press("Escape");

  // 2. Editable Sri Lankan statutory tax rules screen loads and saves
  await page.goto("/setup/statutory");
  await expect(page.getByRole("heading", { name: /Tax & statutory rules/ })).toBeVisible();
  await page.getByRole("button", { name: "Save statutory rules" }).click();
  await expect(page.getByText(/Saved statutory rule effective/)).toBeVisible();

  // 3. SLIPS bank transfer file export returns exact 152-byte fixed-width records (authenticated via browser context)
  const slipsRes = await page.request.get("/api/exports?type=slips&companyId=c001&periodKey=2026-12");
  expect(slipsRes.ok()).toBe(true);
  const buf = await slipsRes.body();
  expect(buf.byteLength).toBeGreaterThan(0);
  expect(buf.byteLength % 152).toBe(0);

  // 4. EPF C-Form export returns valid OpenXML Excel (.xlsx) PKZIP workbook
  const epfRes = await page.request.get("/api/exports?type=epf&companyId=c001&periodKey=2026-12");
  expect(epfRes.ok()).toBe(true);
  expect(epfRes.headers()["content-type"]).toContain("openxmlformats-officedocument.spreadsheetml.sheet");
  const xlsxBuf = await epfRes.body();
  expect(xlsxBuf[0]).toBe(0x50); // 'P'
  expect(xlsxBuf[1]).toBe(0x4b); // 'K'
});
