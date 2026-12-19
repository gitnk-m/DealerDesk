# DealerDesk: product brief (draft)

Status: **draft for discussion**, December 2026. Section 1 records what exists today. Sections 2 to 5 were early proposals: the agreed business workflow is in [WORKFLOW.md](WORKFLOW.md), which replaces them where they differ.

---

## 1. What we have

### Product definition (from the brand guidelines and README)
- **What:** a dealer management app for **two-wheeler showrooms**. It covers vehicle stock, sales and bookings, deliveries and reports, so the showroom runs from a single desk.
- **Tagline:** "Your showroom, in one place." By **Trulle Tech**, Arani, Tamil Nadu.
- **Users:** dealer principals and owners, showroom managers, sales and delivery staff.
- **Feel:** trustworthy (money and stock are involved), modern (clean SaaS look), fast (busy showroom floor, touch laptops).
- **First customer, as the sidebar shows:** GN Ragav Motors.

### Code (`main`, 1 commit)
| Area | State |
| --- | --- |
| Stack | Vite + React 18 (JS), Tailwind v4, shadcn/ui, React Router, lucide icons |
| Backend | Firebase Auth + Firestore initialised from `.env.local`. **Not connected**: there are no keys and no reads or writes |
| Layout | Navy sidebar + top search bar (search does nothing yet) |
| Routes | Dashboard, Vehicle stock, Sales & bookings, Deliveries, Customers, Reports, Settings |
| Screens | **Vehicle stock** layout only (KPI tiles, stock table, today's deliveries), with placeholder data. Every other page is an empty placeholder |
| Components | Button, Badge, Input, Card, Table, StatCard, Logo |
| Helpers | `formatINR()` with lakh/crore grouping |
| Not present | Auth screens, roles, forms, dialogs, data model, tests, deployment |

### Design system (`docs/design-system/`, brand PDF)
- "Navy Command" theme: navy `#0F2A4A` sidebar, light workspace, one orange (`#C2410C`) main action per screen. Dark mode tokens exist.
- Space Grotesk for headings and numbers, Inter for the UI, mono for chassis, engine and invoice numbers.
- Indian conventions: ₹ 12,40,000, DD/MM/YYYY dates, +91 mobiles, showroom vocabulary (chassis no., engine no., PDI, godown, RTO).
- Controls are at least 40 px tall (48 px at the delivery desk). Statuses always appear as words.
- **Not yet designed:** dialog, dropdown, tabs, date picker, toast, empty state, booking form, invoice screens, mobile layout.
- The brand deliverables also mention an **Android app**, **A4 invoice and job card** print templates, and a **Tamil** font fallback.

---

## 2. What we want: proposed vehicle lifecycle

This is the core of the product. Every screen is a view of a vehicle or a booking somewhere along this path:

```
Ordered from OEM → In transit → Received at godown → PDI done → In stock
      → Booked (advance paid) → Invoiced → Insured → RTO registered → Delivered
```

Proposed screens per stage:
- **Vehicle stock:** receive vehicles (GRN), record PDI, search and filter by model, colour and status, and see the stock value.
- **Sales & bookings:** create a booking with customer, model and colour, price breakup, advance, finance or cash, and exchange. Allot a chassis to it, then invoice it.
- **Deliveries:** a checklist covering payment cleared, insurance, RTO/HSRP and accessories fitted, then confirm delivery.
- **Customers:** contact details plus booking and vehicle history.
- **Dashboard:** today's numbers and what needs action, such as overdue deliveries and ageing stock.
- **Reports:** sales by model and salesperson, stock ageing, collections.
- **Settings:** showroom details, model and price master, users and roles.

## 3. Proposed core data (Firestore collections)
- `models`: OEM, model, variant, colours, ex-showroom price, GST rate, and RTO/insurance defaults
- `vehicles`: chassis no., engine no., model and colour, status, location (showroom or godown), received date, PDI
- `customers`: name, mobile, address, ID details
- `bookings`: customer, model and colour, allotted vehicle, price breakup, payments, finance, exchange, salesperson, status
- `payments`: receipts against bookings (cash, UPI, finance disbursement)
- `deliveries`: checklist, date, staff
- `users`: role (owner, manager, sales, delivery, accounts)

## 4. Open questions (need answers)
1. **Scope of the first release.** Which screens must work for GN Ragav Motors on day one?
2. **Brands.** Is it a single-OEM showroom or multi-brand? This decides how the model master is built.
3. **Branches.** Is it one showroom (plus a godown), or several branches and sub-dealers?
4. **Users and roles.** Who logs in, and what should each role be blocked from (for example, sales can't see cost or margin)?
5. **Money.** Do we need GST tax invoices and receipts generated in the app, or is billing done elsewhere (Tally, OEM DMS) so we only track it? Is a Tally export needed?
6. **Finance and exchange.** Do we track financer, down payment, EMI and hypothecation, and exchange vehicle valuation?
7. **RTO and insurance.** Do we only track status, or also store the documents and numbers (registration no., policy no.)?
8. **Service and workshop.** The brand pack mentions job cards. Is service in scope, and if so, when?
9. **Platform.** Desktop web first. When should mobile or Android come in, and does it need to work offline?
10. **Language.** English only for now, with Tamil later?
11. **Existing data.** Is current stock and customer data in Excel or another system that needs importing?
12. **Hosting.** Firebase project owner, region, and whether it is one app per dealer or one multi-dealer SaaS.

## 5. Out of scope (proposed, for now)
Spares and accessories inventory, full accounting, OEM DMS integration, WhatsApp/SMS messaging, and online payments.

## 6. Later versions
- **Dropped sales follow-ups:** a list of every sales follow-up that was dropped (for example enquiries marked lost, or follow-ups not done), so they can be reviewed later. Details to be agreed. *(Asked for 19/12/2026, planned for a later version.)*
