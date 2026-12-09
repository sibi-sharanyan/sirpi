import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const SIRPI = "http://localhost:3100";
const uid = (name: string) => `${name}-${Math.random().toString(36).slice(2, 8)}`;

const panel = (page: Page) => page.locator("#sirpi-root");
const openPanel = (page: Page) => panel(page).locator(".bubble").click();
async function pick(page: Page, target: Locator, position = { x: 6, y: 6 }) {
  await panel(page).getByRole("button", { name: "Point at it" }).click();
  await target.click({ position });
}
async function ask(page: Page, text: string) {
  await panel(page).locator("textarea").fill(text);
  await panel(page).locator("textarea").press("Enter");
}
async function hideActivity(page: Page) {
  await openPanel(page);
  await pick(page, page.locator(".activity"));
  await expect(panel(page).locator(".chip code")).toHaveText(".activity");
  await ask(page, "hide this");
  await expect(panel(page).locator(".preview")).toContainText("Hid the selected element");
  await expect(page.locator(".activity")).toBeHidden();
}
const keep = async (page: Page) => {
  await panel(page).getByRole("button", { name: "Keep" }).click();
  await expect(panel(page).locator(".status.kept")).toBeVisible();
};

test("hide this: preview, keep, reload with no flash", async ({ page }) => {
  await page.goto(`/?as=${uid("alice")}`);
  await hideActivity(page);
  await keep(page);

  // Record the card's computed display at DOMContentLoaded and the moment it's first inserted.
  await page.addInitScript(() => {
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    new MutationObserver(() => {
      const el = document.querySelector(".activity");
      if (el && !w.seen.length) w.seen.push(`inserted:${getComputedStyle(el).display}`);
    }).observe(document, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", () => {
      const el = document.querySelector(".activity");
      w.seen.push(`dcl:${el ? getComputedStyle(el).display : "missing"}`);
    });
  });
  await page.reload();
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(["inserted:none", "dcl:none"]);
  await expect(page.locator(".activity")).toBeHidden();
  await page.waitForTimeout(3500); // Survives the demo's periodic re-render.
  await expect(page.locator(".activity")).toBeHidden();
});

test("kept mods are per user", async ({ page }) => {
  const alice = uid("alice");
  await page.goto(`/?as=${alice}`);
  await hideActivity(page);
  await keep(page);

  await page.goto(`/?as=${uid("bob")}`);
  await expect(page.locator(".activity")).toBeVisible();
  await openPanel(page);
  await panel(page).getByRole("tab", { name: /My customizations/ }).click();
  await expect(panel(page).locator(".mods")).toContainText("No customizations yet");

  await page.goto(`/?as=${alice}`);
  await expect(page.locator(".activity")).toBeHidden();
});

test("Undo discards a preview without reloading; Esc closes the panel", async ({ page }) => {
  await page.goto(`/?as=${uid("u")}`);
  await page.evaluate(() => ((window as unknown as { marker: number }).marker = 42));
  await hideActivity(page);
  await panel(page).getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".activity")).toBeVisible();
  await expect(panel(page).locator(".preview")).toContainText("Undone.");
  expect(await page.evaluate(() => (window as unknown as { marker: number }).marker)).toBe(42);

  await page.keyboard.press("Escape");
  await expect(panel(page).locator(".panel")).toBeHidden();
  await page.reload();
  await expect(page.locator(".activity")).toBeVisible();
});

test("JS mod: export button survives route changes and re-renders, and downloads API data", async ({ page }) => {
  await page.goto(`/?as=${uid("u")}`);
  await openPanel(page);
  await panel(page).getByRole("button", { name: "Point at it" }).click();
  await page.locator(".orders th").first().hover();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp"); // th → tr → thead → table
  await page.keyboard.press("Enter");
  await expect(panel(page).locator(".chip code")).toHaveText(".orders");
  await ask(page, "add a button that exports this table to CSV");
  await expect(page.locator(".sirpi-export")).toBeVisible();
  await keep(page);
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Customers" }).click();
  await expect(page.locator("table.customers")).toBeVisible();
  await expect(page.locator(".sirpi-export")).toHaveCount(0);
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(page.locator(".sirpi-export")).toHaveCount(1);

  // Wait for the demo to replace the table, then check there's still exactly one button.
  await page.evaluate(() => ((window as unknown as { t: Element | null }).t = document.querySelector("table.orders")));
  await page.waitForFunction(() => document.querySelector("table.orders") !== (window as unknown as { t: Element }).t);
  await expect(page.locator(".sirpi-export")).toHaveCount(1);

  const download = page.waitForEvent("download");
  await page.locator(".sirpi-export").click();
  const csv = await readFile((await (await download).path())!, "utf8");
  expect(csv.split("\n")[0]).toBe("id,cafe,coffee,kg,total,status,placed");
  expect(csv).toContain('1048,"Little Owl Café","Ethiopia Guji",12,486');
  const { orders } = await (await page.request.get("/api/orders")).json();
  expect(csv.split("\n")).toHaveLength(orders.length + 1);
});

