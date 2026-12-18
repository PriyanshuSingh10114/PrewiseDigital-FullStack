import { test, expect } from "@playwright/test";
for (const width of [360, 768, 1440])
  test("registration controls at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/login");
    await page.getByRole("link", { name: "Create account" }).click();
    await expect(
      page.getByRole("heading", { name: "Create a Creator account" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByLabel("Email", { exact: true }).fill("sample@example.test");
    const password = page.getByLabel("Password", { exact: true });
    await password.fill(crypto.randomUUID());
    await page
      .getByRole("button", { name: "Show password", exact: true })
      .press("Enter");
    await expect(password).toHaveAttribute("type", "text");
    await page
      .getByRole("button", { name: "Hide password", exact: true })
      .click();
    await page.getByLabel("Confirm password").fill(crypto.randomUUID());
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.locator("form").getByRole("alert")).toHaveText(
      "Passwords must match.",
    );
    await expect(page.getByLabel("Confirm password")).toBeFocused();
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });
test("registration endpoint rejects privileged fields before signup", async ({
  request,
  baseURL,
}) => {
  const password = crypto.randomUUID();
  const res = await request.post("/api/register", {
    headers: { origin: baseURL! },
    data: {
      email: "sample@example.test",
      password,
      confirmPassword: password,
      role: "reviewer",
    },
  });
  expect(res.status()).toBe(422);
  expect((await res.json()).error.code).toBe("VALIDATION");
});
