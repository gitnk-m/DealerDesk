# DealerDesk version 2: build order (proposal)

Status: **steps 1 to 4 done and accepted by the owner (24 and 25/12/2026), with receipt numbers typed by hand. Price changes by Service and while receiving are done and accepted (25/12/2026). Step 5, the workshop, is done and accepted (25/12/2026). Step 6, the links, is done and accepted (25/12/2026). Step 7, the dashboard, bell and Master switch, and the redesigned Admin's dashboard are done and accepted (26/12/2026). Step 8, go live, is proposed and waiting for approval.** Test site: <https://dealerdesk-v2.netlify.app>. Each step gets its own approval first. What gets built is in [V2_PLAN.md](V2_PLAN.md) and [V2_SALE_MONEY.md](V2_SALE_MONEY.md).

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

**Added while testing** (approved 25/12/2026): the sidebar has collapsible categories, and the user menu always stays in view.

## Step 3 in detail (approved 25/12/2026)

Rules: [V2_PLAN.md](V2_PLAN.md), sections 2.1, 2.2 and 2.5. Selling parts is step 4 and using them on job cards is step 5.

**Database** (one new migration file)
- Parts: part number (unique per dealer), name, category, models it fits, unit, rack location, reorder level, selling price. Hidden, never deleted.
- Parts receipts with their lines, and one stock history for every movement. Stock is always the sum of that history and can't go below zero.
- Vendors gain a "supplies parts" mark.
- Actions to receive parts, cancel a wrong receipt and adjust stock, all written to the activity log.

**Who can do what**

| Action | Admin | Sale | Service | Backoffice |
|---|---|---|---|---|
| See parts, stock and prices | Yes | No | Yes | Yes |
| See receipts and the reorder list | Yes | No | Yes | Yes |
| Receive parts | Yes | No | Yes | Yes |
| Add, edit and hide parts | Yes | No | Only add, while receiving | Yes |
| Change prices (Service since 25/12/2026) | Yes | No | Yes | Yes |
| Adjust stock, cancel a receipt | Yes | No | No | No |

**App**
- `src/domain/`: access rules, and a new file for part categories, units and checks.
- `src/data/`: new parts file; "supplies parts" on vendors.
- New `src/features/parts/`: Parts screen (All parts, Low stock, Receipts, Hidden), the part panel with its stock history, and the add, receive, adjust and cancel dialogs.
- `src/features/vendors/`: the "supplies parts" mark.
- `src/app/` (menu and route) and `src/features/activity/`: the Parts link and new log entries.
- `supabase/seed/demo_motors.sql` and `supabase/scripts/clear_dealer_data.sql`: include parts.

**Tests:** a new test file for the stock rules and who can do what, plus browser checks.

**Details confirmed by the owner**
1. Service can add a new part while receiving, with its price; editing stays with Backoffice and Admin.
2. Adding a part asks for the quantity already on the shelf, so the first stock can be entered without a receipt.
3. The reorder list is copied as text for WhatsApp, grouped by the vendor who last supplied each part. No printing.
4. Selling prices are whole rupees. Quantities are whole numbers, except litres, which can be like 0.8.
5. Receipts record quantities only, not what the dealer paid.
6. Low stock cards on the dashboard and the bell reminder come in step 7.
7. Settled while building: Service can't add a new vendor (Backoffice or Admin does). The same vendor invoice can't be entered twice. A receipt can't be cancelled once some of its parts are gone. The unit of a part can't change once it has stock history. Receiving parts marks the vendor as supplying parts.
8. **Sale does not see spare parts** (owner, 25/12/2026, after trying it).

## Receipt numbers typed by hand (built and accepted 25/12/2026)

The owner's change to step 2, so paper receipts can be checked with the team.

- Each dealer's Admin chooses in Accounts, **Receipt numbers**: the app gives the number (as before), or it is typed from the paper receipt. Changing it affects only new payments.
- A typed number is used once. After a receipt is cancelled, its number can be typed again.
- **Missing numbers** in Accounts (Admin and Backoffice) lists the gaps between the first and last typed number. A cancelled receipt is not a gap. Numbers after the last one typed can't be known to be missing.
- The receipts list shows the number only for dealers who type it. Inside the sale it always shows.
- Refunds are always numbered by the app.

