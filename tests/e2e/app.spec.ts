import AxeBuilder from "@axe-core/playwright";
import { test as base, type Browser, expect, type Page } from "@playwright/test";
import { ADMIN_PASSCODE } from "./setup";

// Whatever a test looks at, it also fails when a script on the page does.
const test = base.extend({
  page: async ({ page }, run) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await run(page);
    expect(errors).toEqual([]);
  },
});

/** A 1 by 1 pixel picture. The app only cares that it is a real one. */
const PHOTO = {
  name: "photo.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
};

const someoneElse = async (browser: Browser): Promise<Page> => (await browser.newContext()).newPage();

const card = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, level: 3 }) });

test("a day goes from journal to public page, and someone else copies it", async ({ page, browser }) => {
  await page.goto("/trails/new");
  await page.getByLabel("Title").fill("Momos after coffee");
  await page.getByLabel("Where it starts").selectOption({ label: "Lodhi Colony" });
  await page.getByRole("button", { name: "Start adding stops" }).click();

  // The nearest café first, then a festival stall: one trail holds both.
  await page.getByRole("button", { name: /^Add / }).first().click();
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(1);
  await page.getByPlaceholder("Search by name, food or event").fill("momo");
  await page.getByRole("button", { name: "Add Momo Mandal" }).click();

  const stall = card(page, "Momo Mandal");
  await stall.getByText("Add the time, what you had and a note").click();
  await stall.getByLabel("Time").fill("14:15");
  await stall.getByLabel("Read it from a menu or bill").setInputFiles(PHOTO);
  await stall.getByRole("checkbox", { name: "Steamed momos (full)" }).check();
  await stall.getByRole("checkbox", { name: "Butter tea" }).check();
  await expect(stall.getByLabel("What you had")).toHaveValue("Steamed momos (full), Butter tea");
  await expect(stall.getByLabel("Spent, per person")).toHaveValue("200");
  await stall.getByLabel("Note").fill("The queue moves fast.");
  await stall.getByRole("button", { name: "Save stop" }).click();
  await expect(stall.getByText("Stop saved.")).toBeVisible();
  await stall.getByLabel("Add photos").setInputFiles(PHOTO);
  await expect(stall.getByRole("img", { name: "Photo 1 from Momo Mandal" })).toBeVisible();

  // Private until its author says otherwise.
  const address = page.url().replace("/edit", "");
  const visitor = await someoneElse(browser);
  await visitor.goto(address);
  await expect(visitor.getByRole("heading", { name: "This line ends here." })).toBeVisible();

  await page.getByLabel("Everyone, on the trails page").check();
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("It is now on the public trails page.")).toBeVisible();

  await visitor.goto(address);
  await expect(visitor.getByRole("heading", { level: 1, name: "Momos after coffee" })).toBeVisible();
  await expect(visitor.getByText("The queue moves fast.")).toBeVisible();
  await visitor.getByRole("button", { name: "Copy this trail" }).click();
  // The copy keeps the route and its times, but not what the author had, spent or wrote.
  await expect(visitor).toHaveURL(/\/edit$/);
  await expect(visitor).not.toHaveURL(`${address}/edit`);
  await expect(card(visitor, "Momo Mandal").getByText("2:15 pm", { exact: true })).toBeVisible();
});

test("Claude plans a festival day that passes every check and becomes a trail", async ({ page }) => {
  await page.goto("/plan");
  await page.getByRole("button", { name: "Festival day" }).click();
  await page.getByRole("button", { name: "Plan my day" }).click();
  await expect(page.getByText("Picked by Claude (claude-opus-5-6).")).toBeVisible();
  await expect(page.getByText("Every stop is open while you are there")).toBeVisible();
  await page.getByRole("button", { name: "Keep as my trail" }).click();
  await expect(page.getByText("Only me")).toBeVisible();
  await expect(page.getByText(/^5 stops/)).toBeVisible();
});

test("a day that cannot work comes with a change that makes it work", async ({ page }) => {
  await page.goto("/plan");
  await page.getByRole("button", { name: "Pub crawl" }).click();
  await page.getByLabel("Budget, ₹ per person").fill("700");
  await page.getByRole("button", { name: "Plan my day" }).click();
  await expect(page.getByRole("heading", { name: "Nothing fits yet" })).toBeInViewport();
  await page.getByRole("button", { name: /^Raise the budget to/ }).click();
  await expect(page.getByRole("button", { name: "Keep as my trail" })).toBeVisible();
});

