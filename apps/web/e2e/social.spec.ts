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

test("blocking ends the connection and closes the thread", async () => {
  benPage.on("dialog", (d) => d.accept());
  await benPage.goto(`/u/${ana.handle}`);
  await benPage.getByRole("button", { name: "Block" }).click();
  await expect(benPage.getByRole("button", { name: "Unblock" })).toBeVisible();

  await anaPage.goto(thread);
  await expect(anaPage.getByText("This person isn't available.")).toBeVisible();
  await expect(anaPage.getByRole("button", { name: "Send" })).toHaveCount(0);
});