## Step 4 in detail (approved 25/12/2026)

Rules: [V2_PLAN.md](V2_PLAN.md), section 2.3 and decisions 2, 4, 5, 7 and 13. Parts used on job cards are step 5.

**Database** (one new migration file)
- Parts bills with their lines, numbered per dealer. Each line keeps the price it was sold at.
- Returns against a bill, with a reason. Bills and returns are never edited or deleted.
- Two new kinds of stock movement: sold and returned by customer. Selling more than the stock is refused.
- Actions to save a bill and take parts back, both written to the activity log.

**Who can do what**

| Action | Admin | Sale | Service | Backoffice |
|---|---|---|---|---|
| See parts bills | Yes | No | Yes | Yes |
| Make a bill | Yes | No | Yes | No |
| Take parts back | Yes | No | Yes | No |

**App**
- `src/domain/`: access rules, and the bill sums and checks.
- `src/data/`: new parts bills file.
- New `src/features/parts-sales/`: Parts sales screen (Today, This week, All) with totals by payment method, the New parts sale form, the bill panel and the return dialog.
- `src/features/parts/`: sold and returned entries in the stock history, linked to the bill.
- `src/app/` (menu and route) and `src/features/activity/`: the Parts sales link and new log entries.
- `supabase/seed/demo_motors.sql` and `supabase/scripts/clear_dealer_data.sql`: include parts bills.

**Tests:** a new test file for the bill and return rules and who can do what, plus browser checks.

**Details confirmed by the owner**
1. Bills are not printed. **Copy bill** gives the text for WhatsApp.
2. Bill numbers are made by the app or typed from a paper bill book: the same choice per dealer as receipts, set separately on Parts sales, with its own missing numbers list.
3. Parts can be returned within 7 days; after that only the Admin can take them back.
4. The bill is paid in full when it is made, by cash, UPI or card. No credit.
5. No discount: the price comes from the parts list and can't be changed on the bill.
6. The customer is found by mobile number, a new one is saved with name and mobile, or the bill is for "Walk-in customer". Service sees only the name, not the customer's record.
7. A wrong bill is corrected by returning all its parts, with a reason. There is no separate cancel.
8. This money shows on the Parts sales screen. Accounts stays for bike sales.
9. Settled while building: amounts are rounded to whole rupees per line (0.8 litre at ₹ 425 is ₹ 340). Hidden parts can't be sold. If a price changes while a bill is being made, the app asks to check the new total. Once a bill is returned in full, its typed number can be used again. The sidebar groups Spare parts and Parts sales under **Parts**.
10. **Faster forms for many parts** (owner, 25/12/2026, after trying step 4): New parts sale and Receive parts have one search box and a slim row per part, with the other fields and the total beside the list. On phones they take two steps. At the counter Enter adds a part with quantity 1, and once more adds one; on a delivery the quantity is typed next. With parts on the list, only Cancel or the X closes the form.

## Price changes by Service and while receiving (approved and built 25/12/2026)

Built before step 5. This replaces "Service can only add, while receiving" in step 3 for prices only.

- **Database** (`20261225000400_part_prices.sql`): a new access rule, change part prices, for Admin, Service and Backoffice; an action that changes only the price; receiving parts can also carry a new price per part. Every change goes to the activity log with the old and new price, and which login made it.
- **App:** `src/domain/access.js`; `src/data/supabase/parts.js` and its contract; `src/features/parts/`: a Price box on every row of Receive parts, filled with the app's price, and a Change price button on the part for Service.
- **Tests:** price rules and who can change them, plus browser checks.
- The new price is the selling price for every bill from then on. Old bills keep theirs. It stays if the receipt is cancelled later.
- Prices on bills and job cards still can't be changed for one customer.
- Editing a part's other details and hiding it stay with Admin and Backoffice.

## Step 5 in detail (approved 25/12/2026)

