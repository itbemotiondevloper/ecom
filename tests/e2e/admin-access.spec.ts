import { expect, test } from "@playwright/test";

test("admin login is available while anonymous admin pages redirect to it", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(page.getByRole("heading", { name: /sign in to bemotion/i })).toBeVisible();
  await expect(page.getByLabel(/email/i)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password" })).toBeVisible();

  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("anonymous requests cannot read protected administrator APIs", async ({ request }) => {
  const response = await request.get("/api/v1/admin/roles");
  expect(response.status()).toBe(401);
  const body = await response.json();
  expect(body.success).toBe(false);
  expect(body.error.code).toBe("UNAUTHENTICATED");
});
