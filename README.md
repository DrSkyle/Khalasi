# Microbus Khalasi — Kathmandu Conductor Simulation

A side-cutaway 2D pixel-art life and conductor simulation set aboard a bustling Kathmandu microbus (Kalanki ↔ Koteshwor), designed exclusively for **landscape mode** and backed by **Supabase** + **Cloudflare Workers**.

## Landscape-Only Play

Microbus Khalasi enforces horizontal landscape gameplay across mobile phones, tablets, and desktop viewports:
- Web app manifest (`public/manifest.webmanifest`) declares `"orientation": "landscape"` and `"display": "standalone"`.
- Any portrait viewport (`height > width`) automatically pauses the simulation and displays a full-screen rotate-to-landscape guard (`src/components/LandscapeGuard.tsx`) with an optional Fullscreen + Screen Orientation lock trigger.
- Touch controls automatically appear on touchscreens even when held in landscape orientation.

## Supabase Setup

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Apply the SQL migration in [`supabase/migrations/20261208000000_khalasi_leaderboard.sql`](supabase/migrations/20261208000000_khalasi_leaderboard.sql):
   - Via Supabase CLI:
     ```bash
     npx supabase link --project-ref <YOUR_PROJECT_REF>
     npm run db:push
     ```
   - Or paste the SQL file directly into the **Supabase SQL Editor** and run it.
3. Copy your **Project URL** (`https://<ref>.supabase.co`) and **Service Role Key** (`service_role` / secret key) from **Project Settings → API**.
   - Row Level Security (RLS) is enabled on both leaderboard tables so clients cannot forge scores directly; all writes go through server-side anti-cheat validation in Cloudflare Workers.

## Cloudflare Workers Setup & Deployment

This project deploys both the Vite SPA (`dist/`) and the `/api/*` leaderboard API via **Cloudflare Workers with Static Assets** (`wrangler.jsonc` + `worker/index.ts`).

### Option A: Deploy via Wrangler CLI

```bash
npm install
npx wrangler login
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npm run cf:deploy
```

### Option B: Automatic Deploys via GitHub Actions

Add the following repository secrets in GitHub (**Settings → Secrets and variables → Actions**):
- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with **Workers Scripts: Edit** permission
- `CLOUDFLARE_ACCOUNT_ID` — Your Cloudflare Account ID

Every push to `main` runs typechecking, unit tests, production build, and `wrangler deploy` via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). Make sure `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured as secrets on your `khalasi` Worker in the Cloudflare Dashboard (or via `npx wrangler secret put`).

## Local Development

```bash
# Node/Express + Vite dev server (supports .env with SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY, DATABASE_URL, or local JSON fallback)
npm run dev

# Local Cloudflare Worker + Static Assets preview (copy .dev.vars.example -> .dev.vars)
npm run cf:dev

# Typecheck, tests & production build
npm run lint
npm test
npm run build
```
