import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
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
  test.setTimeout(65_000);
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
  await page.locator('input[name="photos"]').setInputFiles("public/images/hero.webp");
  await page.getByText("Measure this frame (optional)").click();
  const front = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 800; canvas.height = 420;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, 800, 420);
    const rim = (x: number, y: number, w: number, h: number, radius: number, color: string) => {
      context.beginPath();
      context.roundRect(x, y, w, h, radius);
      context.fillStyle = color;
      context.fill();
    };
    rim(100, 105, 264, 201, 55, "#49382d");
    rim(437, 105, 264, 201, 55, "#49382d");
    context.fillRect(345, 155, 110, 18);
    rim(114, 120, 236, 170, 45, "white");
    rim(451, 120, 236, 170, 45, "white");
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Front photo").setInputFiles({
    name: "synthetic-frame.png", mimeType: "image/png", buffer: Buffer.from(front, "base64"),
  });
  await page.getByText("Check framing or crop the photo").click();
  await page.getByLabel("Left crop").press("ArrowRight");
  await page.getByLabel("Ruler-measured lens width").fill("51");
  await page.getByRole("button", { name: "Analyze photos" }).click();
  const cutout = page.getByAltText("Transparent frame cutout");
  await expect(cutout).toBeVisible({ timeout: 25_000 });
  await expect.poll(() => cutout.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByLabel("Lens width (mm)", { exact: true })).toHaveValue("51");
  await page.getByLabel("Lens height (mm)").fill("38");
  await page.getByLabel("Let signed-in shoppers use this cutout for virtual try-on").check();
  await page.getByLabel("I reviewed these measurements and want to include them").check();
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
  await expect(page.getByRole("heading", { name: "Frame measurements" })).toBeVisible();
  await expect(page.getByText("51 mm")).toBeVisible();
  await expect(page.getByText("38 mm")).toBeVisible();
  await expect(page.getByRole("link", { name: "Download your transparent cutout" })).toBeVisible();
  const listingUrl = page.url();

  const buyerContext = await browser.newContext({ baseURL: new URL(listingUrl).origin, viewport: page.viewportSize() ?? undefined });
  try {
    const buyer = await buyerContext.newPage();
    await buyer.goto(listingUrl);
    await expect(buyer.getByText("Sign in to view the seller’s lens values")).toBeVisible();
    await expect(buyer.getByRole("cell", { name: "-1.25" })).toHaveCount(0);
    await register(buyer, "Frame Buyer");
    await buyer.goto("/account/comfortable-frame");
    await buyer.getByLabel("Lens width").fill("48");
    await buyer.getByRole("button", { name: "Save measurements" }).click();
    await expect(buyer.getByText("Measurements saved privately.")).toBeVisible();
    await buyer.goto("/");
    await buyer.getByRole("searchbox", { name: "Search frames" }).fill(title);
    await buyer.getByRole("button", { name: "Search" }).click();
    await buyer.getByRole("link").filter({ has: buyer.getByRole("heading", { name: title }) }).click();
    await expect(buyer.getByRole("cell", { name: "-1.25" })).toBeVisible();
    await expect(buyer.getByRole("cell", { name: "3 mm wider" })).toBeVisible();
    await buyer.getByText("Try these frames on a photo").click();
    const writes: string[] = [];
    buyer.on("request", (request) => {
      if (["POST", "PUT", "PATCH"].includes(request.method())) writes.push(request.url());
    });
    await buyer.getByLabel("Try-on photo").setInputFiles({
      name: "synthetic-portrait.png", mimeType: "image/png", buffer: Buffer.from(front, "base64"),
    });
    await expect(buyer.getByAltText("Your private try-on photo")).toHaveAttribute("src", /^blob:/);
    const overlay = buyer.locator(".preview-stage svg image");
    const initialTransform = await overlay.getAttribute("transform");
    await buyer.getByText("Fine-tune eye positions").click();
    await buyer.getByRole("group", { name: "Left side of photo" }).getByLabel("Vertical position").press("ArrowRight");
    await expect(overlay).not.toHaveAttribute("transform", initialTransform!);
    await buyer.getByRole("button", { name: "Remove photo" }).click();
    await expect(buyer.getByAltText("Your private try-on photo")).toHaveCount(0);
    expect(writes).toEqual([]);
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

test("a buyer scans and confirms a private prescription and saves a comfortable frame", async ({ page }) => {
  await register(page, "Private profile");
  await page.getByRole("link", { name: "My prescription" }).click();
  const fixture = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 900; canvas.height = 360;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, 900, 360);
    context.fillStyle = "black";
    context.font = "42px Arial";
    context.textAlign = "center";
    [
      ["Eye", "SPH", "CYL", "AXIS"], ["OD", "-1.50", "-0.50", "90"], ["OS", "-1.25", "0.00", ""],
    ].forEach((row, index) => row.forEach((cell, column) =>
      context.fillText(cell, [100, 300, 500, 700][column], 90 + index * 75)));
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Prescription document").setInputFiles({
    name: "synthetic-prescription.png", mimeType: "image/png", buffer: Buffer.from(fixture, "base64"),
  });
  await page.getByRole("button", { name: "Read document" }).click();
  await expect(page.getByText("Review the suggested values below.", { exact: false })).toBeVisible({ timeout: 15_000 });
  const right = page.getByRole("group", { name: "Right eye (OD)" });
  const left = page.getByRole("group", { name: "Left eye (OS)" });
  await expect(right.getByLabel("Sphere")).toHaveValue("-1.5");
  await expect(left.getByLabel("Axis")).toHaveValue("");
  await right.getByLabel("Sphere").fill("-1.75");
  // OCR may leave a low-confidence axis blank. Check it against the synthetic original.
  await right.getByLabel("Axis").fill("90");
  await page.getByLabel("Lens type").selectOption("Single vision");
  await page.getByLabel("Does either eye need prism?").selectOption("false");
  await page.getByLabel("I checked these values against my current prescription.").check();
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText("Prescription confirmed and saved privately.")).toBeVisible({ timeout: 12_000 });
  await page.reload();
  await expect(right.getByLabel("Sphere")).toHaveValue("-1.75");
  await page.getByRole("link", { name: "See recommendations" }).click();
  await expect(page.getByRole("heading", { name: "Frames for your prescription" })).toBeVisible();

  await page.goto("/account/comfortable-frame");
  await page.getByLabel("Lens width").fill("49");
  await page.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("Measurements saved privately.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Lens width")).toHaveValue("49");
});