Rules: [V2_PLAN.md](V2_PLAN.md), sections 2.4 and 5, and decisions 2, 3, 5, 6, 8, 13, 16 and 19. Closing the scheduled service, the "came in" shortcut and the bike's service history on other screens are step 6.

**Database** (one new migration file)
- Outside bikes: registration, chassis and engine number, make and model, colour and their customer. Bikes sold here are used as they are.
- Job cards, numbered per dealer: bike, customer, kilometres, type, complaints, promised date and time, status, work lines, notes, labour, total and payment.
- Parts on a job card, with the price on the day and the Under warranty mark. They leave the stock when added and come back when taken off.
- Actions to find a bike, open a job card, work on it, mark it ready, deliver, cancel and reopen. Opening, delivering, cancelling and reopening go to the activity log.

**Who can do what**

| Action | Admin | Sale | Service | Backoffice |
|---|---|---|---|---|
| See job cards and their bills | Yes | No | Yes | Yes |
| Open, work on and deliver a job card | Yes | No | Yes | No |
| Cancel a job card before delivery | Yes | No | Yes | No |
| Reopen a delivered job card | Yes | No | No | No |

**App**
- `src/domain/`: access rules, and the job card types, statuses, sums and checks.
- `src/data/`: new job cards file.
- New `src/features/workshop/`: Workshop screen (In the workshop, Open, In progress, Ready, Delivered), check-in, the job card and the delivery form.
- `src/features/parts/`: the search and rows from the parts forms are used again; job card entries in the stock history.
- `src/app/` (menu and route) and `src/features/activity/`: the Workshop link and new log entries.
- `supabase/seed/demo_motors.sql` and `supabase/scripts/clear_dealer_data.sql`: include outside bikes and job cards.

**Tests:** a new test file for the job card, stock and bill rules and who can do what, plus browser checks.

**To confirm with the owner**
1. Workshop bills and parts bills: one number series (one bill book), or one each? Suggested: one series, following the same Bill numbers setting.
2. The bill is paid in full at delivery, by cash, UPI or card. No credit. A total of zero needs no payment.
3. No discount. Labour is typed at delivery and can be zero, for every type including Free service.
4. A bike can have only one job card in the workshop at a time.
5. A job card opened by mistake is cancelled with a reason, and its parts go back into stock.
6. When the Admin reopens a delivered job card, it goes back to Ready and is delivered again with the same bill number.
7. An outside bike's chassis number can be 6 to 20 letters and digits, as older bikes have shorter ones than 17.
8. If a bike has a new owner, the desk chooses another customer at check-in. The original sale stays as it was.

**Small additions while building**

- A **Cancelled** tab next to Delivered, with the reason, so a cancelled job card can still be looked up.
- Reopening a delivered job card asks for a reason, like cancelling. It is kept in the activity log.
- The job card shows the bike's earlier visits (date, type and kilometres).
- **Copy bill** on a delivered job card copies the bill as text for WhatsApp.
- A reopened job card can't be cancelled, because it already has a bill number.
- Demo data has eight sample job cards and two outside bikes. It only loads for a dealer with no data, so the test dealer does not get them.

## Step 6 in detail (approved 25/12/2026)

Rules: [V2_PLAN.md](V2_PLAN.md), sections 2.4, 3 and 5. It joins the workshop to the service call list and shows each bike's history.

**What the owner will see**

- **Job card and scheduled service:** the check-in form and Edit details get a **Scheduled service** field for bikes sold here, such as "2nd free service, due 14/01/2027".
- **Delivery marks it Done**, with the job card's delivery date and kilometres. The service then shows its job card number.
- **Services screen:** a **Came in** button on an open service opens the check-in form with the bike, customer and service filled in.
- **Service history** on the bike panel (Vehicle stock) and the customer panel: sold on, job cards, services done or skipped, and calls, on one timeline.
- **Copied bill:** ends with the bike's next service due, if there is one.

**Database** (one new migration file)
- A link from the job card to the scheduled service; at most one job card that isn't cancelled per service.
- Opening, editing, delivering, cancelling and reopening a job card keep the service in step. Logging a call and taking a bike back from a customer respect the link.
- Finding a bike also returns its open scheduled services. A new action returns a bike's history, with what each login may see.

