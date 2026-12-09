// Mods that change the app's data through its OpenAPI-described endpoints (sirpi.call).
// The demo's data is shared by every test, so each test touches its own orders.
import { expect, test, type Page } from "@playwright/test";

const uid = (name: string) => `${name}-${Math.random().toString(36).slice(2, 8)}`;
const panel = (page: Page) => page.locator("#sirpi-root");
const confirmBox = (page: Page) => panel(page).locator(".confirm");
const row = (page: Page, id: number) => page.locator("table.orders tbody tr", { hasText: `#${id}` });

async function ask(page: Page, text: string) {
  await panel(page).locator(".bubble").click();
  await panel(page).locator("textarea").fill(text);
  await panel(page).locator("textarea").press("Enter");
  await expect(panel(page).locator(".preview").last()).toBeVisible();
}
async function keep(page: Page) {
  await panel(page).locator(".bubble").click();
  await panel(page).getByRole("button", { name: "Keep" }).click();
  await expect(panel(page).locator(".status.kept")).toBeVisible();
  await page.keyboard.press("Escape");
}
async function status(page: Page, id: number) {
  const { orders } = await (await page.request.get("/api/orders")).json();
  return orders.find((o: { id: number }) => o.id === id)?.status ?? "gone";
}

test("a preview asks before changing data; once kept, a click is enough", async ({ page }) => {
  await page.goto(`/orders?as=${uid("w")}`);
  await ask(page, "add a mark shipped button to each open order");
  await expect(panel(page).locator(".preview .writes")).toHaveText("Can change data: Moves an order to a new status");
  await page.keyboard.press("Escape");

  await row(page, 1047).locator(".sirpi-ship").click();
  await expect(confirmBox(page)).toContainText("Preview wants to change data");
  await expect(confirmBox(page)).toContainText('POST /api/orders/1047/status\n{"status":"Shipped"}');
  await expect(confirmBox(page)).toContainText("From “Added a Mark shipped button to each open order”");
  await confirmBox(page).getByRole("button", { name: "Allow" }).click();
  await expect.poll(() => status(page, 1047)).toBe("Shipped");
  await expect(row(page, 1047).locator(".pill")).toHaveText("Shipped"); // The page picks up the change.

  await keep(page);
  await row(page, 1048).locator(".sirpi-ship").click();
  await expect.poll(() => status(page, 1048)).toBe("Shipped");
  await expect(confirmBox(page)).toBeHidden();

  // The change is shared data, so another user sees it, but not the button.
  await page.goto(`/orders?as=${uid("other")}`);
  await expect(row(page, 1048).locator(".pill")).toHaveText("Shipped");
  await expect(page.locator(".sirpi-ship")).toHaveCount(0);
});

test("a write that isn't from a click is blocked and the mod is marked broken", async ({ page }) => {
  await page.goto(`/orders?as=${uid("w")}`);
  await ask(page, "automatically ship order 1045");
  await expect(panel(page).locator(".preview .warn")).toContainText("Changes to data only run when you click one of this customization's buttons.");
  await expect(confirmBox(page)).toBeHidden();
  expect(await status(page, 1045)).toBe("Awaiting payment");
});

test("an endpoint the app didn't allow is refused before it runs", async ({ page }) => {
  await page.goto(`/invoices?as=${uid("w")}`);
  await panel(page).locator(".bubble").click();
  await panel(page).locator("textarea").fill("add a button that marks invoices paid");
  await panel(page).locator("textarea").press("Enter");
  await expect(panel(page).locator(".msg.error")).toHaveText("Sorry, I can't make that change. Changes here have a few limits that keep your data safe. Try asking for something a little different.");
  await expect(panel(page).locator(".preview")).toHaveCount(0);
});

test("a delete asks every time, even once kept, and Block stops it", async ({ page }) => {
  await page.goto(`/orders?as=${uid("w")}`);
  await ask(page, "add a cancel button to each order");
  await page.keyboard.press("Escape");
  await row(page, 1043).locator(".sirpi-cancel").click();
  await expect(confirmBox(page)).toContainText("DELETE /api/orders/1043");
  await confirmBox(page).getByRole("button", { name: "Block" }).click();
  await expect(confirmBox(page)).toBeHidden();

  await keep(page);
  await row(page, 1043).locator(".sirpi-cancel").click();
  await expect(confirmBox(page)).toContainText("Change data?");
  await page.keyboard.press("Escape"); // Esc blocks too.
  await expect(confirmBox(page)).toBeHidden();
  expect(await status(page, 1043)).toBe("Shipped");
  await expect(panel(page).locator(".notice")).toBeHidden(); // Blocking isn't an error.
});

test("a write the app refuses shows its reason, and the mod isn't marked broken", async ({ page }) => {
  await page.goto(`/orders?as=${uid("w")}`);
  await ask(page, "add a mark lost button to each open order");
  await page.keyboard.press("Escape");
  await row(page, 1045).locator(".sirpi-lost").click();
  await confirmBox(page).getByRole("button", { name: "Allow" }).click();
  await expect(panel(page).locator(".notice")).toContainText('“Moves an order to a new status” didn\'t work: Unknown status "Lost". Use Roasting, Packed, Shipped. (400)');
  await panel(page).locator(".bubble").click();
  await expect(panel(page).locator(".preview .warn")).toHaveCount(0);
});

test("a mod can't approve its own write by clicking Allow in code", async ({ page }) => {
  await page.goto(`/orders?as=${uid("w")}`);
  await ask(page, "add a cancel button to each order");
  await page.keyboard.press("Escape");
  await row(page, 1042).locator(".sirpi-cancel").click();
  await expect(confirmBox(page)).toBeVisible();
  await page.evaluate(() => (document.querySelector("#sirpi-root")!.shadowRoot!.querySelector(".confirm .primary") as HTMLButtonElement).click());
  await page.waitForTimeout(500);
  await expect(confirmBox(page)).toBeVisible();
  expect(await status(page, 1042)).toBe("Shipped");
  await confirmBox(page).getByRole("button", { name: "Block" }).click();
});
