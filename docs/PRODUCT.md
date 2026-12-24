# DealerDesk: product brief

Status: **version 1 built, December 2026.** It is live at <https://dealerdesk-trulle.netlify.app/> and with the first dealer for testing. The agreed business rules are in [WORKFLOW.md](WORKFLOW.md), the technical stack is in [STACK.md](STACK.md), and the next version is planned in [V2_PLAN.md](V2_PLAN.md).

---

## 1. What DealerDesk is
- **What:** a dealer management app for small **two-wheeler showrooms**. It covers enquiries, stock, bookings, retail, paperwork and service follow-up, so the showroom runs from a single desk.
- **Tagline:** "Your showroom, in one place." By **Trulle Tech**, Arani, Tamil Nadu.
- **First customer:** GN Ragav Motors.
- **Feel:** trustworthy, modern and fast on a busy showroom floor. It works on computers and phones.
- **Model:** one multi-dealer service (SaaS). Each dealer's data is kept fully separate by the database.

> **On the `v2` branch:** step 1 of version 2 (four logins) is built but not live. It replaces the Executive role with Sale, Service and Backoffice, and removes customer ownership. See [V2_BUILD_ORDER.md](V2_BUILD_ORDER.md). The tables below describe version 1, the live app.

## 2. Who uses it
| Role | What they do |
| --- | --- |
| **Master** (Trulle Tech) | Adds dealers and their first admin, and manages subscriptions. Opening a dealer's data is logged, and the dealer does not see these entries. |
| **Admin** (dealer owner or manager) | Sees the whole dealership. Sets up the catalogue, vendors, financiers and users (up to 5 executives), moves records between executives, returns bikes, and reads the activity log and the dashboard analysis. |
| **Executive** (sales staff) | Works only on their own customers, enquiries, bookings, sales and services. |

## 3. What version 1 does
| Area | What is built |
| --- | --- |
| **Sign-in** | Email and password. There is no self sign-up; the admin resets staff passwords. |
| **Catalogue** | Each dealer builds its own: brands, models (with their free-service schedule) and variants with colours. |
| **Vendors and stock** | Bikes are received from a named vendor with chassis and engine numbers. Stock tabs: In showroom (In stock and Booked), Retailed, All stock. A bike can be returned to the vendor. |
| **Enquiries** | Customer, interest and follow-ups with next dates. An enquiry is closed as booked or lost (with a reason). |
| **Bookings** | A booking waits for a bike, a matching bike is booked for it, then it is retailed or cancelled. |
| **Retail** | Cash or finance (with financier), invoice number, and the customer and nominee details needed for insurance and RTO (address, pincode, guardian, date of birth, Aadhaar, PAN, second mobile, nominee, RTO code). |
| **Paperwork** | Insurance, then registration, tracked to Complete. The registration number must start with the RTO code. |
| **Customer return** | Admin only. It ends reminders and cancels pending services. |
| **Services** | A service schedule is made from the model when a bike is retailed. Calls are due and overdue by date. |
| **Notifications** | An in-app bell for follow-ups, paperwork and services that are due. |
| **Dashboard** | Summary counts and This month (compared with the same days of last month) for everyone. Executives get Today's work. Admins get Analysis (sales per month, enquiry funnel, lost reasons, after-retail status, top models, cash and finance, by executive, stock age). Stock in showroom by brand and model. |
| **Activity log** | Who did what, kept permanently, for the admin. Sign-ins are not logged. |

**Not in version 1 (decided):** money amounts, prices and invoices; in-transit stock; file uploads; more than one showroom per dealer; spare parts and workshop job cards (planned for version 2); WhatsApp or SMS; Tamil.

## 4. How it is built (summary)
- **App:** React 18 and Vite, Tailwind v4 and shadcn/ui, following the "Navy Command" design system in `docs/design-system/`.
- **Backend:** Supabase (Postgres, Auth, Edge Functions) in Mumbai. Row-level security in the database enforces dealer and executive separation. Every status change runs through a checked server action.
- **Hosting:** Netlify, as a static site.
- **Tests:** database tests (pgTAP) for every rule and action, and browser checks with sample data.

## 5. Open items
- **Existing data:** current stock and customers will be imported once the real data is available. Otherwise the dealer enters them in the app.
- **Security and design review:** findings and fixes are tracked in [REVIEW.md](REVIEW.md).
- **Later versions:**
  - Spare parts and workshop (see [V2_PLAN.md](V2_PLAN.md)).
  - A list of dropped sales follow-ups for review (asked for 19/12/2026).
  - A dark theme switch (the design system has one; the app doesn't offer it yet).
