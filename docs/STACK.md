# DealerDesk: technical stack (proposal for approval, revision 2)

Status: **proposal, 18/12/2026. Revision 2: Supabase instead of Firebase, designed so we can later move to our own backend and add offline use.** Nothing has been installed or built yet. Items marked **(new)** are additions to the repo.

## Design goals
1. **Scalable:** many dealers on one system, each fully separated, with no rewrite as the number of dealers grows.
2. **Backend can be swapped:** today the app talks to Supabase. Later it should be able to talk to our own API server by changing one layer, not the screens.
3. **Ready for offline:** the next version may let a dealer work without internet. Today's data model and code must not block that.

---

## At a glance

| Layer | Choice | Why |
| --- | --- | --- |
| App | **React 18 + Vite**, JavaScript | Already in the repo. One web app serves Master, Admin and Executive, with screens chosen by role. |
| UI | **Tailwind CSS v4 + shadcn/ui**, lucide icons | Already in the repo, and the design system is built on it. |
| Routing | **React Router** | Already in the repo. Routes are guarded by role. |
| Server data in the app | **TanStack Query** (new) | Caching, loading and error states, retries. It can also keep data on the device, which is a first step towards offline. |
| Forms and validation | **React Hook Form + Zod** (new) | Zod schemas live in the shared domain layer (below), so the same rules can run in the app now and on our own server later. |
| Tables | **TanStack Table** (new) | Stock, enquiry and follow-up lists. |
| Dates, toasts | **date-fns**, **sonner** (new) | DD/MM/YYYY dates and due-date calculations; feedback messages. |
| Database | **Supabase Postgres** (new) | A standard relational database. Reports and joins are easy, and the data can move to any Postgres host later. |
| Login | **Supabase Auth** (email + password) | Each user's role and dealer come from a `profiles` table and are added to their login token. |
| Data security | **Postgres Row Level Security (RLS)** | The database itself enforces who can see what, whatever the app does. |
| Multi-step actions | **Postgres functions (RPC)** | Block vehicle, retail, move records: each runs as one all-or-nothing transaction. |
| Privileged server code | **Supabase Edge Functions** | Creating users (enforcing the limit of 5), which needs the secret admin key. |
| Due and overdue services | **Computed when read** (a database view using today's date in IST) | No scheduled jobs needed: a service shows as Due or Overdue the moment it is, with nothing to fail overnight. |
| Live updates | **Supabase Realtime** | A blocked vehicle leaves everyone's stock list at once. |
| Region | **Mumbai (ap-south-1)** | Data stays in India, close to users. |
| Hosting (web app) | **Vercel** or **Netlify** (static) | The app is a static build, so either works. To be decided when we deploy. |
| Tests | **Vitest** for app and domain code; **pgTAP** for RLS rules and actions (`scripts/db-test-local.sh` runs them on a local Postgres) | Proves an Executive can't read another Executive's data, and one dealer can't read another's. |
| Database changes | **Supabase CLI migrations** (SQL files in git) | Every database change is versioned and repeatable, locally, on dev and on production. |
| Code quality | **ESLint + Prettier** (new) | Consistent code. |

The existing Firebase setup (`src/lib/firebase.js`, the `firebase` package, `.env.example` keys) will be **removed**, once you approve that build step.

---

## How the app is layered (swappable backend)

The screens never talk to Supabase directly. They go through three layers:

```
Screens (features/*)          React pages and components
      │  use hooks
      ▼
Query hooks (features/*/hooks)    TanStack Query: caching, loading, errors
      │  call
      ▼
Data layer (data/)            ONE place that knows the backend
      ├── supabase/            ← today
      ├── http/                ← later: our own REST API
      └── local/               ← later: offline database on the device
      ▲
Domain (domain/)              Plain JavaScript business rules and Zod schemas.
                              No React, no Supabase. Reusable on a future server.
```

- **Data layer contract:** each entity has the same set of functions, whichever backend is used. For example `customers.list(filters)`, `customers.get(id)`, `customers.create(data)` and `bookings.blockVehicle(bookingId, vehicleId)`. The Supabase version maps them to tables and RPC calls. A future `http/` version maps the same functions to REST endpoints such as `GET /customers` and `POST /bookings/:id/block`. The screens don't change.
- **Choosing the backend:** a single setting, `VITE_DATA_PROVIDER=supabase`, picks which data layer is used.
- **Domain layer:** booking and service status rules, service schedule generation, and validation all live here as pure functions. This is the code we would reuse on our own Node server.
- **API-friendly data:** domain objects use plain, stable field names (`id`, `dealerId`, `ownerId`, `status`, …). The data layer converts between these and the database's `snake_case` columns, so they become the API's request and response shape later.

## Data model rules (for scale and offline)
- **Shared tables with a `dealer_id` column** on every row, plus RLS and indexes. This is the standard multi-tenant pattern, and it scales to thousands of dealers.
- **UUID ids created on the device** (`crypto.randomUUID()`). Records can then be created offline later without clashing.
- **Every table has** `created_at`, `updated_at`, `created_by`, `owner_id` (where relevant) and `deleted_at` (soft delete: nothing is ever truly deleted, which also suits the activity log and offline sync).
- **A `version` number on rows that can change**, so that edits made offline and synced later can be checked for conflicts.
- **Statuses are stored as text with checks**, not hidden in code, so any backend can read them.

## Offline: what "ready" means here
- **This version is online only**, but built on the rules above.
- **Next version:** add a sync engine that works with Supabase Postgres, for example **PowerSync** or **ElectricSQL**, chosen at that time. It keeps a local database on the device and plugs in as `data/local/`.
- **Some actions must stay online-only**, even then:
  - **Blocking a vehicle:** two Executives could block the same bike while offline.
  - **Creating users:** the limit of 5 must be checked on the server.
  - **Moving records:** this must be logged in one transaction on the server.

  The app will show these as "needs internet".

## Moving to our own backend later
- **The database stays:** Supabase is plain Postgres. Our own server (for example Node.js) can connect to the same database, or a copy (`pg_dump`). Tables, migrations, RLS and functions keep working.
- **The business rules move with us:** the `domain/` code can run on that server unchanged.
- **The app changes in one place:** we add `data/http/`, switch the setting, and the screens stay the same.

---

## Proposed folder structure

```
src/
  app/                  App shell: router, providers (Query, Auth), role guards
  domain/               Pure JS, no React or Supabase
    schemas/            Zod schemas: customer, enquiry, booking, vehicle, model, service…
    rules/              status transitions, service schedule generation, executive limit
    constants.js        roles, statuses
  data/
    index.js            picks the provider from VITE_DATA_PROVIDER
    contract.js         JSDoc description of every repository function
    mappers.js          snake_case ↔ camelCase
    supabase/           client.js + one file per entity (customers.js, bookings.js…)
  features/             One folder per module, each with pages/, components/ and hooks/
    auth/  dashboard/  catalogue/  stock/  customers/  enquiries/
    bookings/  retail/  services/  notifications/  users/
    activity-log/  master/          (dealers and subscriptions)
  components/
    ui/                 shadcn components (existing)
    layout/             AppLayout, AppSidebar (existing)
  lib/                  utils (cn, formatINR, date formatting)
supabase/
  migrations/           SQL: tables, RLS policies, functions (actions)
  functions/            Edge Functions (create-user…)
  tests/                pgTAP tests for RLS and functions
  seed.sql              demo dealer, catalogue and users for local development
docs/                   product, workflow, stack, design system
```

## Environments
- **Local:** the Supabase CLI runs a full local Supabase in Docker. Development and tests never touch real data.
- **Two hosted Supabase projects:** `dealerdesk-dev` and `dealerdesk-prod`, both in Mumbai.

## Cost: start on the free plan (decided 18/12/2026)
- **Initial stage:** both Supabase projects (`dealerdesk-dev` and `dealerdesk-prod`) use the **free plan**. The free plan allows two active projects, which is exactly what we need. Web hosting on Vercel or Netlify is also free.
- **Free plan limits to watch.** Confirm the current figures on supabase.com.
  - **Pausing:** a project with no use for about a week is paused, and has to be restored from the Supabase dashboard. Daily use by a real dealer keeps it active.
  - **No automatic backups:** we will run our own scheduled database export (`pg_dump` / `supabase db dump`) and keep the copies off Supabase.
  - **Small quotas:** limits on database size, bandwidth and Edge Function calls. The app has **no file uploads** (decided 18/12/2026), so it uses no file storage and the database stays small.
- **When to move to Pro:** at the first paying dealers, or as soon as a limit or the lack of backups becomes a risk. Moving is a plan change, with no code or data migration.

## Considered and not chosen
- **Firebase:** replaced at your request. Supabase's relational data suits reports and moving to our own backend.
- **Separate database schema per dealer:** stronger isolation, but much harder to run and migrate at scale. RLS on shared tables is the standard choice.
- **TypeScript:** the repo and design system are set up for JavaScript. Zod schemas plus JSDoc on the data contract give most of the safety. This could be revisited before building starts.
