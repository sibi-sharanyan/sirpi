// Screenshots of the panel on the demo, light and dark. Needs `bun run demo` running.
// Usage: bun scripts/screenshots.ts [outDir]
import { chromium, type Page } from "@playwright/test";

const out = process.argv[2] ?? "docs";
const DEMO = process.env.DEMO_URL ?? "http://localhost:4000";
const browser = await chromium.launch();

async function shoot(scheme: "light" | "dark") {
  const ctx = await browser.newContext({ colorScheme: scheme, viewport: { width: 1360, height: 820 }, deviceScaleFactor: 2 });
  const page: Page = await ctx.newPage();
  await page.goto(`${DEMO}/?as=${scheme === "light" ? "alice" : "bob"}`);
  await page.locator(".orders tbody tr").first().waitFor();
  await page.screenshot({ path: `${out}/demo-${scheme}.png` });
  await page.locator("#sirpi-root .bubble").click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/panel-empty-${scheme}.png` });
  await page.locator("#sirpi-root .ghost").click();
  await page.locator(".orders-card th").nth(2).hover();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await page.screenshot({ path: `${out}/picker-${scheme}.png` });
  await page.keyboard.press("Enter");
  await page.locator("#sirpi-root textarea").fill("Add a button that exports this table to CSV");
  await page.keyboard.press("Enter");
  await page.locator("#sirpi-root .preview").waitFor();
  await page.locator(".sirpi-export").first().waitFor();
  await page.locator("#sirpi-root details.code summary").last().click();
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${out}/panel-${scheme}.png` });
  await ctx.close();
}
await shoot("light");
await shoot("dark");
await browser.close();
console.log(`screenshots written to ${out}/`);
