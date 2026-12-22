# DevConnect

Find the people to build it with. DevConnect is a professional network where projects, not jobs, bring people together: post a project with its open seats, link your GitHub so your profile shows what you've really built, and get suggestions that always say why.

## What it does

- **Projects** with open seats. People ask to join, or teams invite them. Every team gets a board and a chat.
- **Evidence from GitHub.** A read-only GitHub App reads the repositories you pick and shows skills with the work behind them. Private repository names and code are never shown.
- **Suggestions in three directions:** projects for you, people for your open seats, people to know. The facts that score a match also write its reason.
- **Connections both ways, follows one way.** Personal profiles connect; Pages and creator-mode profiles are followed.
- **Messages:** direct, group and team, live.
- **Reputation from teammates.** Vouches for skills, and reviews that stay sealed until both sides have written one.
- **Safety by age.** Adults can't search for, message or invite members under 18 they aren't connected with; a shared team's chat is the one exception. Reports, an AI check on adults' public posts, a moderation queue and an audit log.

## How it's built

- **Web:** Next.js 16 (App Router, Cache Components, React Compiler), React 19, TypeScript, Tailwind CSS 4
- **Data:** Supabase Postgres in a private schema with Row Level Security on every table, Prisma 7
- **Live updates:** Supabase private Realtime channels carry "something changed" pings and never content. Tabs then read from the server, which checks access again.
- **Rules in one place:** who may contact whom is a set of pure functions in `apps/web/src/server/people/policy.ts`, used by messages, invites, connections and suggestions alike
- **AI:** a router over free-tier providers with fallback chains and cooldowns. Optional.
- **Jobs:** Inngest for GitHub analysis, content checks, the daily email and upkeep
- **Monorepo:** pnpm workspaces and Turborepo

## Repository layout

```
apps/web            Next.js application
packages/ai         LLM router: provider registry, fallback chains, cooldowns
packages/db         Prisma schema, migrations, RLS check (tables live in the private "app" schema)
packages/config     Shared TypeScript configuration
docs/SETUP.md       How to get every API key
```

## Getting started

Requires Node 26 and pnpm.

```bash
pnpm install
cp .env.example .env   # then fill it in using docs/SETUP.md
pnpm dev
```

On startup the server prints which features are enabled and which variables are missing. Only `NEXT_PUBLIC_APP_URL` is required to boot.

## Scripts

| Command                                            | What it does                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `pnpm dev`                                         | Run everything in development                                                        |
| `pnpm build`                                       | Production build                                                                     |
| `pnpm lint` / `pnpm typecheck` / `pnpm test`       | Quality gates (also run in CI)                                                       |
| `pnpm dev:jobs`                                    | Inngest dev server for background jobs (dashboard on :8288)                          |
| `pnpm dev:webhooks`                                | Forward GitHub webhooks from `SMEE_URL` to the local app                             |
| `pnpm format`                                      | Format with Prettier                                                                 |
| `pnpm --filter @devconnect/web test:e2e`           | End-to-end tests against your Supabase project (creates and deletes throwaway users) |
| `pnpm --filter @devconnect/db make-admin <handle>` | Give an account the admin role                                                       |
| `pnpm --filter @devconnect/db migrate:dev`         | Create and apply a migration                                                         |
| `pnpm --filter @devconnect/db check:rls`           | Fail if any table lacks row level security                                           |
