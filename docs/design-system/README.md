# DealerDesk

The design system for **DealerDesk**, the dealer management app for two-wheeler showrooms by Trulle Tech. It is built on **shadcn/ui** (Radix + Tailwind), and this edition covers the **desktop web app** in the *Navy Command* direction: a navy sidebar, a light workspace, and orange for the one main action on each screen.

Every colour token here uses a shadcn variable name (`background`, `primary`, `sidebar`, …), so the values drop straight into `globals.css`.

## Principles

1. **One desk, one glance.** A manager should understand the showroom's state from the dashboard without scrolling: stat cards first, then the list that needs action.
2. **Orange means "do this".** `primary` is used for one button per view. Everything else is outline, ghost or navy.
3. **Status in words, not just colour.** Every badge says its state ("Booked", "In transit"). Colour supports the word.
4. **Built for the showroom floor.** Staff use it quickly and often on touch laptops. Controls are at least 40 px tall, with 48 px (`lg`) at the delivery desk.

## Voice and content

- Plain, short and in English, with Indian conventions: ₹ with lakh and crore grouping (₹ 12,40,000), dates as DD/MM/YYYY, mobile numbers as +91 98xxx xxxxx.
- Use the showroom's own words: *chassis no.*, *engine no.*, *PDI*, *booking*, *delivery*, *RTO registration*, *godown*.
- Buttons are verbs: *Add vehicle*, *Confirm delivery*, *Generate invoice*. Never just *Submit* or *OK*.
- Error messages say how to fix the problem: "Chassis number must be 17 characters."

## Colour

| Role | Token | Light |
| --- | --- | --- |
| Workspace | `background` | #F5F6F8 |
| Cards, tables | `card` | #FFFFFF |
| Text | `foreground` | #0F2A4A (brand navy) |
| Secondary text | `muted-foreground` | #4A5568 |
| Main action | `primary` | #C2410C |
| Sidebar | `sidebar` | #0F2A4A |
| Logo orange | `brand-orange` | #E8611A |

- `primary` is a deeper orange than the logo's #E8611A, so that white button text passes 4.5:1. Use `brand-orange` only for the logo, decorative fills and large text.
- For orange text on a light ground, use `brand-orange-deep` (#B4470F).
- Status colours come in pairs: `success` / `warning` / `info` for the background, each with its `-foreground` for the text.
- The dark theme follows the same roles on deep navy (from the *Night Shift* direction). In dark mode, `primary` is the full logo orange with near-black text.

## Typography

- **Space Grotesk** (`--font-display`) for page titles, KPI numbers and the logo.
- **Inter** (`--font-sans`) for all UI text. The default is 14/20.
- **Mono** (`--font-mono`) for chassis, engine and invoice numbers, so characters line up and 0/O are easy to tell apart.
- Both fonts load from Google Fonts. `components/bundle.css` imports them.

## Layout and spacing

- Desktop shell: a 248 px `Sidebar`, then the content area with 32 px (`space-8`) side padding and 24 px (`space-6`) between sections.
- Cards use 16 px (`space-4`) padding and 16 px gaps. Put stat cards in `repeat(auto-fit, minmax(200px, 1fr))`.
- Radii: `radius-md` 8 px for controls (shadcn `--radius`), `radius-lg` 12 px for cards, `radius-full` for badges and avatars.
- Shadows are rare. Cards rely on borders. `shadow-md` is only for popovers and dialogs.

## Iconography

Outline icons in the lucide style (shadcn's default set): 24 px grid, 2 px stroke, round caps, drawn at 18 px in navigation and 16 px in small buttons. Icons use `currentColor`. An icon-only button always has an `aria-label`.

## Logo

The horizontal wordmark appears in the app: **dealer** (Space Grotesk Bold, white on the sidebar) + **desk** (Regular, `brand-orange`). The stacked logo, monogram and print rules are in the DealerDesk brand guidelines PDF.

## Using it with shadcn/ui

1. `npx shadcn@latest init`, choosing the CSS-variables option.
2. Replace the `:root` and `.dark` blocks in `globals.css` with this system's colour tokens (for example `--primary: #c2410c;`). Tailwind v4 accepts hex directly; on Tailwind v3, convert them to HSL triplets.
3. Set `--radius: 0.5rem`.
4. Add the components you need: `npx shadcn@latest add button badge input card table sidebar sheet dialog dropdown-menu tabs`.
5. Follow the variant mapping in each component's guidelines here (for example, our `primary` is shadcn's `default`).

## Components

Button · Badge · Input · Card · StatCard · DataTable · Sidebar. The previews run on `window.DealerDesk` (React 18), and each has a guidelines note with its shadcn equivalent.

## Still to design

Built in the component gallery (`/ui`), December 2026: Dialog, Dropdown menu, Tabs, Date picker, Toast, Empty state. Still to design: the app screens themselves and the mobile layout (navigation on phones).
