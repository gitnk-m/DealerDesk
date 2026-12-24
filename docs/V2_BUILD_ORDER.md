# DealerDesk version 2: build order (proposal)

Status: **step 1 done and accepted by the owner, 24/12/2026. Step 2 (without printed receipts) built 24/12/2026, waiting for the owner to install its database part and test it.** Test site: <https://dealerdesk-v2.netlify.app>. Each later step gets its own approval first. What gets built is in [V2_PLAN.md](V2_PLAN.md) and [V2_SALE_MONEY.md](V2_SALE_MONEY.md).

## Keeping the live app safe
- Version 2 is built and tested against a **separate test database**, never the live one. Step 1 changes who can see and do what, which would break version 1 if run on the live database.
- The live app moves to version 2 once, in step 8, after a backup.
- Version 1 fixes keep coming into `v2` as they are made.
- The security rule in `public/_headers` lists the one database the app may reach. On `v2` it is the test project (`eofoshsjgzyeiskrazxk`). **At go-live (step 8), change it back to the live project (`axahxdibrskqxbwdbgaw`)**, or nobody can sign in.

## Steps

| # | Step | What the owner can check at the end | Needs |
|---|---|---|---|
| 1 | **Four logins:** Sale, Service and Backoffice roles, the new access rules, no customer ownership, staff names, receiving bikes by Sale and Backoffice | Sign in as each role and see only its screens; pick a staff name on an enquiry | None |
| 2 | **Bike sale money:** price breakup, receipts, exchange, balances, refunds and the Accounts screen | Take an advance, retail the bike, receive the balance, refund a cancelled booking | 1 |
| 3 | **Spare parts stock:** parts list, receiving, adjustments, stock history, low stock and the reorder list | Receive parts and see the stock and its history change | 1 |
| 4 | **Counter sales:** parts bills, walk-in customers, returns | Sell a part, print the bill, return it | 3 |
| 5 | **Workshop:** outside bikes, job cards, Under warranty checkbox, labour at billing, delivery | Take a bike from check-in to delivery and bill | 3, 4 |
| 6 | **Links:** job card closes the scheduled service, "came in" shortcut, bike service history | Close a job card and see the service marked Done | 5 |
| 7 | **Dashboard, bell and Master switch:** new cards and reminders per role, module on or off per dealer | Each role's dashboard | 2 to 6 |
| 8 | **Go live:** security and design review, trial run on a copy of the data, backup, merging Executive logins into Sale, switch-over | The live app on version 2 | All |

Every step includes database tests for its access rules and a browser check of its screens.

## Step 1 in detail

**Database** (new migration files; the existing ones are not edited)
- Roles become admin, sale, service and backoffice, with one active login of each per dealer.
- Access rules are rewritten from "own customers" to "by role".
- The actions for moving records and the Executive limit are retired. The old owner column stays as history.
- New table for staff names, with a link from enquiries and bookings.

**Server functions:** `create-user` and `reset-password` learn the new roles.

**App**
- `src/domain/constants.js`, `src/app/` (sign-in, routes, menu): the new roles and which screens each one sees.
- `src/data/`: customers, enquiries, bookings, retails, services and users.
- Screens: Users (becomes Logins, plus staff names), Customers, Enquiries, Bookings, Stock, Retail, Services, Catalogue, Dashboard, Activity and Master's dealer pages. Owner columns, executive filters and "move" actions go.

**Tests:** the tests in `supabase/tests/` that check Executive ownership are rewritten for the four roles.

**Choices made while building** (accepted by the owner, 24/12/2026)
- Sale and Backoffice can add a new vendor while receiving bikes. Only the Admin edits vendors and financiers.
- Correcting, removing or returning a bike to the vendor, and taking a bike back from a customer, stay with the Admin.
- The Catalogue screen is only for the Admin and Backoffice.
- Service sees the service call list and vehicle stock, but not enquiries, bookings, sale or customer records (so no Aadhaar or PAN).
- A staff name must be chosen on new enquiries and bookings once the Admin has added at least one name.
- The dashboard's "By executive" analysis is removed.

## Step 2 in detail (approved 24/12/2026)

Rules: [V2_SALE_MONEY.md](V2_SALE_MONEY.md).

**Database** (one new migration file)
- Sale amounts: ex-showroom, insurance, registration, accessories, discount, exchange, and down payment and finance amount for finance sales. The on-road price is worked out by the database.
- Receipts and refunds, numbered per dealer. They are never edited or deleted, only cancelled with a reason.
- Actions to record a payment, cancel a receipt, correct sale amounts and record a refund. Recording a retail also saves its amounts.
- Access by role: Sale adds booking advances and sees balances; Backoffice and Admin do everything; Service sees nothing.

**App**
- `src/domain/`: new access rules in `access.js`; a new file for price, balance and refund sums.
- `src/data/`: new payments file; amounts added to bookings and retails.
- New `src/features/accounts/`: Accounts screen (Balance due, Refund pending, Receipts), and the payment, cancel and refund dialogs. No printed receipts (owner, 24/12/2026).
- `src/features/retail/`: amounts in the Retail form; Price and payments section on the sale.
- `src/features/bookings/`: Add advance and receipts on the booking; refund note when cancelling.
- `src/features/dashboard/`, `src/app/` (menu and route), `src/features/activity/`: two new cards, the Accounts screen, new log entries.
- `supabase/seed/demo_motors.sql` and `supabase/scripts/clear_dealer_data.sql`: include amounts and receipts.

**Tests:** a new test file for the money rules and who can do what, plus browser checks.

**Details confirmed by the owner**
- Amounts are in whole rupees, no paise.
- Refunds get their own number series, and a wrong refund is cancelled with a reason, like a receipt.
- If the advance is more than the sale price, the retail is not saved until the amounts are corrected.
