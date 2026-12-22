import { getDb } from "@devconnect/db";
import { expect, test, type Page } from "@playwright/test";
import { createMember, deleteTestUser, pageAs, type Member } from "./helpers.ts";

test.describe.configure({ mode: "serial" });

let mod: Member;
let author: Member;
let teen: Member;
let modPage: Page;
let authorPage: Page;
let teenPage: Page;

test.beforeAll(async ({ browser, baseURL }) => {
  [mod, author, teen] = await Promise.all([
    createMember("Mo Derator", { platformRole: "MODERATOR" }),
    createMember("Ari Author", { tags: ["zig"] }),
    createMember("Tia Teen", {
      ageBand: "TEEN",
      birthDate: new Date(Date.UTC(new Date().getUTCFullYear() - 15, 0, 1)),
      tags: ["zig"],
      location: "Porto",
    }),
  ]);
  modPage = await pageAs(browser, mod, baseURL!);
  authorPage = await pageAs(browser, author, baseURL!);
  teenPage = await pageAs(browser, teen, baseURL!);
});

test.afterAll(async () => {
  const ids = [mod, author, teen].filter(Boolean).map((u) => u.id);
  await getDb().auditLog.deleteMany({
    where: { OR: [{ actorId: { in: ids } }, { subjectId: { in: ids } }] },
  });
  await Promise.all([mod, author, teen].filter(Boolean).map((u) => deleteTestUser(u)));
});

test("an adult can't find or contact a teen they don't know", async () => {
  await authorPage.goto(`/people?q=${teen.handle}`);
  await expect(authorPage.getByText("Nobody matches.")).toBeVisible();

  await authorPage.goto(`/u/${teen.handle}`);
  await expect(authorPage.getByRole("heading", { name: teen.name })).toBeVisible();
  await expect(authorPage.getByText("Porto")).toHaveCount(0);
  await expect(authorPage.getByRole("button", { name: "Connect", exact: true })).toHaveCount(0);
  await expect(authorPage.getByRole("button", { name: "Message" })).toHaveCount(0);
});

test("a teen may reach out first", async () => {
  await teenPage.goto(`/u/${author.handle}`);
  await expect(teenPage.getByRole("button", { name: "Connect", exact: true })).toBeVisible();
});

test("members can't open moderation", async () => {
  await authorPage.goto("/admin");
  await expect(authorPage.getByRole("heading", { name: "Moderation" })).toHaveCount(0);
});

test("text that breaks the hard rules is refused before it's saved", async () => {
  await authorPage.goto("/home");
  await authorPage.getByLabel("New post").fill(`my key is ghp_${"a".repeat(36)}`);
  await authorPage.getByRole("button", { name: "Post", exact: true }).click();
  await expect(authorPage.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  expect(await getDb().post.count({ where: { authorId: author.id } })).toBe(0);
});

test("a report leads to removal and a suspension that locks the account", async () => {
  await authorPage.getByLabel("New post").fill("Buy followers now, cheap, message me");
  await authorPage.getByRole("button", { name: "Post", exact: true }).click();
  await expect(authorPage.getByText("Buy followers now")).toBeVisible();
  const post = await getDb().post.findFirstOrThrow({ where: { authorId: author.id } });

  await teenPage.goto(`/posts/${post.id}`);
  await teenPage.locator("summary", { hasText: "Report" }).click();
  await teenPage.getByLabel("What's wrong?").selectOption("scam");
  await teenPage.getByRole("button", { name: "Send report" }).click();
  await expect(teenPage.getByText("Reported. A moderator will look at it.")).toBeVisible();

  await modPage.goto("/admin");
  const item = modPage.getByRole("listitem").filter({ hasText: "Ari Author" }).first();
  await expect(item.getByText("Buy followers now")).toBeVisible();
  await item.getByRole("button", { name: "Remove and suspend 7 days" }).click();
  await expect(modPage.getByText("Ari Author")).toHaveCount(0);

  await teenPage.goto(`/posts/${post.id}`);
  await expect(teenPage.getByText("Buy followers now")).toHaveCount(0);
  await authorPage.goto("/home");
  await expect(authorPage).toHaveURL(/\/suspended$/);
  await expect(
    authorPage.getByRole("heading", { name: "Your account is suspended" }),
  ).toBeVisible();
});
