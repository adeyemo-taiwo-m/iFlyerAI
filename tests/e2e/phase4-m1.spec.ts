import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 800 } });

test("sign in, choose a template, generate a preview, refresh, and export", async ({ page }) => {
  await page.goto("/auth?next=/app/templates");
  await expect(page.locator("html[data-auth-ready='true']")).toBeAttached({ timeout: 15_000 });
  await page.getByLabel("Email address").fill("m1-owner@solar.ng");
  await page.getByRole("button", { name: "Sign in with email" }).click();

  await expect(page).toHaveURL(/\/app\/templates$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Templates" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("template-tile-uploaded-solar-energy")).toBeVisible({ timeout: 30_000 });

  await page.getByTestId("template-tile-uploaded-solar-energy").click();
  await expect(page).toHaveURL(/\/app\/templates\/uploaded-solar-energy$/);
  await page.getByRole("button", { name: "Use this design" }).click();

  await expect(page).toHaveURL(/\/app\/create\/[a-f0-9-]+$/, { timeout: 30_000 });
  await page.getByLabel("Promotion text").fill("Weekend solar sale — 30% off all inverter bundles.");
  await page.getByRole("button", { name: "Update flyer" }).click();

  await expect(page.getByRole("button", { name: /V2/ })).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByLabel("Promotion text")).toHaveValue("Weekend solar sale — 30% off all inverter bundles.");

  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(page.getByText("Remaining Balance")).toBeVisible();
  await page.getByRole("button", { name: "Export flyer" }).click();
  await expect(page.getByRole("heading", { name: "Your flyer is ready!" })).toBeVisible({ timeout: 30_000 });
});
