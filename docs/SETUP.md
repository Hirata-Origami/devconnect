# DevConnect setup guide

This guide walks you through every account and key DevConnect needs. Everything here uses free tiers.

**How to use it**

1. Copy `.env.example` to `.env` in the repo root: `Copy-Item .env.example .env`
2. Work through the steps in order. Each step names the phase that needs it, so you can stop after phase 1 and come back later.
3. Paste each value into `.env`. **Never paste secrets into chat, issues or commits.** `.env` is git-ignored; keep it that way.
4. The app validates env vars on startup and tells you exactly which feature is missing which key.

Dashboard layouts change from time to time. If a menu path below doesn't match what you see, look for the same name nearby or use the dashboard's search.

---

## Quick checklist

| #   | Service                                | Needed by | Env vars                                                                                                                |
| --- | -------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| 1   | Supabase (DB, auth, realtime, storage) | Phase 1   | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`, `DIRECT_URL` |
| 2   | Local secrets                          | Phase 1   | `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`                                                                                   |
| 3   | Google login                           | Phase 1   | none (set inside Supabase)                                                                                              |
| 4   | GitHub login                           | Phase 1   | none (set inside Supabase)                                                                                              |
| 5   | GitHub App (repo analysis)             | Phase 2   | `GITHUB_APP_*`, `SMEE_URL`                                                                                              |
| 6   | LLM keys (Gemini + optional others)    | Phase 2   | `GOOGLE_GENERATIVE_AI_API_KEY`, optional `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`    |
| 7   | Inngest (background jobs)              | Phase 2   | `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` (production only)                                                            |
| 8   | Upstash Redis                          | Phase 2   | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                    |
| 9   | Resend (email)                         | Phase 6   | `RESEND_API_KEY`, `EMAIL_FROM`                                                                                          |
| 10  | Web push keys                          | Phase 6   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`                                                    |
| 11  | Sentry + PostHog                       | Optional  | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_*`, `NEXT_PUBLIC_POSTHOG_*`                                                           |
| 12  | Vercel (hosting)                       | Phase 8   | copy of all the above                                                                                                   |

---

## 1. Supabase (phase 1)

Supabase gives us Postgres (with `pgvector` for recommendations), authentication, realtime chat and file storage.

1. Sign up at https://supabase.com and click **New project**.
   - Name: `devconnect`
   - Database password: generate a strong one and **save it in your password manager**. You need it for the DB URLs below.
   - Region: the one closest to most of your users.
2. **API URL and keys.** Open **Project Settings → API Keys**.
   - Copy the **Publishable key** (starts with `sb_publishable_`) into `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
   - Copy a **Secret key** (starts with `sb_secret_`) into `SUPABASE_SECRET_KEY`. This key bypasses all security rules. Keep it server-only and never put it in a `NEXT_PUBLIC_` variable.
   - The project URL (`https://<project-ref>.supabase.co`) goes into `NEXT_PUBLIC_SUPABASE_URL`. It's shown under **Project Settings → Data API**, or in the **Connect** dialog.
   - If you only see "anon" and "service_role" keys, use the "Publishable and secret API keys" tab on the same page to create the new ones. The legacy keys are being retired.
3. **Database URLs for Prisma.** Click **Connect** at the top of the project dashboard, then choose the **ORMs** tab and **Prisma**.
   - `DATABASE_URL`: the **Transaction pooler** string (port `6543`, ends with `?pgbouncer=true`). The app uses it at runtime.
   - `DIRECT_URL`: the **Session pooler** string (port `5432`). Migrations use it. Use the session pooler, not the "Direct connection", because the direct host is IPv6-only and many home networks can't reach it.
   - Replace `[YOUR-PASSWORD]` in both with the database password from step 1. If the password has special characters (`@ # / ?` and so on), URL-encode them.
4. **Allow account linking** (so users can sign up with email or Google and link GitHub later). Open **Authentication → Sign In / Providers** and turn on **Allow manual linking**.
5. **Redirect URLs.** Open **Authentication → URL Configuration**.
   - Site URL: `http://localhost:3000` for now (change it to the production URL in phase 8).
   - Redirect URLs: add `http://localhost:3000/**`.
6. **Email sending caveat.** Supabase's built-in email sender is heavily rate-limited (a few emails per hour) and meant for testing only. That's fine for development. Before real users arrive (phase 6) we'll point Supabase Auth at Resend's SMTP.

**Free tier caveats:** 500 MB database, and projects **pause after about a week with no activity**. If the app suddenly can't reach the database, open the Supabase dashboard and click **Restore**.

## 2. Locally generated secrets (phase 1)

