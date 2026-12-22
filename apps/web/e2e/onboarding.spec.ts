import { expect, test } from "@playwright/test";
import { createTestUser, deleteTestUser, signIn, userExists, type TestUser } from "./helpers.ts";

function birthDateForAge(age: number): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - age);
  d.setUTCDate(d.getUTCDate() - 1); // birthday was yesterday: exactly `age` years old
  return d.toISOString().slice(0, 10);
}

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Take your seat" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with GitHub" })).toBeVisible();
});

test.describe("onboarding", () => {
  let user: TestUser;

  test.beforeEach(async () => {
    user = await createTestUser();
  });

  test.afterEach(async () => {
    await deleteTestUser(user).catch(() => {});
  });

  test("an adult creates a profile and lands on home", async ({ page, context, baseURL }) => {
    await signIn(context, user, baseURL!);
    await page.goto("/home");
    await expect(page).toHaveURL(/\/onboarding$/);

    await expect(page.getByLabel("Name")).toHaveValue("Test Builder");
    const handle = `e2e-${user.id.slice(0, 8)}`;
    await page.getByLabel("Handle").fill(handle);
    await page.getByLabel("What do you work on?").fill("Backend, data");
    await page.getByLabel("Headline (optional)").fill("Pipelines for climate research");
    await page.getByLabel("Date of birth").fill(birthDateForAge(30));
    await page.getByRole("button", { name: "Create profile" }).click();

    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByText("Show what you've built")).toBeVisible();
    await page.goto("/u/me");
    await expect(page.getByRole("heading", { name: "Test Builder" })).toBeVisible();
    await expect(page.getByText(`@${handle}`)).toBeVisible();
    await page.goto("/settings");
    await expect(page.getByRole("button", { name: "Link GitHub" })).toBeVisible();
    await expect(page.getByText("Your account has extra protections")).toHaveCount(0);
  });

  test("a 15-year-old gets a protected account", async ({ page, context, baseURL }) => {
    await signIn(context, user, baseURL!);
    await page.goto("/onboarding");
    await page.getByLabel("Handle").fill(`e2e-teen-${user.id.slice(0, 6)}`);
    await page.getByLabel("What do you work on?").fill("frontend");
    await page.getByLabel("Date of birth").fill(birthDateForAge(15));
    await page.getByRole("button", { name: "Create profile" }).click();

    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/settings");
    await expect(page.getByText("Your account has extra protections")).toBeVisible();
  });

  test("an under-13 sign-up is refused and the account deleted", async ({
    page,
    context,
    baseURL,
  }) => {
    await signIn(context, user, baseURL!);
    await page.goto("/onboarding");
    await page.getByLabel("Handle").fill(`e2e-kid-${user.id.slice(0, 6)}`);
    await page.getByLabel("What do you work on?").fill("games");
    await page.getByLabel("Date of birth").fill(birthDateForAge(12));
    await page.getByRole("button", { name: "Create profile" }).click();

    await expect(page).toHaveURL(/\/not-eligible$/);
    expect(await userExists(user.id)).toBe(false);
  });

  test("invalid input shows field errors", async ({ page, context, baseURL }) => {
    await signIn(context, user, baseURL!);
    await page.goto("/onboarding");
    await page.getByLabel("Handle").fill("Bad Handle!");
    await page.getByLabel("What do you work on?").fill("");
    await page.getByRole("button", { name: "Create profile" }).click();

    await expect(page.getByText("Use 3 to 30 lowercase letters")).toBeVisible();
    await expect(page.getByText("Add at least one role")).toBeVisible();
    await expect(page.getByText("Enter your date of birth.")).toBeVisible();
  });
});
