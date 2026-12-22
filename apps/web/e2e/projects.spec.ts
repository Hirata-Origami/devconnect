import { expect, test, type Page } from "@playwright/test";
import { createMember, deleteTestUser, pageAs, type Member } from "./helpers.ts";

test.describe.configure({ mode: "serial" });

let owner: Member;
let joiner: Member;
let ownerPage: Page;
let joinerPage: Page;
let projectUrl: string;
const title = `Tidewatch ${Date.now()}`;

test.beforeAll(async ({ browser, baseURL }) => {
  [owner, joiner] = await Promise.all([
    createMember("Olive Owner", { roles: ["product"] }),
    createMember("Jo Joiner", { roles: ["backend"], tags: ["fastapi"], availability: "LOOKING" }),
  ]);
  ownerPage = await pageAs(browser, owner, baseURL!);
  joinerPage = await pageAs(browser, joiner, baseURL!);
});

test.afterAll(async () => {
  await Promise.all([owner, joiner].filter(Boolean).map((u) => deleteTestUser(u)));
});

test("an owner publishes a project with open seats", async () => {
  await ownerPage.goto("/projects/new");
  await ownerPage.getByRole("button", { name: "Publish project" }).click();
  await expect(ownerPage.getByText("Check the highlighted fields.")).toBeVisible();

  await ownerPage.getByLabel("Project name").fill(title);
  await ownerPage.getByLabel("In one line").fill("Offline field notes for coastal ecologists.");
  await ownerPage
    .getByLabel("What are you building?")
    .fill("A small app that syncs notes when the boat is back in range.");
  await ownerPage.getByLabel("Tools and technologies").fill("React, FastAPI");
  await ownerPage.getByLabel("Role 1").fill("backend");
  await ownerPage.getByLabel("Skills (commas)").fill("fastapi");
  await ownerPage.getByRole("button", { name: "Add another seat" }).click();
  await ownerPage.getByLabel("Role 2").fill("designer");
  await ownerPage.getByRole("button", { name: "Publish project" }).click();

  await expect(ownerPage.getByRole("heading", { name: title })).toBeVisible();
  await expect(ownerPage.getByText("Seats: 1 filled, 2 open")).toBeVisible();
  projectUrl = new URL(ownerPage.url()).pathname;
});

test("a matching person is shown the project with the reason, and asks to join", async () => {
  await joinerPage.goto("/home");
  const fits = joinerPage.getByRole("region", { name: "Seats that fit you" });
  await expect(fits.getByRole("link", { name: title })).toBeVisible();
  await expect(
    fits.getByText("The backend seat matches your role, and you know fastapi.").first(),
  ).toBeVisible();

  await joinerPage.goto(projectUrl);
  await joinerPage.locator("summary", { hasText: "backend" }).click();
  await joinerPage
    .getByLabel("Message to the team (optional)")
    .first()
    .fill("I'd start with the sync API.");
  await joinerPage.getByRole("button", { name: "Ask to join" }).first().click();
  await expect(joinerPage.getByText("The team will answer")).toBeVisible();
});

test("outsiders can't open the team space", async () => {
  await joinerPage.goto(`${projectUrl}/team`);
  await expect(joinerPage.getByText("Team space")).toHaveCount(0);
});

test("the owner gives them the seat", async () => {
  await ownerPage.goto(`${projectUrl}/team`);
  await expect(ownerPage.getByText("I'd start with the sync API.")).toBeVisible();
  await ownerPage.getByRole("button", { name: "Give the seat" }).click();
  await expect(ownerPage.getByText("I'd start with the sync API.")).toHaveCount(0);

  await joinerPage.goto(projectUrl);
  await expect(joinerPage.getByText("Seats: 2 filled, 1 open")).toBeVisible();
  await joinerPage.goto("/notifications");
  await expect(joinerPage.getByText(title).first()).toBeVisible();
});

test("the team shares a board", async () => {
  await joinerPage.goto(`${projectUrl}/team`);
  await joinerPage.getByLabel("New task").fill("Sketch the sync protocol");
  await joinerPage.getByRole("button", { name: "Add task" }).click();
  const status = joinerPage.getByLabel("Status of Sketch the sync protocol");
  await expect(status).toBeVisible();
  await status.selectOption("DOING");

  await expect(async () => {
    await ownerPage.goto(`${projectUrl}/team`);
    await expect(ownerPage.getByLabel("Status of Sketch the sync protocol")).toHaveValue("DOING", {
      timeout: 2000,
    });
  }).toPass();
});

test("reviews stay sealed until both have written one", async () => {
  await ownerPage.goto("/reviews");
  await ownerPage.getByLabel("Would you build with them again?").selectOption("yes");
  await ownerPage
    .getByLabel("What were they like to work with?")
    .fill("Designed the sync protocol in a day and explained every choice.");
  await ownerPage.getByRole("button", { name: "Save review" }).click();
  await expect(ownerPage.getByText("Nobody left to review.")).toBeVisible();

  await joinerPage.goto("/u/me");
  await expect(joinerPage.getByText("1 more waiting.")).toBeVisible();
  await expect(joinerPage.getByText("Designed the sync protocol")).toHaveCount(0);

  await joinerPage.goto("/reviews");
  await joinerPage.getByLabel("Would you build with them again?").selectOption("yes");
  await joinerPage
    .getByLabel("What were they like to work with?")
    .fill("Clear goals every week and quick answers.");
  await joinerPage.getByRole("button", { name: "Save review" }).click();
  await expect(joinerPage.getByText("Nobody left to review.")).toBeVisible();
  await joinerPage.goto("/u/me");
  await expect(joinerPage.getByText("Designed the sync protocol")).toBeVisible();
});
