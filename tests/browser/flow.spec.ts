import { test, expect } from "@playwright/test";
test("mobile creator and reviewer lifecycle", async ({ page }) => {
  test.setTimeout(240000);
  expect(process.env.ISOLATED_TEST).toBe("yes");
  await page.setViewportSize({ width: 360, height: 820 });
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  async function login(role: string) {
    await page.goto("/login");
    await page.getByLabel("Email").fill(process.env[role + "_EMAIL"]!);
    await page
      .getByLabel("Password", { exact: true })
      .fill(process.env[role + "_PASSWORD"]!);
    await click("Sign in");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      role === "CREATOR" ? "My requests" : "Review queue",
      { timeout: 30000 },
    );
  }
  async function logout() {
    const documents: string[] = [];
    const track = (request: import("@playwright/test").Request) => {
      if (request.resourceType() === "document")
        documents.push(new URL(request.url()).pathname);
    };
    page.on("request", track);
    await click("Sign out");
    await page.waitForURL("**/login");
    await page.getByRole("button", { name: "Sign in" }).waitFor();
    page.off("request", track);
    expect(documents).toEqual([]);
  }
  const title = crypto.randomUUID();
  async function create() {
    await click("New request");
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Description").fill("Synthetic");
    await click("Save draft");
  }
  await login("CREATOR");
  const logo = page.getByRole("link", { name: "RequestFlow dashboard" });
  await click("New request");
  await logo.press("Enter");
  await expect(
    page.getByRole("heading", { name: "My requests" }),
  ).toBeVisible();
  await create();
  await click("Edit");
  await logo.click();
  await page.getByText(title, { exact: true }).click();
  await click("Edit");
  await page.getByLabel("Description").fill("Edited synthetic");
  await click("Save draft");
  await click("Submit");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await click("Submit");
  await click("Confirm submit");
  await expect(
    page.getByText("Submitted", { exact: true }).first(),
  ).toBeVisible();
  await logout();
  await login("REVIEWER");
  await expect(page.getByText("New request")).toHaveCount(0);
  await page.getByText(title).click();
  await expect(page.getByText("Edited synthetic")).toBeVisible();
  await logo.click();
  await page.getByText(title, { exact: true }).click();
  await click("Approve");
  await click("Confirm approve");
  await logout();
  await login("CREATOR");
  await page.reload();
  await page.getByText(title).click();
  await expect(page.locator(".detail .badge.approved")).toBeVisible();
  await logo.click();
  await create();
  await click("Cancel request");
  await click("Confirm cancel request");
  await expect(page.locator(".detail .badge.cancelled")).toBeVisible();
});
