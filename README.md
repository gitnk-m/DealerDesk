# DealerDesk

Dealer management app for two-wheeler showrooms: catalogue, vehicle stock, enquiries, bookings, retail paperwork and service follow-ups, all in one place. Sold to dealers as a yearly subscription.
By **Trulle Tech**.

## Stack

- **Vite + React 18** (JavaScript / JSX, no TypeScript)
- **Tailwind CSS v4** + **shadcn/ui** (JS mode, `components.json` has `"tsx": false`)
- **Supabase** (Postgres + Auth, free plan), reached only through `src/data/` so the backend can be swapped later
- **TanStack Query**, **React Router**, **lucide-react** icons

Full details: `docs/STACK.md`. Workflow and decisions: `docs/WORKFLOW.md`.

## Getting started

```bash
npm install
cp .env.example .env.local   # add the Supabase project URL and publishable (anon) key
npm run dev                  # http://localhost:5173
```

`npm run build` creates the production build in `dist/`. Without `.env.local` the app opens a login screen that says it isn't connected yet. The component gallery is at `/ui`.

Only the project URL and the publishable (anon) key go in `.env.local`. Never put the database password or the service_role / secret key in the app.

## Database

- `supabase/migrations/`: tables, row-level security, and the actions (RPCs) that change statuses. Every dealer's rows are kept apart by `dealer_id`.
- `supabase/functions/create-user/`: Edge Function that creates Admin, Sale, Service and Backoffice logins.
- `supabase/tests/`: pgTAP tests (dealer isolation, access by role, booking/retail/service workflow).

Run the database tests on a local PostgreSQL 16 with pgTAP and `pg_prove` installed:

```bash
su postgres -c "bash scripts/db-test-local.sh"
```

## Project structure

```
src/
  app/                    App shell: routes, auth session, role guards, navigation
  domain/                 Plain JS rules: roles, status labels, subscription access
  data/                   The only layer that talks to the backend (provider chosen by VITE_DATA_PROVIDER)
    supabase/             Supabase implementation
  features/               Screens, one folder per area (auth, dashboard, master, ...)
  components/ui/          Design-system components (see /ui gallery)
  components/layout/      AppLayout (sidebar, phone menu, subscription banner), AppSidebar
  pages/                  Component gallery, placeholders, not found
  index.css               DealerDesk theme tokens, fonts, animations
supabase/                 Migrations, Edge Function, database tests
scripts/                  Local helper scripts
docs/
  brand/                  DealerDesk brand guidelines PDF
  design-system/          tokens.json, brand book, component guidelines
```

## Design system: Navy Command

The navy sidebar, light workspace and orange primary action come from the **DealerDesk design system**. All colours are shadcn CSS variables in `src/index.css`, so new shadcn components pick them up automatically:

```bash
npx shadcn@latest add dialog dropdown-menu tabs sheet
```

Rules worth knowing (full guidelines in `docs/design-system/`):

- **One orange button per screen.** `<Button>` (default) is the main action. Use `outline`, `ghost` or `navy` for everything else.
- `primary` is `#C2410C`, a little deeper than the logo orange `#E8611A`, so white text stays readable. The logo orange is kept for the logo and decoration.
- Status badges: use `<StatusBadge status="in_stock" />`; labels come from `src/domain/statuses.js`.
- Fonts: Space Grotesk for titles and numbers (`font-display`), Inter for the UI, mono for chassis and invoice numbers.
- Money: `formatINR(1240000)` gives `₹ 12,40,000`.
- Dark mode: add `class="dark"` to `<html>`.
