// Forwards GitHub webhooks from the smee.io channel in SMEE_URL to the local app.
// Run with `pnpm dev:webhooks` next to `pnpm dev`.
import { spawn } from "node:child_process";

const source = process.env.SMEE_URL;
if (!source) {
  console.error("SMEE_URL is not set. See docs/SETUP.md, step 2.");
  process.exit(1);
}
const target = `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/api/github/webhook`;
const child = spawn("pnpm", ["dlx", "smee-client", "--url", source, "--target", target], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
child.on("exit", (code) => process.exit(code ?? 0));