**App**
- `src/domain/jobCards.js`, `src/data/` (job cards, services, contract).
- `src/features/workshop/`: the Scheduled service field, the link on the job card, and opening check-in for a given bike.
- `src/features/services/`: Came in, "In the workshop" and the job card number.
- `src/features/stock/VehicleSheet.jsx`, `src/features/customers/CustomerSheet.jsx`, and one new shared history component.
- `supabase/seed/demo_motors.sql`, and `supabase/scripts/clear_dealer_data.sql` if the delete order changes.

**Tests:** a new database test file, plus browser checks per role and on a phone.

**Confirmed by the owner**
1. The service is filled in by itself only for **Free service** and **Paid service** job cards, when one is due or overdue. Other types start with None. The desk can choose any open service or None.
2. While the bike is in the workshop, its linked service leaves the **To call** list and the daily reminder, and shows "In the workshop". Cancelling the job card brings it back.
3. When the Admin reopens a delivered job card, the service is open again until it is redelivered.
4. **Service done** in Log call stays, for services done elsewhere, but can't be used while a job card holds that service. The same goes for **Skipped**.
5. **Sale** sees dates, kilometres, type and work done in the history, but no parts and no amounts.
6. Job cards delivered before this step are not linked to a service. They still show in the history.

**Small choices while building**

- When more than one service is due, the oldest one is filled in, first of the same type (free or paid) as the job card.
- The copied bill shows the bike's next service that is not past its date.
- If a customer returns a bike to the dealer, its cancelled services stay cancelled, also when an old job card is reopened.
- Services whose bike is in the workshop are counted under the Services heading and found in All services.

## Step 7 in detail (approved and built 25/12/2026)

Rules: [V2_PLAN.md](V2_PLAN.md), sections 2.5 and 3.

**What the owner will see**

- **Dashboard, a "Workshop and parts" row** for Admin, Service and Backoffice: **Bikes in workshop** (and how many are late), **Ready for delivery**, **Parts low stock** (and how many are out of stock), **Parts sales today** (bills and amount). Each opens its screen at the right tab.
- **Today's work for Service** gains two lists: **Promised today** (late ones first) and **Ready for delivery**, each with a call button.
- **This month for the Admin** adds **Job cards delivered** and **Parts sold**, compared with last month like the other figures.
- **Bell, once a day:** parts low in stock (Admin, Service, Backoffice), and bikes promised for today or late but not ready (Admin, Service).
- **Master:** a **Workshop and parts** switch on each dealer's page. Off hides Workshop, Spare parts and Parts sales with their cards and reminders, and the "Came in" button. The database refuses them too.

**Database** (one new migration file)
- A setting per dealer, and an action for Master to change it, written to the activity log.
- The access checks for workshop and parts also look at the setting, for reading and for writing.
- The daily reminder gains its two new kinds.

**App**
- `src/features/dashboard/`: the cards, the two lists and This month; `src/domain/analysis.js` for the month's figures.
- `src/features/notifications/`: links for the two reminders.
- `src/features/master/` and `src/data/`: the switch.
- `src/app/`: menu, routes and access follow the switch.

**Tests:** a new database test file for the reminders and the switch, plus browser checks per role, with the switch on and off, and on a phone.

**Confirmed by the owner**
1. The switch is **on** for every dealer at first, existing and new. Master turns it off where it isn't part of the subscription.
2. Switching it off deletes nothing. Switching it on again brings everything back.
3. Master can't switch it off while bikes are in the workshop: those job cards are delivered or cancelled first.
4. While it is off, a bike's service history still shows its old job cards with date, kilometres, type and work, but no parts and no amounts.
5. **Parts sold** is counter sales less returns, plus the parts charged on delivered job cards. Labour is not in it.
6. **Parts sales today** is counter sales only, before returns.
7. Backoffice gets the cards but not the two work lists, as it doesn't work on job cards.

**Small choices while building**

