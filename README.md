# SAPP II e-Voucher Management Information System

Web system for the Ministry of Agriculture's SAPP II programme. It is used to register and verify farmers, issue input vouchers and record the hand-over of fertilizer and seed at agro-dealer counters.

**Current version: Stage 1 — Foundation.**

## What is in Stage 1

| Area | Pages |
|---|---|
| Layout | Sidebar with every menu section, top bar (season, office, light/dark theme, user menu), sign-in page |
| Locations | Regions, Districts, EPAs, Sections, Traditional Authorities, GVHs, Villages (with filters, search, CSV export, add / edit / delete) |
| Vouchers | Seasons (only one active at a time), Packages (with their inputs) |
| Administration | Users, Roles & Permissions (17 modules × roles, 40 action permissions), Office branding (donor name, colours, logo, PDF header) |
| Audit | Audit log of every sign-in and change — who, when, which record, IP address and session. The database refuses edits and deletions of audit entries. |
| Dashboard | Location coverage and daily system activity (the verification dashboard comes in Stage 2) |

Menu items for later stages are visible and marked **S2 … S7**; they open a page saying what is planned.

### Roadmap

| Stage | Content |
|---|---|
| 1 | Foundation (this version) |
| 2 | Beneficiaries — PMU list import, farmer groups, farmers, matching, transfers, verification dashboard |
| 3 | Vouchers — numbering, allocation, pair members, voucher sheets (PDF) |
| 4 | Redemption — agro-dealers, selling points, redemption portal, identity check, redemptions |
| 5 | SMS — templates (English / Chichewa), outbox, provider connection, delivery log, SMS health |
| 6 | Reports — district reach, voucher funnel, dealer scorecard, validation pipeline |
| 7 | Biometrics — universal fingerprint scanner bridge (configurable URL), fingerprint desks, phone apps |

## Running it

### Option A — GitHub Codespaces (nothing to install)

1. On the repository page, click **Code → Codespaces → Create codespace on main**.
2. Wait for setup to finish (it installs packages, creates the database tables and builds the pages).
3. In the terminal, run `npm run db:seed`. **Write down the administrator password it prints** — it is shown once.
4. Run `npm start`. Codespaces opens the system in your browser (port 3000).
5. Sign in with `admin@example.org` and the password from step 3.

### Option B — your own computer

Requirements: Node.js 20 or newer and PostgreSQL 14 or newer (or Docker).

```bash
cp .env.example .env          # then edit DATABASE_URL if needed
docker compose up -d          # starts PostgreSQL (skip if you have your own)
npm install
npm run setup                 # creates tables, loads starting data, builds pages
npm start                     # http://localhost:3000
```

`npm run setup` prints the administrator password. To choose it yourself, set `SEED_ADMIN_PASSWORD` in `.env` before running it.

For development with automatic reload: `npm run dev`.

### Useful commands

| Command | What it does |
|---|---|
| `npm run db:migrate` | Creates or updates database tables (safe to run again) |
| `npm run db:seed` | Loads starting data into an **empty** database |
| `npm run build` | Builds the web pages into `web/dist` |
| `npm start` | Starts the server |
| `npm test` | Runs the unit tests |
| `npm run typecheck` | Checks TypeScript types |

## Starting data

The seed loads one office (IFAD), the roles Admin, Dealer, Enumerator, Mne, Officer and Smallholder ICT Officer with the access shown on the Roles page, the 3 regions and 7 districts, the 2026/27 season and its package (NPK 23:10:5 + 6S + 1Zn 50 kg, UREA 50 kg, Maize OPV 5 kg).

EPAs, sections, TAs, GVHs and villages are **samples only**, and all user names are invented. Replace them with the official lists before real use. Do not put real beneficiary data in this repository.

## Project layout

```
server/            Node.js API (TypeScript, run with tsx)
  migrations/      SQL files, applied in order by npm run db:migrate
  routes/          API endpoints (auth, users, roles, branding, audit, generic resources)
  resources.ts     Definitions of the simple tables (locations, seasons, packages)
  permissions.ts   The 17 modules and 40 action permissions
  seed.ts          Starting data
web/
  src/             React app (pages, components, styles)
  logo-sapp.svg    Placeholder logo: replace with the official SAPP II logo (same file name)
scripts/           Build and development scripts
.devcontainer/     GitHub Codespaces setup (Node 22 + PostgreSQL 16)
```

## Security notes

- Passwords are stored as scrypt hashes; sign-in is blocked for 15 minutes after 5 failed attempts.
- Sessions use an HttpOnly cookie and last 12 hours. Set `COOKIE_SECURE=true` when serving over HTTPS.
- Every API endpoint checks the user's role permissions on the server; hiding a menu item is not the only protection.
- Requests that change data must come from the system's own pages (cross-site requests are refused).
- The last active administrator cannot be removed or disabled.
- Logos: the IFAD logo is uploaded on the Branding page; replace `web/logo-sapp.svg` with the official SAPP II logo.
