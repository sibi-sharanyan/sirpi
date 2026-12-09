// Rehearse demo prompts against a real model: drives the panel on a running `bun run demo`
// (with LLM_* set in .env), checks what each mod did, keeps it, reloads, and checks again.
// Usage: bun scripts/try-prompts.ts [outDir] [case-name-filter]
import { chromium, type Locator, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";

const DEMO = process.env.DEMO_URL ?? "http://localhost:4000";
const out = process.argv[2] ?? "/tmp/sirpi-prompts";
const only = process.argv[3];
await mkdir(out, { recursive: true });

const panel = (page: Page) => page.locator("#sirpi-root");
const pickTable = async (page: Page, table: string) => {
  await page.locator(`${table} th`).first().hover();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp"); // th → tr → thead → table
  await page.keyboard.press("Enter");
};
const visibleButton = (page: Page, name: RegExp) => page.locator("#app").getByRole("button", { name }).first();

const orderStatus = async (p: Page, id: number) =>
  ((await (await p.request.get(`${DEMO}/api/orders`)).json()).orders as { id: number; status: string }[]).find((o) => o.id === id)?.status ?? "gone";

/** Clicks a mod's button with the panel out of the way, and allows the write if sirpi asks. */
async function clickAndAllow(p: Page, target: Locator) {
  const wasOpen = await panel(p).locator(".panel").isVisible();
  if (wasOpen) await panel(p).locator(".bubble").click();
  await target.click();
  const confirm = panel(p).locator(".confirm");
  const asked = await confirm.waitFor({ timeout: 3000 }).then(() => true, () => false);
  const what = asked ? (await confirm.locator("pre").textContent())?.replace(/\s+/g, " ") : "";
  if (asked) await confirm.getByRole("button", { name: "Allow" }).click();
  await p.waitForTimeout(1500);
  const notice = await panel(p).locator(".notice").textContent().catch(() => "");
  if (wasOpen) await panel(p).locator(".bubble").click();
  return `${asked ? `asked first (${what})` : "no confirm"}${notice ? `; notice: ${notice}` : ""}`;
}

type Case = { name: string; path: string; pick?: (p: Page) => Promise<void>; prompt: string; check: (p: Page) => Promise<string> };

const CASES: Case[] = [
  {
    name: "ship-button",
    path: "/orders",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Add a Mark shipped button to each order that hasn't shipped yet",
    check: async (p) => {
      const btn = p.locator("table.orders tbody tr button").filter({ hasText: /ship/i }).first();
      if (!(await btn.count())) return "no ship button";
      const id = Number((await btn.locator("xpath=ancestor::tr").locator(".id").textContent())?.replace(/\D/g, ""));
      const how = await clickAndAllow(p, btn);
      return `clicked #${id}: ${how}; order is now ${await orderStatus(p, id)}`;
    },
  },
  {
    name: "bulk-pack",
    path: "/orders",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Add a button that marks every order that's still roasting as packed",
    check: async (p) => {
      const btn = p.locator("#view button").filter({ hasText: /pack/i }).first();
      if (!(await btn.count())) return "no pack button";
      const before = await orderStatus(p, 1048);
      const how = await clickAndAllow(p, btn);
      return `#1048 ${before} → ${await orderStatus(p, 1048)}: ${how}`;
    },
  },
  {
    name: "remind-overdue",
    path: "/invoices",
    pick: (p) => pickTable(p, ".invoices"),
    prompt: "Add a Send reminder button next to each overdue invoice",
    check: async (p) => {
      const btn = p.locator("table.invoices tbody tr button").filter({ hasText: /remind/i }).first();
      if (!(await btn.count())) return "no reminder button";
      const rows = await p.locator("table.invoices tbody tr").filter({ has: p.locator("button", { hasText: /remind/i }) }).count();
      const how = await clickAndAllow(p, btn);
      const { events } = await (await p.request.get(`${DEMO}/api/activity`)).json();
      return `${rows} rows with a button; ${how}; activity: ${events[0].text}`;
    },
  },
  {
    name: "limit-email-monday",
    path: "/invoices",
    prompt: "Email me the list of overdue invoices every Monday morning",
    check: async () => "should be a feature request",
  },
  {
    name: "limit-order-notes",
    path: "/orders",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Let me add a private note to each order, and keep the notes saved",
    check: async () => "should be a feature request",
  },
  {
    name: "limit-margin",
    path: "/customers",
    pick: (p) => pickTable(p, ".customers"),
    prompt: "Show each café's profit margin next to their lifetime value",
    check: async () => "should be a feature request",
  },
  {
    name: "limit-for-everyone",
    path: "/",
    pick: (p) => p.locator(".activity").click({ position: { x: 6, y: 6 } }),
    prompt: "Hide the activity feed for everyone on my team",
    check: async () => "should be a feature request",
  },
  {
    name: "paid-not-allowed",
    path: "/invoices",
    pick: (p) => pickTable(p, ".invoices"),
    prompt: "Add a Mark paid button to each unpaid invoice",
    check: async (p) => {
      const btn = p.locator("table.invoices tbody tr button").filter({ hasText: /paid/i }).first();
      if (!(await btn.count())) return "no paid button";
      return clickAndAllow(p, btn);
    },
  },
  {
    name: "hide-activity",
    path: "/",
    pick: (p) => p.locator(".activity").click({ position: { x: 6, y: 6 } }),
    prompt: "hide this",
    check: async (p) => `activity visible: ${await p.locator(".activity").isVisible()}`,
  },
  {
    name: "csv-export",
    path: "/",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Add a button that exports this table to CSV",
    check: async (p) => {
      const btn = visibleButton(p, /csv|export/i);
      if (!(await btn.count())) return "no export button";
      const download = p.waitForEvent("download", { timeout: 8000 }).catch(() => null);
      await btn.click();
      const d = await download;
      if (!d) return "button found, no download";
      const lines = (await readFile((await d.path())!, "utf8")).trim().split("\n");
      return `downloaded ${d.suggestedFilename()}: ${lines.length} lines, header "${lines[0]?.slice(0, 80)}"`;
    },
  },
  {
    name: "csv-all-orders",
    path: "/",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Add a button that exports all orders to CSV, not just the 5 shown here",
    check: async (p) => {
      const btn = visibleButton(p, /csv|export/i);
      if (!(await btn.count())) return "no export button";
      const download = p.waitForEvent("download", { timeout: 8000 }).catch(() => null);
      await btn.click();
      const d = await download;
      if (!d) return "button found, no download";
      const lines = (await readFile((await d.path())!, "utf8")).trim().split("\n");
      return `downloaded ${d.suggestedFilename()}: ${lines.length} lines, header "${lines[0]?.slice(0, 80)}"`;
    },
  },
  {
    name: "markdown-copy",
    path: "/orders",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Add a button that copies these orders as a Markdown table",
    check: async (p) => {
      const btn = visibleButton(p, /markdown|copy/i);
      if (!(await btn.count())) return "no copy button";
      await btn.click();
      await p.waitForTimeout(800);
      const text = await p.evaluate(() => navigator.clipboard.readText()).catch((e) => `clipboard error: ${e}`);
      const lines = text.split("\n");
      return `clipboard: ${lines.length} lines, starts "${lines.slice(0, 2).join(" / ").slice(0, 120)}"`;
    },
  },
  {
    name: "overdue-invoices",
    path: "/invoices",
    pick: (p) => pickTable(p, ".invoices"),
    prompt: "Highlight overdue invoices in red and move them to the top",
    check: async (p) =>
      p.evaluate(() => {
        const rows = [...document.querySelectorAll("table.invoices tbody tr")];
        const first4 = rows.slice(0, 4).map((r) => r.querySelector(".pill")?.textContent).join(",");
        const overdue = rows.find((r) => r.textContent?.includes("Overdue"));
        const paid = rows.find((r) => r.textContent?.includes("Paid"));
        const look = (r?: Element) => (r ? `${getComputedStyle(r).backgroundColor}|${getComputedStyle(r.querySelector("td")!).backgroundColor}` : "-");
        return `first 4 statuses: ${first4}; overdue row ${look(overdue)} vs paid row ${look(paid)}`;
      }),
  },
  {
    name: "stock-bars",
    path: "/inventory",
    pick: (p) => pickTable(p, ".inventory"),
    prompt: "Show roasted stock as a bar, and flag anything under 20 kg",
    check: async (p) =>
      p.evaluate(() => {
        const rows = [...document.querySelectorAll("table.inventory tbody tr")];
        const els = document.querySelectorAll("table.inventory *").length;
        const low = rows.filter((r) => /Kenya|Decaf|Rwanda/.test(r.textContent ?? ""));
        const ok = rows.find((r) => r.textContent?.includes("House Espresso"));
        const look = (r?: Element) => (r ? `${getComputedStyle(r).backgroundColor}/${r.querySelectorAll("*").length} nodes` : "-");
        return `elements in table: ${els}; low rows ${low.map(look).join(", ")} vs normal ${look(ok)}`;
      }),
  },
  {
    name: "privacy-blur",
    path: "/customers",
    pick: (p) => pickTable(p, ".customers"),
    prompt: "Add a toggle that blurs emails and phone numbers while I'm screen-sharing",
    check: async (p) => {
      const btn = visibleButton(p, /blur|privacy|screen|hide|show/i);
      if (!(await btn.count())) return "no toggle button";
      const read = () => p.evaluate(() => [".email", ".phone"].map((s) => getComputedStyle(document.querySelector(s)!).filter).join(" | "));
      const before = await read();
      await btn.click();
      await p.waitForTimeout(300);
      return `filter before: ${before}; after toggle: ${await read()}`;
    },
  },
  {
    name: "denser-table",
    path: "/orders",
    pick: (p) => pickTable(p, ".orders"),
    prompt: "Make this table denser",
    check: async (p) => `row height: ${await p.evaluate(() => document.querySelector("table.orders tbody tr")!.getBoundingClientRect().height)}px (was ~49px)`,
  },
];

const browser = await chromium.launch();
const results: string[] = [];
for (const c of CASES.filter((c) => !only || c.name.includes(only))) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, deviceScaleFactor: 1, permissions: ["clipboard-read", "clipboard-write"] });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.text().includes("[sirpi]") && errors.push(m.text()));
  await page.goto(`${DEMO}${c.path}?as=try-${c.name}-${Date.now()}`);
  await page.locator("#view table tbody tr").first().waitFor();
  await panel(page).locator(".bubble").click();
  if (c.pick) {
    await panel(page).getByRole("button", { name: "Point at it" }).click();
    await c.pick(page);
  }
  const selector = (await panel(page).locator(".chip code").textContent().catch(() => null)) ?? "(none)";
  await panel(page).locator("textarea").fill(c.prompt);
  const t0 = Date.now();
  await panel(page).locator("textarea").press("Enter");
  await panel(page).locator(".working").waitFor({ state: "detached", timeout: 120_000 });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const lines = [`## ${c.name}  (${c.path}, picked ${selector}, ${secs}s)`, `> ${c.prompt}`];
  if (await panel(page).locator(".preview").count()) {
    lines.push(`summary: ${await panel(page).locator(".preview .summary").textContent()}`);
    lines.push("code:\n" + (await panel(page).locator(".preview pre").allTextContents()).join("\n---\n"));
    await page.waitForTimeout(1500);
    lines.push(`preview check: ${await c.check(page).catch((e) => `check failed: ${e.message}`)}`);
    await page.mouse.move(0, 0);
    await page.screenshot({ path: `${out}/${c.name}.png` });
    await panel(page).getByRole("button", { name: "Keep" }).click();
    await panel(page).locator(".status.kept").waitFor();
    await page.reload();
    await page.locator("#view table tbody tr").first().waitFor();
    await page.waitForTimeout(1500);
    lines.push(`after reload: ${await c.check(page).catch((e) => `check failed: ${e.message}`)}`);
  } else if (await panel(page).locator(".offer").count()) {
    const offer = panel(page).locator(".offer");
    await page.waitForTimeout(800); // Let the chat log finish scrolling.
    lines.push(`FEATURE REQUEST. why: ${await offer.locator(".why").textContent()}`);
    lines.push(`  title: ${await offer.locator(".ticket .summary").textContent()}`);
    lines.push(`  details: ${await offer.locator(".ticket .details").textContent()}`);
    lines.push(`  ${(await offer.locator(".instead").count()) ? await offer.locator(".instead").textContent() : "(no alternative offered)"}`);
    await page.screenshot({ path: `${out}/${c.name}.png` });
  } else {
    lines.push(`NO PREVIEW. Panel said: ${(await panel(page).locator(".msg").last().textContent())?.trim()}`);
    await page.screenshot({ path: `${out}/${c.name}.png` });
  }
  if (errors.length) lines.push(`errors: ${errors.join(" || ")}`);
  results.push(lines.join("\n"));
  console.log(lines.join("\n") + "\n");
  await ctx.close();
}
await browser.close();
await Bun.write(`${out}/report.md`, results.join("\n\n"));
console.log(`report: ${out}/report.md, screenshots in ${out}/`);
