import { getDb } from "@devconnect/db";
import { expect, test, type Page } from "@playwright/test";
import { canListen, createMember, deleteTestUser, pageAs, type Member } from "./helpers.ts";

test.describe.configure({ mode: "serial" });

let ana: Member;
let ben: Member;
let eve: Member;
let anaPage: Page;
let benPage: Page;
let evePage: Page;
let thread: string;

test.beforeAll(async ({ browser, baseURL }) => {
  [ana, ben, eve] = await Promise.all([
    createMember("Ana Ode"),
    createMember("Ben Bit"),
    createMember("Eve Outside"),
  ]);
  anaPage = await pageAs(browser, ana, baseURL!);
  benPage = await pageAs(browser, ben, baseURL!);
  evePage = await pageAs(browser, eve, baseURL!);
});

test.afterAll(async () => {
  await Promise.all([ana, ben, eve].filter(Boolean).map((u) => deleteTestUser(u)));
});

test("connecting takes both sides, and opens messages", async () => {
  await anaPage.goto(`/u/${ben.handle}`);
  await expect(anaPage.getByRole("button", { name: "Message" })).toHaveCount(0);
  await anaPage.getByLabel("Note (optional)").fill("Let's build a tide model.");
  await anaPage.getByRole("button", { name: "Connect", exact: true }).click();
  await expect(anaPage.getByText("Your request is waiting for an answer.")).toBeVisible();

  await benPage.goto("/network");
  await expect(benPage.getByText("Let's build a tide model.")).toBeVisible();
  await benPage.getByRole("button", { name: "Accept" }).click();
  await expect(benPage.getByRole("heading", { name: "Connections (1)" })).toBeVisible();

  await anaPage.goto(`/u/${ben.handle}`);
  await anaPage.getByRole("button", { name: "Message" }).click();
  await expect(anaPage).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  thread = new URL(anaPage.url()).pathname;
});

test("messages arrive live, without a reload", async () => {
  await benPage.goto(thread);
  await expect(benPage.locator("html")).toHaveAttribute("data-live_conversation", "SUBSCRIBED");
  await anaPage.goto(thread);
  await expect(anaPage.locator("html")).toHaveAttribute("data-live_conversation", "SUBSCRIBED");

  await anaPage.getByLabel("Message", { exact: true }).pressSequentially("Hi");
  await expect(benPage.getByText("Typing...")).toBeVisible();
  await anaPage.getByLabel("Message", { exact: true }).fill("Hi Ben, first message");
  await anaPage.keyboard.press("Enter");
  await expect(anaPage.getByText("Hi Ben, first message")).toBeVisible();
  await expect(benPage.getByText("Hi Ben, first message")).toBeVisible();
});

test("someone outside the conversation can't open it or listen to it", async () => {
  await evePage.goto(thread);
  await expect(evePage.getByText("Hi Ben, first message")).toHaveCount(0);
  await expect(evePage.locator("html")).toHaveAttribute("data-live_user", "SUBSCRIBED");

  const id = thread.split("/").at(-1)!;
  expect(await canListen(ana, `conversation:${id}`)).toBe(true);
  expect(await canListen(eve, `conversation:${id}`)).toBe(false);
  expect(await canListen(eve, `user:${ana.id}`)).toBe(false);
});

test("posts reach the network, and cheers and comments reach the author", async () => {
  await anaPage.goto("/home");
  await anaPage.getByLabel("New post").fill("Shipped the tide model today.");
  await anaPage.getByRole("button", { name: "Post", exact: true }).click();
  await expect(anaPage.getByText("Shipped the tide model today.")).toBeVisible();

  await benPage.goto("/home");
  await expect(benPage.getByText("Shipped the tide model today.")).toBeVisible();
  await benPage.getByRole("button", { name: "Cheer" }).click();
  await expect(benPage.getByRole("button", { name: "Cheered (1)" })).toBeVisible();
  await benPage.getByRole("link", { name: "Comment", exact: true }).click();
  await benPage.getByLabel("Your comment").fill("What did you use for the harmonics?");
  await benPage.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(benPage.getByText("What did you use for the harmonics?")).toBeVisible();

  await anaPage.goto("/notifications");
  await expect(anaPage.getByText("cheered your post.")).toBeVisible();
  await expect(anaPage.getByText("commented on your post.")).toBeVisible();

  // Someone with no tie to Ana doesn't get it in their network feed.
  await evePage.goto("/home");
  await expect(evePage.getByText("Nothing from your network yet.")).toBeVisible();
});

test("blocking ends the connection, and closes the thread and shared groups", async () => {
  // Eve knows both, so all three can share a group.
  const db = getDb();
  const pair = (a: Member, b: Member) =>
    a.id < b.id ? { lowId: a.id, highId: b.id } : { lowId: b.id, highId: a.id };
  await db.connection.createMany({
    data: [ana, ben].map((x) => ({
      ...pair(eve, x),
      requestedById: eve.id,
      status: "ACCEPTED" as const,
    })),
  });
  await evePage.goto("/messages/new");
  await evePage.getByLabel("Group name").fill("Tide club");
  await evePage.getByRole("checkbox", { name: "Ana Ode" }).check();
  await evePage.getByRole("checkbox", { name: "Ben Bit" }).check();
  await evePage.getByRole("button", { name: "Start group" }).click();
  await expect(evePage.getByRole("heading", { name: "Tide club" })).toBeVisible();
  await expect(evePage).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const group = new URL(evePage.url()).pathname;

  benPage.on("dialog", (d) => d.accept());
  await benPage.goto(`/u/${ana.handle}`);
  await benPage.getByRole("button", { name: "Block" }).click();
  await expect(benPage.getByRole("button", { name: "Unblock" })).toBeVisible();

  await anaPage.goto(thread);
  await expect(anaPage.getByText("This person isn't available.")).toBeVisible();
  await expect(anaPage.getByRole("button", { name: "Send" })).toHaveCount(0);

  await anaPage.goto(group);
  await expect(anaPage.getByText("You can't write in this group any more.")).toBeVisible();
  await evePage.reload();
  await expect(evePage.getByRole("button", { name: "Send" })).toBeVisible();
});
