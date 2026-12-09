// Captures the real product states the film is cut from: sirpi on the Halden demo, driven by a real model.
// Needs `bun run demo` running with LLM_* set in .env. Usage (from the repo root): bun video/capture.ts [mode]
// DEMO_URL points it at another demo, e.g. a throwaway one with its own SIRPI_DB.
import { chromium, type Page } from "@playwright/test";
import { mkdir, readFile } from "node:fs/promises";

const DEMO = process.env.DEMO_URL ?? "http://localhost:4000";
const OUT = new URL("./assets/capture/", import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const MODE = process.argv[2] ?? "all";
const prev = MODE === "all" ? null : JSON.parse(await readFile(`${OUT}capture.json`, "utf8").catch(() => "null"));
const boxes: Record<string, { x: number; y: number; width: number; height: number }> = prev?.boxes ?? {};
const texts: Record<string, string> = prev?.texts ?? {};
const browser = await chromium.launch();

async function session(user: string) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2, colorScheme: "light", acceptDownloads: true });
  const page = await ctx.newPage();
  return { ctx, page, go: (path: string) => page.goto(`${DEMO}${path}?as=${user}`).then(() => page.locator("#view table tbody tr").first().waitFor()) };
}
const panel = (p: Page) => p.locator("#sirpi-root");
const shot = (p: Page, name: string, fullPage = false) => p.screenshot({ path: `${OUT}${name}.png`, fullPage });
// Park the mouse where nothing reacts to hover, and drop focus rings.
const rest = async (p: Page) => {
  await p.mouse.move(1300, 20);
  await p.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
};
async function box(p: Page, name: string, selector: string) {
  const b = await p.locator(selector).first().boundingBox();
  if (b) boxes[name] = b;
}
async function pickTable(p: Page, table: string) {
  await panel(p).getByRole("button", { name: "Point at it" }).click();
  await p.locator(`${table} th`).first().hover();
  for (let i = 0; i < 3; i++) await p.keyboard.press("ArrowUp");
}
async function ask(p: Page, prompt: string) {
  await panel(p).locator("textarea").fill(prompt);
  await panel(p).locator("textarea").press("Enter");
  await panel(p).locator(".working").waitFor({ state: "detached", timeout: 120_000 });
  if (!(await panel(p).locator(".preview").count())) throw new Error(`No preview for "${prompt}": ${await panel(p).locator(".msg").last().textContent()}`);
  await p.waitForTimeout(1200);
}
async function keep(p: Page) {
  await panel(p).getByRole("button", { name: "Keep" }).click();
  await panel(p).locator(".status.kept").waitFor();
}

// 1. Alice asks for overdue invoices first.
if (MODE === "all") {
const a = await session("alice");
await a.go("/invoices");
await rest(a.page);
await shot(a.page, "inv-plain");
await shot(a.page, "inv-full", true);
await box(a.page, "bubble", "#sirpi-root .bubble");
await box(a.page, "invTable", "table.invoices");
await panel(a.page).locator(".bubble").click();
await a.page.waitForTimeout(400);
await shot(a.page, "inv-open");
await box(a.page, "panel", "#sirpi-root .panel");
await box(a.page, "pickBtn", "#sirpi-root .ghost");
await box(a.page, "textarea", "#sirpi-root textarea");
await box(a.page, "sendBtn", "#sirpi-root .send");
await pickTable(a.page, "table.invoices");
await shot(a.page, "inv-pick");
await box(a.page, "highlight", "#sirpi-root .hl");
await a.page.keyboard.press("Enter");
await a.page.waitForTimeout(400); // Panel reopen animation.
const PROMPT = "Highlight overdue invoices in red and move them to the top";
texts.prompt = PROMPT;
await panel(a.page).locator("textarea").fill(PROMPT);
await shot(a.page, "inv-typed");
await box(a.page, "chip", "#sirpi-root .chip");
await panel(a.page).locator("textarea").press("Enter");
await a.page.waitForTimeout(250);
await shot(a.page, "inv-working");
await panel(a.page).locator(".working").waitFor({ state: "detached", timeout: 120_000 });
await a.page.waitForTimeout(1500);
await shot(a.page, "inv-preview");
await box(a.page, "previewCard", "#sirpi-root .preview");
await box(a.page, "keepBtn", "#sirpi-root .preview .primary");
texts.invSummary = (await panel(a.page).locator(".preview .summary").textContent()) ?? "";
texts.invCode = (await panel(a.page).locator(".preview pre").allTextContents()).join("\n---\n");
await keep(a.page);
await shot(a.page, "inv-kept");
await a.page.keyboard.press("Escape");
await rest(a.page);
await a.page.waitForTimeout(300);
await shot(a.page, "inv-result");
await a.page.reload();
await a.page.locator("#view table tbody tr").first().waitFor();
await a.page.waitForTimeout(1500);
await shot(a.page, "inv-reloaded");

// 2. Bob sees the app as shipped.
const b = await session("bob");
await b.go("/invoices");
await rest(b.page);
await shot(b.page, "inv-bob");
}