Run this twice in a terminal. Put the first output into `TOKEN_ENCRYPTION_KEY` (it encrypts stored GitHub tokens) and the second into `CRON_SECRET` (it protects scheduled job endpoints):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Don't change `TOKEN_ENCRYPTION_KEY` after data exists, or stored tokens can no longer be decrypted.

## 3. Google login (phase 1)

1. Go to https://console.cloud.google.com and create a project called `devconnect`.
2. Open **APIs & Services → OAuth consent screen** (it may be labeled **Google Auth Platform → Branding**). Set it up:
   - User type: **External**
   - App name `DevConnect`, your support email, your developer contact email.
   - Scopes: `openid`, `email` and `profile` only. These need no Google verification.
   - While the app is in "Testing", only test users you add can log in. Click **Publish app** when you're ready for real users.
3. Open **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Web application**
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `https://<project-ref>.supabase.co/auth/v1/callback` (your Supabase project URL plus `/auth/v1/callback`)
4. Copy the **Client ID** and **Client secret**.
5. In Supabase, open **Authentication → Sign In / Providers → Google**. Enable it and paste both values. They live in Supabase, not in `.env`.

## 4. GitHub login (phase 1)

This is a plain **OAuth App** used only for "Sign in with GitHub". Repo analysis uses a separate GitHub App (step 5), so a user can log in without granting repo access.

1. Go to https://github.com/settings/developers → **OAuth Apps → New OAuth App**.
   - Application name: `DevConnect`
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `https://<project-ref>.supabase.co/auth/v1/callback`
2. Click **Generate a new client secret** and copy the Client ID and secret.
3. In Supabase, open **Authentication → Sign In / Providers → GitHub**. Enable it and paste both values.

## 5. GitHub App for repo analysis (phase 2)

The GitHub App lets each user choose exactly which repos (public and private) DevConnect may read. Webhooks keep the analysis current. DevConnect only reads; it never writes to anyone's repos. Private code is analyzed for skills but never shown.