test("an owner claims a stall, an admin approves, and official details go live", async ({ page, browser }) => {
  await page.goto("/events");
  await page.getByRole("link", { name: "Winter Street Food Fest" }).click();
  await page.getByRole("link", { name: "Litti Local" }).first().click();
  await page.getByText("Is this your stall?").click();
  await page.getByLabel("How can we tell it is yours?").fill("Our Instagram page shows this stall.");
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText("Your claim is waiting")).toBeVisible();

  const admin = await someoneElse(browser);
  await admin.goto("/admin");
  await admin.getByLabel("Passcode").fill("a wrong guess");
  await admin.getByRole("button", { name: "Unlock" }).click();
  await expect(admin.getByText("That passcode is not right.")).toBeVisible();
  await admin.getByLabel("Passcode").fill(ADMIN_PASSCODE);
  await admin.getByRole("button", { name: "Unlock" }).click();
  await admin.getByRole("button", { name: "Approve" }).click();
  await expect(admin.getByText("Nothing is waiting.")).toBeVisible();

  await page.reload();
  await page.getByLabel("Message to visitors").fill("Extra ghee on request.");
  await page.getByRole("button", { name: "Publish" }).click();
  await admin.goto(page.url());
  await expect(admin.getByText("Extra ghee on request.")).toBeVisible();
});

test("a guest adds a place, an event and a stall, then deletes the account", async ({ page }) => {
  await page.goto("/spots/new");
  await page.getByLabel("Name", { exact: true }).fill("Terrace of Tests");
  await page.getByLabel("Latitude").fill("28.5551");
  await page.getByLabel("Longitude").fill("77.1945");
  await page.getByRole("button", { name: "Add place" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terrace of Tests" })).toBeVisible();

  await page.goto("/events/new");
  await page.getByLabel("Name", { exact: true }).fill("Festival of Tests");
  await page.getByLabel("Venue").fill("Deer Park");
  await page.getByRole("button", { name: "Add event" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Festival of Tests" })).toBeVisible();
  await page.getByRole("link", { name: "Add a stall" }).first().click();
  await page.getByLabel("Stall name").fill("Assertion Chaat");
  await page.getByRole("button", { name: "Add stall" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Assertion Chaat" })).toBeVisible();

  await page.goto("/me");
  await page.getByRole("button", { name: "Delete my account and trails" }).click();
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "My trails" })).toHaveCount(0);
});

test("a light runs along a trail when it opens, and again on a click", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: "Chandni Chowk before lunch", level: 3 }).getByRole("link").click();
  await expect(page.getByRole("button", { name: "Copy this trail" })).toBeVisible();
  const firstStop = page.locator("#stop-1");
  const states = () =>
    firstStop.evaluate((stop) =>
      stop.parentElement!.getAnimations({ subtree: true }).map((light) => light.playState),
    );
  const allLit = async () => new Set(await states());

  await expect.poll(allLit).toEqual(new Set(["finished"]));
  await firstStop.locator("[data-light]").last().click();
  expect(await states()).toContain("running");
  await expect.poll(allLit).toEqual(new Set(["finished"]));
});

test("nothing scrolls sideways on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/plan");
  await page.getByRole("button", { name: "Plan my day" }).click();
  await expect(page.getByRole("button", { name: "Keep as my trail" })).toBeInViewport();
  await page.getByRole("button", { name: "Keep as my trail" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Add a stop" })).toBeVisible();
  const editor = new URL(page.url()).pathname;
  await page.goto("/events");
  const event = await page.getByRole("link", { name: "Winter Street Food Fest" }).getAttribute("href");
  await page.goto(event!);
  const stall = await page.getByRole("link", { name: "Momo Mandal" }).first().getAttribute("href");

  const pages = ["/", editor, editor.replace("/edit", ""), "/events", event!, stall!, "/plan", "/me"];
  for (const path of [...pages, "/trails/new", "/spots/new", "/events/new", "/admin"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect.soft(extra, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
  }
});

test.describe("accessibility", () => {
  for (const colorScheme of ["light", "dark"] as const) {
    test(`no known problems in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/");
      const trail = await page.locator('a[href^="/trails/"]:not([href="/trails/new"])').first().getAttribute("href");
      for (const path of ["/", trail!, "/events", "/plan", "/trails/new", "/spots/new", "/events/new"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        // The map library draws its own controls.
        const { violations } = await new AxeBuilder({ page }).exclude(".maplibregl-map").analyze();
        expect.soft(violations.map((v) => `${path}: ${v.id}: ${v.nodes[0].html}`)).toEqual([]);
      }
    });
  }
});
