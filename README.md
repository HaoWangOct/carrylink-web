# CarryLink

**Someone is flying your way.**

[Live demo](https://carrylink-web.vercel.app/) · [GitHub repository](https://github.com/HaoWangOct/carrylink-web)

CarryLink is a multilingual marketplace prototype connecting travelers and senders between China and Germany. It turns a Figma concept into an interactive web experience, showcasing product flows, responsive design and frontend engineering with Next.js, React, TypeScript and Tailwind CSS.

> **Demo only:** Trips, matches and orders use sample data. Reloading the page resets the marketplace demo state. This prototype does not provide real transactions, payments, identity verification or delivery services. Do not enter real passwords, identity documents or sensitive information. The account demo API is disabled on public hosting.

The screenshots show the November 2026 deployment. The [December progress record](docs/progress/2026-12-15-demo-journeys.md) describes the guest experience in this working version.

![CarryLink desktop homepage](docs/images/home-desktop.png)

## Features

- English, Chinese and German language switching across desktop, tablet and mobile layouts.
- Route search with linked country and city selections and shareable search URLs.
- Browse all published sample trips, inspect trip details and compare departure dates, weight and volume against search values.
- Traveler flows for creating, editing, pausing and resuming demo trips.
- Sender flows for entering item requests, reviewing matches and confirming demo orders.
- Registration and login UI prototypes, with the complete simulated account flow available only in local development.
- Form validation, keyboard-accessible dialogs and responsive navigation.

<details>
<summary>Mobile preview</summary>

<img src="docs/images/home-mobile.png" alt="CarryLink mobile homepage" width="320" />

</details>

## Run locally

Requires Node.js 22.13+ and npm. The showcase version requires no database, payment keys or third-party accounts.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Start with the homepage search, then try creating a trip or an item request. The first example departure is three days after the server's UTC date. Sample dates stay fixed during client navigation. Reloading starts a fresh demo. A shared search URL keeps its explicit date, while the sample inventory can change.

| Page | Route |
| --- | --- |
| Homepage and route search | `/` |
| Match results | `/matches` |
| All published demo trips | `/matches?view=all` |
| Traveler dashboard | `/dashboard` |
| Create a trip | `/trips/new` |
| Create an item request | `/requests/new` |
| Demo order review | `/orders/review` (open from match results) |
| Demo order details | `/orders/[id]` (open after creation; reset on reload) |
| Account UI | `/signup`, `/login` (simulation by default in development, private login when configured, guest shortcuts in the public build) |

## Optional local development

- [PostgreSQL verification](docs/database/local-development.md) covers disposable fixtures, conditional capacity updates, overlapping writers and consistency checks.
- [Supabase development accounts](docs/database/private-accounts.md) enable private trip and request drafts at `/account` in loopback development. They use their own PostgreSQL database. The marketplace remains a separate demo.
- [Order sandbox](docs/database/order-sandbox.md) connects explicitly shared test trips to database matching, two-party confirmation, payment exercises, handover codes, messages and disputes. See [P1 verification](docs/progress/2026-12-17-p1-order-sandbox.md).
- [Development evidence and limitations](docs/progress/2026-12-16-p0-accounts-capacity.md) distinguish local checks from hosted verification.

## Stack and structure

Next.js 16 App Router · React 19 · strict TypeScript · Tailwind CSS 4 · Playwright Core.

```text
src/app/          Pages, layouts and local demo API
src/components/   Responsive UI and form components
src/content/      Translations, cities and sample data
src/mock/         In-memory marketplace state and matching logic
src/auth/         Account flow contracts and validation
src/server/auth/  Separate demo and Supabase providers
src/server/db/    Local PostgreSQL clients and transaction handling
src/server/drafts/  Private draft validation and persistence
scripts/          Validation scripts
docs/             Architecture, decisions and task records
```

Inter is self-hosted with `next/font/local`; see its [font license](src/app/fonts/OFL.txt). Exact dependency versions are recorded in `package-lock.json`.

## Validation

```sh
npm run lint
npm run typecheck
npm run build
```

With the development server running, use a separate terminal for browser checks:

```sh
npm run test:browser
```

Browser checks use an existing Chrome, Edge or Chromium installation. Set `CHROME_PATH` if needed; the script does not download a browser. Coverage includes 1440, 768, 390 and 320 px layouts, language switching, keyboard dialogs, search, traveler and sender flows, and demo orders. Reports and original screenshots are written to the ignored `artifacts/` directory.

For the full local regression suite, run `npm run build` first. In separate terminals start `npm run start -- --port 3301` with the default account mode and `CARRYLINK_AUTH_MODE=demo npm run start -- --port 3300` on loopback only. Then run the following checks.

```sh
BASE_URL=http://127.0.0.1:3301 npm run test:browser
BASE_URL=http://127.0.0.1:3301 node scripts/check-corrections.mjs
node scripts/check-auth-server.mjs
UNAVAILABLE_BASE_URL=http://127.0.0.1:3301 node scripts/check-auth.mjs
```

## Live demo and deployment

Visit [carrylink-web.vercel.app](https://carrylink-web.vercel.app/).

The application retains Next.js server routes and cannot be hosted directly as source on GitHub Pages. See the [deployment guide](docs/deployment.md) for the Vercel setup.

The public demo needs no environment secrets or database connection. Do not set `CARRYLINK_AUTH_MODE=demo` or enable local database diagnostics. The account demo API also restricts access to local hosts, so account services being unavailable on the public site is expected.

## Design and future work

Design reference: [CarryLink Figma Make](https://www.figma.com/make/UlMimbPJrGzAYss4ohiJyd/), historical reference node `0:1`. The showcase preserves the existing interface and operating boundaries.

Public account activation, published inventory, payments, messaging, handover and dispute handling remain future work. Operating a real service requires explicit business, privacy, customs and financial decisions; the prototype does not establish approved policies.

Project history: [frontend interactions](docs/progress/2026-09-10.md) · [account flows](docs/progress/2026-09-11-account-onboarding.md) · [architecture decisions](docs/decisions/README.md). Historical engineering records retain their original languages.
