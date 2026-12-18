# DealerDesk: technical stack (proposal for approval)

Status: **proposal, 18/12/2026.** Nothing here has been installed or built yet. Items marked **(new)** are additions to what is already in the repo.

## At a glance

| Layer | Choice | Why |
| --- | --- | --- |
| App | **React 18 + Vite**, JavaScript | Already in the repo. One web app serves Master, Admin and Executive, with screens chosen by role. |
| UI | **Tailwind CSS v4 + shadcn/ui**, lucide icons | Already in the repo, and the design system is built on it. |
| Routing | **React Router** | Already in the repo. Routes are guarded by role. |
| Forms | **React Hook Form + Zod** (new) | Fast forms with clear validation messages, for example "Chassis number must be 17 characters". |
| Tables | **TanStack Table** (new) | Sorting, filtering and paging for stock, enquiry and follow-up lists. |
| Dates | **date-fns** (new) | Service due dates and DD/MM/YYYY formatting. |
| Toasts | **sonner** via shadcn (new) | Feedback such as "Vehicle blocked". |
| Login | **Firebase Authentication** (email + password) | Each user carries their **role** (master / admin / executive) and **dealer ID** in their login token. |
| Database | **Cloud Firestore** | Live updates (a blocked vehicle disappears from everyone's list at once), and it scales per dealer. |
| Server logic | **Cloud Functions for Firebase**, Node.js (new) | Work the browser must not be trusted with: see below. |
| Files | **Cloud Storage for Firebase** (new) | Insurance policy and RC copies (PDF or photo). |
| Hosting | **Firebase Hosting** | HTTPS, CDN, and one-command deploys. |
| Region | **asia-south1 (Mumbai)** | Keeps dealer and customer data in India and close to users. |
| Tests | **Vitest** + React Testing Library, **Firebase Emulator Suite** for security-rule tests (new) | Proves that an Executive cannot read another Executive's data, and that one dealer cannot read another's. |
| Code quality | **ESLint + Prettier** (new) | Consistent code. |

## How the multi-dealer, role-based setup works

- **Data layout:** everything for a dealer lives under `dealers/{dealerId}/…` (customers, enquiries, follow-ups, bookings, vehicles, catalogue, services, notifications, activity log).
- **Firestore security rules** enforce the decisions in WORKFLOW.md on the server, not just in the screens:
  - A user can only reach their own dealer's data. Master can reach every dealer's.
  - An Executive can read and write only records where `ownerId` is themselves. They can read In stock vehicles, but not who another Executive's blocked vehicle is for.
  - The activity log can be added to but never edited or deleted.
  - A suspended or expired subscription makes the dealer read-only, then blocks it.

### Cloud Functions (server side)
| Function | Does |
| --- | --- |
| Create user | Admin adds an Executive. The function **enforces the limit of 5**, sets the role and dealer, and logs it. Master creates dealers and their first Admin the same way. |
| Move records | Admin moves a customer and everything under it to another Executive in one transaction, and writes the activity log entry with the reason. |
| On vehicle added | Finds *Needs vehicle* bookings for the same variant and colour, and notifies their Executives. |
| On retail | Creates the vehicle's services from its model's schedule, plus the *Insurance pending* task. |
| Daily job (early morning, IST) | Moves services to Due or Overdue and notifies their owners. Also sends reminders for insurance and registration still pending, enquiry follow-ups due, and subscription expiry. |
| Master access log | Records every time Master opens a dealer's data. |

## Environments
- **Two Firebase projects:** `dealerdesk-dev` for testing and `dealerdesk-prod` for live dealers.
- **Local development** runs against the Firebase Emulator Suite, so no real data is touched.

## Cost to be aware of
Cloud Functions and scheduled jobs need Firebase's **Blaze (pay-as-you-go) plan**, which needs a billing account. At this scale (a handful of dealers, 5 Executives each) usage should mostly stay inside the free monthly allowances, but a card is required and a budget alert should be set.

## Mobile
- **Now:** a responsive web app, installable on phones and tablets as a PWA.
- **Later:** an Android app built from the same code with Capacitor, if needed.

## Considered and not chosen
- **Supabase (Postgres):** better for complex reports, but Firebase is already set up in the repo, gives live updates out of the box, and v1 reports are simple counts and lists.
- **TypeScript:** safer, but the repo and design system are set up for JavaScript. Zod covers validation of data coming in.