1. **Webhook tunnel for local development.** Go to https://smee.io, click **Start a new channel**, and copy the URL into `SMEE_URL`. It forwards GitHub webhooks to your machine.
2. Go to https://github.com/settings/apps → **New GitHub App**.
   - GitHub App name: something unique, such as `devconnect-dev`. Put the URL-friendly form (as shown in the app's URL after creating it) into `GITHUB_APP_SLUG`.
   - Homepage URL: `http://localhost:3000`
   - Callback URL: `http://localhost:3000/api/github/callback`
   - Leave **Request user authorization (OAuth) during installation** unticked. DevConnect checks who owns an installation through the GitHub account the user linked, so it needs no extra authorization step. (Ticked also works: GitHub then returns people to the Callback URL instead.)
   - Setup URL: `http://localhost:3000/github/setup`, and tick **Redirect on update** so people come back after changing their repo selection.
   - Webhook: **Active**. Webhook URL: your `SMEE_URL`.
   - Webhook secret: generate one with the command from step 2, paste it here **and** into `GITHUB_APP_WEBHOOK_SECRET`.
3. **Permissions** (all **Read-only**). Grant nothing beyond this list.
   - Repository permissions: **Contents**, **Metadata** (mandatory), **Pull requests**, **Issues**
   - Account permissions: **Email addresses**
4. **Subscribe to events:** **Push**, **Pull request**, **Repository**. Installation events are sent automatically.
5. Where can this GitHub App be installed: **Any account**.
6. Click **Create GitHub App**. On the app's page:
   - Copy **App ID** into `GITHUB_APP_ID` and **Client ID** into `GITHUB_APP_CLIENT_ID`.
   - Click **Generate a new client secret** and copy it into `GITHUB_APP_CLIENT_SECRET`.
   - Under **Private keys**, click **Generate a private key**. A `.pem` file downloads. Convert it to a single line and copy the output into `GITHUB_APP_PRIVATE_KEY_BASE64`:

     ```powershell
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Downloads\<your-app>.private-key.pem"))
     ```

     Then move the `.pem` file somewhere safe outside the repo, or delete it. Never commit it.

**Running it locally** takes three terminals: `pnpm dev`, `pnpm dev:jobs` (background jobs) and `pnpm dev:webhooks` (forwards GitHub webhooks from `SMEE_URL`). Then sign in, link GitHub on the home page, and click **Choose repositories**.

**Note on organization repos:** a user's contributions to an organization's repos are only visible if that organization also installs the app. Personal repos work immediately.

## 6. LLM API keys (phase 2)

DevConnect's AI layer can use any provider with a free tier. It tries each model in `LLM_CHAIN_FAST` / `LLM_CHAIN_SMART` in order, skips providers without a key, and moves to the next one when a model hits its rate limit. More keys means more free capacity. You need **at least one**; Gemini is recommended because it also provides the embeddings used for recommendations.

| Provider                        | Get a key                           | Env var                        | Notes                                                                                                                                      |
| ------------------------------- | ----------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Google Gemini** (recommended) | https://aistudio.google.com/apikey  | `GOOGLE_GENERATIVE_AI_API_KEY` | Free limits are per model and shown in AI Studio. Free-tier prompts may be used by Google to improve its products. Also powers embeddings. |
| Groq                            | https://console.groq.com/keys       | `GROQ_API_KEY`                 | Very fast, generous daily request limits; token-per-day limits are usually what you hit first.                                             |
| OpenRouter                      | https://openrouter.ai/settings/keys | `OPENROUTER_API_KEY`           | Many `:free` models. Low daily cap (about 50 requests) unless you buy a one-time small credit pack.                                        |
| Cerebras                        | https://cloud.cerebras.ai           | `CEREBRAS_API_KEY`             | Free tier terms have changed recently; check the console before relying on it.                                                             |
| Mistral                         | https://console.mistral.ai          | `MISTRAL_API_KEY`              | Free tier availability has changed recently; check before relying on it.                                                                   |

Free-tier limits change often. Check each provider's own rate-limit page rather than trusting any blog's numbers.

**Private repos and `LLM_CHAIN_PRIVATE`.** Free tiers (Gemini's included) may use your prompts to train or improve models. DevConnect never sends private repo code to the regular chains. Code from private repos is only reviewed by models listed in `LLM_CHAIN_PRIVATE`, which should contain only providers or paid plans whose terms say prompts are not used for training. Leave it empty and private repos are still analyzed, from metadata, languages, dependencies and activity, but no code is sent to an LLM.

**Embeddings are pinned.** `EMBEDDING_MODEL` and `EMBEDDING_DIMENSIONS` decide the vector size stored in the database. Don't change them casually: switching means re-computing every stored embedding (we'll have a script for that).

## 7. Inngest: background jobs (phase 2)

Inngest runs the slow work: GitHub analysis, embeddings, moderation, notification fan-out.

- **Local development needs no keys.** Keep `INNGEST_DEV=1` in `.env` and run the Inngest dev server with `pnpm dev:jobs` next to `pnpm dev`. Its dashboard at http://localhost:8288 shows every run and step.
- For production, sign up at https://www.inngest.com, create an app, and copy the **Event Key** into `INNGEST_EVENT_KEY` and the **Signing Key** into `INNGEST_SIGNING_KEY`. Both are in the Inngest dashboard (look under **Manage** or the environment's settings). Alternatively, install the Inngest integration from the Vercel Marketplace in phase 8 and it sets these for you.

## 8. Upstash Redis: cache and rate limits (phase 2)

1. Sign up at https://console.upstash.com and click **Create Database** (Redis).
2. Pick the region closest to your Supabase region.
3. On the database page, in the **REST API** section, copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

## 9. Resend: email (phase 6)

1. Sign up at https://resend.com and create an API key at https://resend.com/api-keys. Put it in `RESEND_API_KEY`.
2. **Caveat:** until you verify a domain you own, Resend only delivers to **your own account email**, from `onboarding@resend.dev`. That's fine for testing. For real users, add a domain under **Domains**, set the DNS records, and change `EMAIL_FROM` to an address on that domain.

## 10. Web push keys (phase 6)

Run once and copy the two keys:

```powershell
npx web-push generate-vapid-keys
```

Public key into `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, private key into `VAPID_PRIVATE_KEY`, and set `VAPID_SUBJECT` to `mailto:` plus your email.

## 11. Sentry and PostHog (optional)

- **Sentry** (errors): sign up at https://sentry.io, create a **Next.js** project, copy the **DSN** into `NEXT_PUBLIC_SENTRY_DSN`. Create an auth token under **Settings → Auth Tokens** (for source-map upload) and set `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` (the org and project slugs from the URL).
- **PostHog** (product analytics): sign up at https://posthog.com, open **Project settings**, copy the **Project API key** into `NEXT_PUBLIC_POSTHOG_KEY`. If you chose the EU region, change `NEXT_PUBLIC_POSTHOG_HOST` to `https://eu.i.posthog.com`.

## 12. Vercel: hosting (phase 8)

We'll do this together at deploy time:

1. Sign up at https://vercel.com with GitHub and import `Hirata-Origami/devconnect`.
2. Add every variable from `.env` under **Settings → Environment Variables**, changing `NEXT_PUBLIC_APP_URL` to the production URL.
3. Update the production URLs in Supabase (Site URL, Redirect URLs), Google (origins), the GitHub OAuth App and the GitHub App (homepage, callback, webhook URL becomes `https://<your-domain>/api/github/webhook`).

---

## When you're done with a phase

Tell me "phase 1 keys are in" (or whichever phase). I'll run the env check and the database migrations. Don't send the values themselves.
