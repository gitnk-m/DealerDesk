# DealerDesk

Dealer management app for two-wheeler showrooms: vehicle stock, sales and bookings, deliveries and reports, all in one place.
By **Trulle Tech**.

## Stack

- **Vite + React 18** (JavaScript / JSX, no TypeScript)
- **Tailwind CSS v4** + **shadcn/ui** (JS mode, `components.json` has `"tsx": false`)
- **Firebase** (Auth + Firestore), configured by environment variables
- **React Router**, **lucide-react** icons

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in your Firebase keys
npm run dev                  # http://localhost:5173
```

`npm run build` creates the production build in `dist/`.

## Project structure

```
src/
  index.css               DealerDesk theme: shadcn colour tokens (light + dark), fonts, radius
  lib/utils.js            cn() helper, formatINR() for ₹ lakh/crore formatting
  lib/firebase.js         Firebase init (skipped until .env.local is filled)
  components/ui/          shadcn-style components: button, badge, card, input, table
  components/layout/      AppLayout (sidebar + top bar), AppSidebar
  components/Logo.jsx     Horizontal wordmark
  components/StatCard.jsx KPI tile
  pages/VehicleStock.jsx  Sample screen at /stock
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
- Status badges: `success` (In stock, Delivered), `warning` (Booked), `info` (In transit).
- Fonts: Space Grotesk for titles and numbers (`font-display`), Inter for the UI, mono for chassis and invoice numbers.
- Money: `formatINR(1240000)` gives `₹ 12,40,000`.
- Dark mode: add `class="dark"` to `<html>`.