test("members can save a request and share selected passport sections", async ({ page, browser }) => {
  await register(page,"Passport owner");
  await page.getByRole("link",{name:"Requests and swaps"}).click();
  await page.getByLabel("Maximum price").fill("800");
  await page.getByLabel("Alert me here").check();
  await page.getByRole("button",{name:"Save frame request"}).click();
  await expect(page.getByText("In-app alerts on")).toBeVisible();
  await page.getByRole("button",{name:"Turn alerts off"}).click();
  await expect(page.getByText("In-app alerts off")).toBeVisible();

  const origin = new URL(page.url()).origin;
  const response = await page.request.post("/api/listings",{
    headers:{Origin:origin},
    multipart:{
      payload: JSON.stringify({title:"Passport test frame",brand:"Studio",description:"A frame for passport testing.",
        price:500,condition:"Good",shape:"Round",lens_type:"Frame only",frame:{frame_width:130}}),
      photos:{name:"frame.webp",mimeType:"image/webp",buffer:await readFile("public/images/hero.webp")},
    },
  });
  expect(response.status()).toBe(201);
  await page.goto("/listing/" + (await response.json()).id);
  await page.getByRole("button",{name:"Open or create passport"}).click();
  await expect(page.getByRole("heading",{name:"Sharing",exact:true})).toBeVisible();
  await page.getByLabel("What changed?").fill("Replaced the hinge screw.");
  await page.getByRole("button",{name:"Add repair"}).click();
  await expect(page.getByText("Replaced the hinge screw.",{exact:true})).toBeVisible();
  await page.getByLabel("Frame details and dimensions").check();
  await page.getByRole("button",{name:"Save sharing"}).click();
  const link = new URL(page.url()).pathname;
  await expect.poll(async () => (await page.request.get("/api" + link.replace("/passport/", "/passports/"))).json()).toMatchObject({sharing:{share_frame:true}});
  const visitor = await browser.newContext({baseURL:origin});
  try {
    const guest = await visitor.newPage();
    await guest.goto(link);
    await expect(guest.getByRole("heading",{name:"Passport test frame"})).toBeVisible();
    await expect(guest.getByText("Replaced the hinge screw.",{exact:true})).toHaveCount(0);
    await expect(guest.getByRole("link",{name:"Download passport as JSON"})).toBeVisible();
  } finally { await visitor.close(); }
});

test("home fits the viewport and the editorial photo loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Good frames deserve another look." })).toBeVisible();
  const photo = page.getByAltText("Amber tortoiseshell glasses on a pale stone plinth");
  await expect.poll(() => photo.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