- On the Service dashboard, Services to call and the four new cards stand in one row without a heading, as they are all its own work.
- Switching off also removes that day's low-stock and promised-bike reminders from the dealer's bells.
- A login that is already open follows the switch the next time its page is loaded. The database refuses it at once.
- The switch is written to the activity log as Settings, where the dealer's Admin sees it too.
- Master still reads a dealer's workshop and parts records while they are switched off.

## The Admin's dashboard (approved and built 25/12/2026)

Asked by the owner after step 7: include the workshop in the charts, show totals only, and take less space. A first idea with tables was turned down; cards and charts were chosen, without refunds.

**What the Admin sees**

- **Sales and accounts:** Follow-ups due, Bookings waiting, Paperwork pending, Balance due. **Service and parts:** Services to call, In workshop, Ready, Low stock, Parts sales. Refund pending is only in Accounts.
- **This month:** the six figures in one row.
- **Charts:** Sales and workshop per month, Enquiry funnel, Workshop and parts income (parts and labour by type of job, and counter sales less returns), Stock in showroom by brand with bikes sold and job cards, and three rings: How customers paid, Paperwork, Lost enquiries.
- Single models are no longer on it; Vehicle stock has them.

**Rules**
1. The period applies to the charts, except the six-month one. Stock counts are always today's.
2. Bikes sold elsewhere count in the job card totals, but under no brand.
3. While Master has Workshop and parts switched off, its cards and charts are gone and Services to call moves to the first group.
4. Sale, Service and Backoffice keep their dashboards.

**How it works**

- `admin_dashboard()` counts everything in the database and sends only totals. `dashboard_search()` answers the search box, from 6 letters or digits. Both are in `20261225000800_admin_dashboard.sql`, tested in `22_admin_dashboard.test.sql`.
- The three financiers with the most bikes are named when there are more than four; the rest are "Other financiers".

## Step 8 in detail: go live (proposed 26/12/2026, not yet approved)

Three parts, each with its own approval. The live app and its data are not touched before part C.

**Part A: get ready**
- Security review of everything new in version 2: what each login can read and change, the switch, and the two server functions. Design review of every screen, on a computer and a phone. Findings are listed first; fixes follow the owner's yes.
- One file with all 11 database files of version 2, in order, that runs completely or not at all.
- A check file that only reads. It lists anything that would stop the move, such as a dealer with more than one active Executive, and gives counts to compare before and after. It shows dealer names and numbers, no customer details.
- The security rule in `public/_headers` is written from the site's own database address when it is built, so the live site and the test site can't get each other's.
- A new branch, `live`. The live site is built only from it, and the test site stays on `v2`. A change reaches the dealers only when it is moved to `live` after approval.
- `PRODUCT.md` and `WORKFLOW.md` brought up to version 2, with a one-page guide for each login.

**Part B: trial run**
- First on made-up version 1 data, on Claude's own database.
- Then on a copy of the live data, in a separate Supabase project that only the owner opens and deletes afterwards. No customer data goes to the test project or into the chat.
- Compare the counts, sign in as each login, and time how long the move takes.

**Part C: the switch, on an evening after closing**
1. In version 1, each dealer's Executives are merged into one: move their customers to one and disable the others. That one becomes the Sale login.
2. Everybody stops working in DealerDesk.
3. Back up the live database.
4. Run the check file, then the one file, then the check file again, and compare.
5. Update the two server functions, `create-user` and `reset-password`.
6. Point the live site to the `live` branch and publish.
7. Sign in as each login and try the main screens.
8. Each Admin adds the Service and Backoffice logins. Master switches Workshop and parts off where it isn't part of the subscription.

**If something goes wrong:** before dealers start working again, restore the backup and publish version 1 again. After that, problems are fixed in version 2, as going back would lose the new work.

**What dealers will notice**
- Sale no longer does insurance, registration or service calls. Those are with Backoffice, and Service for the calls.
- Sales made in version 1 have no price, so they show no balance until the price is entered.
- Parts start empty: each dealer adds its parts with the stock it has.

**To answer first**
1. Do real dealers already use the live app, with real customers in it?
2. Is the live Supabase project on the Free or the Pro plan? It decides how the backup and the copy are made.