test("removing a mod from My customizations undoes it", async ({ page }) => {
  await page.goto(`/?as=${uid("u")}`);
  await hideActivity(page);
  await keep(page);
  await panel(page).getByRole("tab", { name: /My customizations/ }).click();
  const item = panel(page).locator(".mod");
  await expect(item).toHaveCount(1);
  await expect(item).toContainText("Hid the selected element");
  await item.getByRole("button", { name: "Remove" }).click();
  await expect(panel(page).locator(".mod")).toHaveCount(0);
  await expect(page.locator(".activity")).toBeVisible();
  await page.reload();
  await expect(page.locator(".activity")).toBeVisible();
});

test("a bad hash gets 401", async ({ request }) => {
  expect((await request.get(`${SIRPI}/mods?user=alice&hash=${"0".repeat(64)}`)).status()).toBe(401);
  expect((await request.get(`${SIRPI}/u.js?user=alice&hash=nope`)).status()).toBe(401);
});

test("mods using url( or document.cookie are refused with a friendly line, not the rule", async ({ page }) => {
  await page.goto(`/?as=${uid("u")}`);
  await openPanel(page);
  await pick(page, page.locator(".activity"));
  await ask(page, "give this a background image");
  await expect(panel(page).locator(".msg.error")).toHaveText("Sorry, I can't make that change. Changes here have a few limits that keep your data safe. Try asking for something a little different.");
  await ask(page, "show me my cookie");
  await expect(panel(page).locator(".msg.error").last()).toHaveText("Sorry, I can't make that change. Changes here have a few limits that keep your data safe. Try asking for something a little different.");
  await expect(panel(page).locator(".preview")).toHaveCount(0);
});

test("a mod whose selector never matches is marked broken and can be fixed", async ({ page }) => {
  await page.goto(`/?as=${uid("u")}`);
  await openPanel(page);
  await ask(page, "add a ghost badge to the sidebar widget");
  await expect(panel(page).locator(".preview")).toBeVisible();
  await keep(page);
  await panel(page).getByRole("tab", { name: /My customizations/ }).click();
  const item = panel(page).locator(".mod");
  await expect(item).toContainText('Broken. Nothing on the page matches ".ghost-widget".', { timeout: 10_000 });
  // Broken state is persisted on the server too.
  await page.reload();
  await openPanel(page);
  await panel(page).getByRole("tab", { name: /My customizations/ }).click();
  await expect(item).toContainText("Broken.");

  await item.getByRole("button", { name: "Fix" }).click();
  await expect(panel(page).locator(".preview")).toContainText("Added a badge to the page header");
  await keep(page);
  await expect(page.locator("header[data-sirpi-fixed]")).toHaveCount(1);
  await panel(page).getByRole("tab", { name: /My customizations/ }).click();
  await expect(panel(page).locator(".mod")).toHaveCount(1);
  await expect(panel(page).locator(".mod")).not.toContainText("Broken");
});

test("works under a strict CSP (no inline styles, no eval, script-src self + sirpi)", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (m) => m.text().includes("Content Security Policy") && violations.push(m.text()));
  const res = await page.goto(`/?as=${uid("u")}&csp=strict`);
  const csp = res!.headers()["content-security-policy"]!;
  expect(csp).toContain(`script-src 'self' ${SIRPI}`);
  expect(csp).toContain("style-src 'self'");
  expect(csp).not.toContain("unsafe");

  await hideActivity(page);
  await keep(page);
  await panel(page).getByRole("button", { name: "Point at it" }).click();
  await page.locator(".orders th").first().hover();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await ask(page, "export this table to csv");
  await expect(page.locator(".sirpi-export")).toBeVisible();
  await keep(page);

  await page.reload();
  await expect(page.locator(".activity")).toBeHidden();
  await expect(page.locator(".sirpi-export")).toBeVisible();
  expect(violations).toEqual([]);

  // Sanity check that the policy is really enforced on this page.
  const blocked = await page.evaluate(() => {
    const el = document.createElement("div");
    el.setAttribute("style", "color: rgb(255, 0, 0)");
    document.body.append(el);
    return getComputedStyle(el).color !== "rgb(255, 0, 0)";
  });
  expect(blocked).toBe(true);
});

test("a request sirpi can't build becomes a feature request the user can send", async ({ page }) => {
  await page.goto(`/invoices?as=${uid("u")}`);
  await openPanel(page);
  await ask(page, "post overdue invoices to slack every monday");
  const offer = panel(page).locator(".offer");
  await expect(offer.locator(".eyebrow")).toHaveText("Can't build this here");
  await expect(offer.locator(".why")).toContainText("can't post to Slack");
  await expect(offer.locator(".ticket .label")).toHaveText("Feature request for the Halden team");
  await expect(offer.locator(".ticket .summary")).toHaveText("Post overdue invoices to Slack every Monday");
  await expect(panel(page).locator(".preview")).toHaveCount(0);

  await offer.getByRole("button", { name: "Request this feature" }).click();
  await expect(offer.locator(".status")).toHaveText("Sent to the Halden team.");
  await offer.getByRole("button", { name: "Try instead: Put overdue invoices at the top in red" }).click();
  await expect(panel(page).locator("textarea")).toHaveValue("Put overdue invoices at the top in red");
});
