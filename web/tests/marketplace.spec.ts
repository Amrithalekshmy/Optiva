import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const password = "a test passphrase with spaces";

async function register(page: Page, name: string) {
  await page.goto("/signin?mode=register");
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email").fill(randomUUID() + "@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account$/);
}

test("a seller publishes a listing and a buyer can find, save and ask about it", async ({ page, browser }) => {
  const title = "Amber frames " + randomUUID().slice(0, 8);
  await register(page, "Frame Seller");
  await page.getByLabel("City").fill("Kochi");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.getByRole("link", { name: "Sell a pair" }).first().click();
  await page.getByLabel("Listing title").fill(title);
  await page.getByLabel("Brand").fill("Test Studio");
  await page.getByLabel("Asking price").fill("1450");
  await page.getByLabel("Description").fill("Lightly worn frames with their original case.");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator('input[type="file"]').setInputFiles("public/images/hero.webp");
  await page.getByLabel("Lens type").selectOption("Single vision");
  await page.getByLabel("Add lens prescription values").check();
  await page.getByRole("group", { name: "Right eye (OD)" }).getByLabel("Sphere").fill("-1.25");
  await page.getByRole("group", { name: "Left eye (OS)" }).getByLabel("Sphere").fill("-1.50");
  await page.getByLabel("Share these values with signed-in buyers").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByRole("button", { name: "Publish listing" }).click();
  await expect(page).toHaveURL(/\/listing\/[a-f0-9-]+$/);
  await expect(page.getByRole("cell", { name: "-1.25" })).toBeVisible();
  const listingUrl = page.url();

  const buyerContext = await browser.newContext({ baseURL: new URL(listingUrl).origin, viewport: page.viewportSize() ?? undefined });
  try {
    const buyer = await buyerContext.newPage();
    await buyer.goto(listingUrl);
    await expect(buyer.getByText("Sign in to view the seller’s lens values")).toBeVisible();
    await expect(buyer.getByRole("cell", { name: "-1.25" })).toHaveCount(0);
    await register(buyer, "Frame Buyer");
    await buyer.goto("/");
    await buyer.getByRole("searchbox", { name: "Search frames" }).fill(title);
    await buyer.getByRole("button", { name: "Search" }).click();
    await buyer.getByRole("link").filter({ has: buyer.getByRole("heading", { name: title }) }).click();
    await expect(buyer.getByRole("cell", { name: "-1.25" })).toBeVisible();
    await buyer.getByRole("button", { name: "Save frame" }).click();
    await expect(buyer.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
    await buyer.getByLabel("Ask the seller").fill("Is the original case included?");
    await buyer.getByRole("button", { name: "Send inquiry" }).click();
    await expect(buyer.getByText("Inquiry sent.")).toBeVisible();
    await buyer.getByRole("link", { name: "Saved frames" }).click();
    await expect(buyer.getByRole("heading", { name: title })).toBeVisible();

    await page.goto("/account");
    await expect(page.getByText("Is the original case included?")).toBeVisible();
    await page.getByLabel("Your reply").fill("Yes, the original case is included.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("Yes, the original case is included.")).toBeVisible();

    await page.goto(listingUrl);
    await page.getByRole("button", { name: "Archive listing" }).click();
    await page.getByRole("button", { name: "Confirm archive" }).click();
    await expect(page.getByText("This listing has been archived.")).toBeVisible();
    await buyer.goto(listingUrl);
    await expect(buyer.getByRole("heading", { name: "Page not found." })).toBeVisible();
    await page.goto("/account");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(new URL("/", listingUrl).href);
  } finally {
    await buyerContext.close();
  }
});

test("home fits the viewport and the editorial photo loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Good frames deserve another look." })).toBeVisible();
  const photo = page.getByAltText("Amber tortoiseshell glasses on a pale stone plinth");
  await expect.poll(() => photo.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
