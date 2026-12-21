# DealerDesk version 2: spare parts and workshop (draft for discussion)

Status: **draft, 20/12/2026; decisions added 21/12/2026.** This describes how version 2 would work, as workflow and screens only. Nothing is scheduled until the owner approves it. Section 6 lists what is decided and what is still open.

## 1. What version 2 adds

Three parts that work together:

1. **Spare parts inventory:** the dealer's own parts list, stock that goes up when parts arrive and down when they are sold or used, and alerts when a part runs low.
2. **Spare parts sales:** counter sales of parts to walk-in customers, each with a bill.
3. **Service records (workshop):** a **job card** for every bike that comes in for service or repair. It records the work done and the parts used, which come out of stock automatically.

They connect to version 1:

- **Bikes the dealer sold:** when one comes in, the job card links to the existing customer, the bike and its **service schedule**. Finishing the job card marks that scheduled service as **Done**, so nobody logs it twice.
- **Bikes sold elsewhere:** they get a simple bike and customer record. Over time they build a service history, and the customer becomes a possible sales lead.
- **Every bike builds a full service history:** scheduled services, extra repairs, parts fitted and kilometre readings, all on one timeline.

## 2. Workflows

### 2.1 Parts catalogue (set up by Admin)

- Each dealer builds its own parts list, the same way it builds its own bike catalogue.
- A part has:
  - **part number** (the maker's number, unique per dealer)
  - **name** (e.g. "Brake shoe set")
  - **category** (Engine, Brakes, Electricals, Body, Oils and lubricants, Accessories, Other)
  - **fits** (one or more models from the bike catalogue, or "all models")
  - **unit** (piece, set, litre)
  - **rack/bin location** (optional)
  - **reorder level**: when stock falls to this number, the part is "Low stock"
  - **selling price**: one current price, edited by Admin when it changes. Each bill keeps the price it was sold at, so old bills never change
- Parts can be hidden when no longer sold, but never deleted, so their history stays.

### 2.2 Parts arriving (stock in)

1. Parts arrive from a vendor (the same vendor list as bikes, which gains a "supplies parts" option).
2. Admin (or the parts person, if that role is added: see section 6) records a **parts receipt**: vendor, vendor's invoice number, date received, then one line per part with the quantity.
3. Stock goes up for each part. Every movement is kept in the part's **stock history** (in, sold, used on job card, returned, adjusted), so the current stock can always be explained.

**Corrections:** when a physical count doesn't match, or parts are damaged, Admin records an **adjustment** with a reason (count correction, damaged, lost, returned to vendor). Adjustments are written to the activity log. There is no separate stock-take screen; adjustments are enough.

### 2.3 Counter sale of parts

1. Open **New parts sale**. Add the customer by mobile number: an existing customer is found automatically, otherwise a name and mobile are entered. A sale without customer details is allowed: the bill shows **Walk-in customer**.
2. Add parts by searching part number or name. The screen shows stock in hand. Selling more than that is **blocked** until the missing receipt or an adjustment is entered.
3. Choose the payment: cash, UPI or card.
4. Save. This gives a **bill number** (per dealer, in sequence) and stock goes down. The bill is a **simple bill**, with parts, quantities, prices and the total but no GST breakdown, and it can be printed or shared.
5. **Returns:** a bill can take back some or all of its parts within a set number of days. The parts go back into stock, and the return is logged.

### 2.4 Service: the job card

**1. Bike comes in (check-in)**
- Search by **registration number, chassis number or mobile number**.
  - **Found, sold by this dealer:** shows the customer, the bike, the next scheduled service (e.g. "2nd free service, due 14/01/2027") and the service history.
  - **Found, serviced here before (sold elsewhere):** shows its history.
  - **Not found:** add it as an outside bike. **Registration, chassis and engine numbers are all required**, plus the model (from the catalogue or typed in), colour, and the customer's name and mobile.
- Open a **job card** with:
  - **kilometre reading**
  - **job type**: Free service, Paid service, Repair, Accident, Warranty
  - **customer's complaints**: typed, one per line
  - **promised date and time**
  - Mechanics are **not recorded** on the job card.
- If a scheduled service is due or overdue, the job card is linked to it automatically. The person at the desk can change this.

**2. Work in progress**
- **Work done:** lines such as "General service", "Brake adjustment", "Clutch cable replaced", each with a labour charge (or none for free work).
- **Parts used:** chosen from the parts list, and they come out of stock when added. Using more than the stock in hand is **blocked**, the same as at the counter. A part taken off the job card goes back into stock.
- **Notes for the customer:** e.g. "Front tyre wearing out, change within 1,000 km".
- **Status:** Open → In progress → Ready for delivery.

**3. Delivery (closing)**
- Bill the customer for the parts and labour that aren't free, with a **simple bill** (no GST breakdown).
- Record the payment.
- Mark the job card **Delivered**. It can't be changed after that, except by Admin, and that change is logged.
- If it was linked to a scheduled service, that service becomes **Done**, with the date and kilometre reading from the job card.
- The bike's next service due is shown on the delivery slip.

**Walk-in only:** there are no service appointments in version 2. Customers are called from the Services list and come in when they can.

**Customer calls stay as they are:** the Services screen from version 1 still lists who to call. It gains a "came in" shortcut that opens a job card for that bike.

### 2.5 Low stock and reorder

- Parts at or below their reorder level show on the Parts screen ("Low stock" tab), on the Dashboard and as a daily bell reminder for the Admin (and the parts person, if there is one).
- **Reorder list:** a printable or shareable list of low-stock parts, grouped by vendor, for placing orders by phone or WhatsApp. Ordering inside the app is not planned for version 2.

## 3. Screens (pages)

New items in the sidebar, as a new **Workshop and parts** group:

| Screen | Who | What it shows and does |
|---|---|---|
| **Workshop** (job cards) | Admin, service staff | **Tabs:** Open, In progress, Ready, Delivered (last 30 days), All. Search by registration, chassis, mobile or job card number. **New job card** is the screen's one orange button and starts the check-in search. Tapping a job card opens its panel: bike, customer, complaints, work, parts, totals, status buttons and history. |
| **Job card panel** (inside Workshop) | Same | The working view of one job card: add work, add parts, move status, deliver, print or share. Phone friendly, so a mechanic can update it on the floor. |
| **Bike service history** (inside the bike and customer panels) | Everyone who can see that customer | One timeline per bike: sold on, each job card (date, km, job type, work, parts), scheduled services done or skipped, and calls logged. |
| **Parts** | Admin, parts staff (others view only) | **Tabs:** All parts, Low stock, Hidden. Search by part number or name, with filters for category and the model it fits. Shows stock, reorder level and location. **Add part** is the orange button. Tapping a part opens its panel: details, models it fits and stock history. |
| **Receive parts** (dialog from Parts) | Admin, parts staff | Vendor, invoice number, date, and lines of part + quantity, with an "add another line" option. |
| **Parts receipts** (tab or list in Parts) | Admin, parts staff | Past receipts by date and vendor. Opens a receipt to see its lines. |
| **Stock adjustment** (dialog from a part) | Admin only | Quantity up or down, with a reason. Logged. |
| **Parts sales** | Admin, parts and counter staff | List of bills (today, this week, all), searchable by bill number, customer or mobile. **New parts sale** is the orange button. Each bill opens with its lines, payment, print or share, and return. |
| **Reorder list** (from Parts → Low stock) | Admin, parts staff | Low-stock parts grouped by vendor, ready to print or share. |
| **Workshop settings** (in Manage) | Admin | Job types, common work lines with their usual labour charge, part categories and the bill or job card number format. |

**Changes to existing screens:**

- **Dashboard:** new cards for Bikes in workshop (open job cards), Ready for delivery, Parts low stock and Parts sales today. The admin's "This month" section adds job cards closed and parts sold.
- **Services:** the "came in" shortcut opens a job card. Done services show their job card number.
- **Vehicle stock and Customers:** the bike and customer panels gain a **Service history** section.
- **Vendors:** a "supplies parts" mark, and parts receipts on the vendor's panel.
- **Bell:** a daily reminder for low-stock parts. For staff, also job cards promised for today but not ready.
- **Activity log:** new kinds of entry: Parts (received, adjusted, sold, returned) and Workshop (job card opened, delivered, reopened by Admin).
- **Master:** turn the Workshop and parts module on or off per dealer, as part of the subscription.

## 4. Who can do what (proposal)

| Action | Admin | Executive (sales) | Service staff (new role?) | Parts staff (new role?) |
|---|---|---|---|---|
| Set up the parts list and workshop settings | Yes | No | No | No |
| Receive parts | Yes | No | No | Yes |
| Adjust stock | Yes | No | No | No |
| Sell parts at the counter | Yes | No | No | Yes |
| Open and work on job cards | Yes | No | Yes | View |
| Deliver a job card and take payment | Yes | No | Yes | No |
| Reopen a delivered job card | Yes | No | No | No |
| See a bike's service history | Yes | Own customers | Yes | No |

Version 1's rule that executives see only their own customers stays for sales. Workshop staff need to see any bike that comes in, so service history would be visible to the workshop whoever owns the customer. This is still open: see section 6.

## 5. Links between the parts

```
Parts receipt ──(stock in)──► Part stock ◄──(stock out)── Parts bill (counter)
                                   ▲
                                   └──(stock out)── Job card ──► Scheduled service: Done
                                                       │
Customer ── Bike (sold here, or outside bike) ─────────┘
```

**How a bike that comes in is matched**

1. **Registration number:** checked against sold bikes (version 1 sales) and bikes serviced before. This is the quickest match, because it's on the number plate.
2. **Chassis number:** used when the registration isn't known yet (a new bike) or doesn't match.
3. **Mobile number:** shows every bike linked to that customer, so the desk picks the right one.
4. **No match:** add it as an outside bike, under an existing customer (found by mobile) or a new one.

**Matching rules**
- **Sold here:** the job card links to the sale, so the customer, the bike and its service schedule all come from version 1.
- **The bike has a new owner:** the desk can attach the bike to a different customer, for example someone who bought it second-hand. The original sale stays as it was, and the change is logged.
- **The same customer in sales and service:** there is one customer record, found by mobile number, so parts bills, job cards and sales all show on one customer panel.

**Other links**
- One bike can have many job cards. A job card belongs to one bike and one customer.
- A scheduled service can be closed by at most one job card.
- Stock is always the sum of its movements: received, sold, used on job cards, returned and adjusted.

## 6. Decisions and open questions

### Decided (21/12/2026)

| # | Question | Decision |
|---|---|---|
| 1 | Money in the app | **Everywhere.** Version 2 keeps money amounts for parts bills and job cards, and **also adds them to bike bookings and sales** (for example price, down payment and finance amount). This reverses version 1's "no money amounts" rule, so the bike-sale money details need their own plan. |
| 2 | Kind of bill | **Simple bill first:** parts, labour and total, without a GST breakdown. The tax invoice stays in Tally or the maker's system for now. |
| 3 | Mechanics on job cards | **Not recorded.** |
| 4 | Walk-in parts customers | **Allowed**, and the bill shows "Walk-in customer". |
| 5 | Using more than the stock shown | **Blocked** until the receipt or an adjustment is entered. |
| 6 | Outside bikes | **Registration, chassis and engine numbers** are all required. |
| 7 | Parts prices | **One current price per part.** Bills keep the price they were sold at. |
| 8 | Service appointments | **Walk-in only** for now. |
| 9 | Stock count | **Adjustments are enough**, with no stock-take screen. |
| 10 | "Bike ready" messages | **Later**, with the SMS/WhatsApp work. Staff call from the job card for now. |

### Still open

- **New roles (to discuss later):** whether to add Service and Parts staff logins, or a combined Workshop role. The question includes whether they count toward the 5-executive limit, and whether workshop staff may see any bike's service history whatever customer owns it. Section 4's table stays a proposal until then.
- **Warranty jobs:** whether marking the job type "Warranty" is enough, or whether claims with the maker (claim number, status) need tracking.
- **Money in bike sales:** what amounts to keep (ex-showroom price, discounts, accessories, insurance and registration charges, down payment, finance amount), and whether payments are tracked as receipts.
- **Printed job card:** whether an A4 job card print is needed, which the brand guidelines mention.

## 7. Not in version 2 (unless decided otherwise)

- Ordering parts from vendors or the maker inside the app (the reorder list is shared by hand).
- Barcode scanning.
- Online payments.
- Accounts and Tally export.
- GST tax invoices (simple bills first).
- Service appointments.
- Stock-take screen.
- Mechanic pay or incentives.
- The storage-saving items discussed on 20/12/2026: activity log retention, cleaning up old notifications and reviewing unused indexes. These would be planned separately, together with moving to the Supabase Pro plan and backups.