// 3. Three other users, each with their own wish, before and after.
const wishes = [
  { user: "sam", name: "stock", path: "/inventory", table: "table.inventory", prompt: "Show roasted stock as a bar, and flag anything under 20 kg" },
  { user: "jo", name: "blur", path: "/customers", table: "table.customers", prompt: "Add a toggle that blurs emails and phone numbers while I'm screen-sharing" },
  { user: "ravi", name: "export", path: "/", table: "table.orders", prompt: "Add a button that exports all orders to CSV, not just the 5 shown here" },
];
for (const w of MODE === "all" || MODE === "wishes" ? wishes : []) {
  const a = await session(w.user);
  await a.go(w.path);
  await rest(a.page);
  await shot(a.page, `${w.name}-before`);
  await panel(a.page).locator(".bubble").click();
  await pickTable(a.page, w.table);
  await a.page.keyboard.press("Enter");
  await a.page.waitForTimeout(400);
  await ask(a.page, w.prompt);
  texts[`${w.name}Summary`] = (await panel(a.page).locator(".preview .summary").textContent()) ?? "";
  texts[`${w.name}Code`] = (await panel(a.page).locator(".preview pre").allTextContents()).join("\n---\n");
  await keep(a.page);
  await a.page.keyboard.press("Escape");
  await rest(a.page);
  if (w.name === "blur") await a.page.locator("#app").getByRole("button", { name: /blur/i }).first().click();
  if (w.name === "export") {
    const btn = a.page.locator("#app").getByRole("button", { name: /csv|export/i }).first();
    await box(a.page, "exportBtn", "#app button.sirpi-btn");
    const dl = a.page.waitForEvent("download");
    await btn.click();
    texts.csv = await readFile((await (await dl).path())!, "utf8");
  }
  await rest(a.page);
  await a.page.waitForTimeout(500);
  await shot(a.page, `${w.name}-after`);
}

// 4. A change the guardrails refuse (run against the mock model, which proposes url( for "background").
if (MODE === "reject") {
  const r = await session("alice");
  await r.go("/invoices");
  await rest(r.page);
  await panel(r.page).locator(".bubble").click();
  await pickTable(r.page, "table.invoices");
  await r.page.keyboard.press("Enter");
  await r.page.waitForTimeout(400);
  await panel(r.page).locator("textarea").fill("Give this table a background image");
  await panel(r.page).locator("textarea").press("Enter");
  await panel(r.page).locator(".msg.error").waitFor({ timeout: 60_000 });
  await r.page.waitForTimeout(400);
  await shot(r.page, "reject");
  await box(r.page, "rejectMsg", "#sirpi-root .msg.error");
  texts.reject = (await panel(r.page).locator(".msg.error").textContent()) ?? "";
}

// 4b. A customization that calls the app's own API: Bob's Mark shipped button, from a real model reading the demo's
// OpenAPI spec. Run against a fresh demo, so order #1047 is still Packed.
if (MODE === "api") {
  const b = await session("bob");
  await b.go("/orders");
  await rest(b.page);
  await shot(b.page, "api-before");
  await panel(b.page).locator(".bubble").click();
  await pickTable(b.page, "table.orders");
  await b.page.keyboard.press("Enter");
  await b.page.waitForTimeout(400);
  texts.apiPrompt = "Add a Mark shipped button to each order that hasn't shipped yet";
  await ask(b.page, texts.apiPrompt);
  await rest(b.page);
  await shot(b.page, "api-preview");
  await box(b.page, "apiCard", "#sirpi-root .preview");
  await box(b.page, "apiWrites", "#sirpi-root .preview .writes");
  texts.apiSummary = (await panel(b.page).locator(".preview .summary").textContent()) ?? "";
  texts.apiWrites = (await panel(b.page).locator(".preview .writes").textContent()) ?? "";
  texts.apiCode = (await panel(b.page).locator(".preview pre").allTextContents()).join("\n---\n");
  await panel(b.page).locator(".bubble").click(); // Close the panel so the table's new buttons show.
  const row = b.page.locator("table.orders tbody tr", { hasText: "#1047" });
  const btn = row.locator("button.sirpi-btn").first();
  await btn.waitFor();
  await rest(b.page);
  await b.page.waitForTimeout(400);
  await shot(b.page, "api-buttons");
  boxes.apiBtn = (await btn.boundingBox())!;
  boxes.apiPill = (await row.locator(".pill").boundingBox())!;
  await btn.click();
  await panel(b.page).locator(".confirm").waitFor();
  await rest(b.page);
  await b.page.waitForTimeout(400);
  await shot(b.page, "api-confirm");
  await box(b.page, "confirmCard", "#sirpi-root .confirm");
  await box(b.page, "allowBtn", "#sirpi-root .confirm .primary");
  texts.apiCall = (await panel(b.page).locator(".confirm pre").textContent()) ?? "";
  await panel(b.page).locator(".confirm .primary").click();
  await row.locator(".pill", { hasText: "Shipped" }).waitFor({ timeout: 10_000 });
  await rest(b.page);
  await b.page.waitForTimeout(600);
  await shot(b.page, "api-done");
  boxes.apiPillDone = (await row.locator(".pill").boundingBox())!;
}

// 5. The app before sirpi is installed: same pages with the sirpi layer hidden (run after clearing Alice's mods).
if (MODE === "nobubble") {
  for (const user of ["alice", "bob"]) {
    const s = await session(user);
    await s.go("/invoices");
    await rest(s.page);
    await s.page.evaluate(() => document.getElementById("sirpi-root")?.style.setProperty("display", "none"));
    await shot(s.page, `inv-${user}-nb`);
    if (user === "alice") await shot(s.page, "inv-full-nb", true);
  }
}

if (MODE === "all") texts.invoices = JSON.stringify((await (await fetch(`${DEMO}/api/invoices`)).json()).invoices);
await Bun.write(`${OUT}capture.json`, JSON.stringify({ viewport: { width: 1440, height: 810, scale: 2 }, boxes, texts }, null, 2));
await browser.close();
console.log(`captured to ${OUT}`);
