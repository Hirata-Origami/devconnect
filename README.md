# DevConnect

A professional network for building projects together. Connect with people, follow builders, chat, and form teams around projects. Link your GitHub and DevConnect works out what you can actually build, then recommends the right people for your project and the right projects for you.

> Status: early development (phase 1).

## Stack

- **Web:** Next.js (App Router, React Compiler, Cache Components), TypeScript, Tailwind CSS
- **Data:** Supabase Postgres with `pgvector`, Prisma, Row Level Security
- **Auth:** Supabase Auth (email, Google, GitHub) with account linking
- **GitHub analysis:** a read-only GitHub App with per-repo consent and webhooks
- **AI:** provider-agnostic router over free-tier LLMs (Gemini, Groq, OpenRouter, Cerebras, Mistral), with per-task fallback chains and rate-limit cooldowns
- **Jobs and infrastructure:** Inngest, Upstash Redis, Resend, Sentry, PostHog, Vercel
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

| Command                                      | What it does                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------------ |
| `pnpm dev`                                   | Run everything in development                                                        |
| `pnpm build`                                 | Production build                                                                     |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Quality gates (also run in CI)                                                       |
| `pnpm dev:jobs`                              | Inngest dev server for background jobs (dashboard on :8288)                          |
| `pnpm dev:webhooks`                          | Forward GitHub webhooks from `SMEE_URL` to the local app                             |
| `pnpm format`                                | Format with Prettier                                                                 |
| `pnpm --filter @devconnect/web test:e2e`     | End-to-end tests against your Supabase project (creates and deletes throwaway users) |
| `pnpm --filter @devconnect/db migrate:dev`   | Create and apply a migration                                                         |
| `pnpm --filter @devconnect/db check:rls`     | Fail if any table lacks row level security                                           |
