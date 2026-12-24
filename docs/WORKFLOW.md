# DealerDesk: business workflow (draft for approval)

Status: **draft, December 2026. The open questions were answered on 18/12/2026; see section 11.** This covers *what happens in the business* and who does it. Screen-by-screen app flow comes next, once this is approved.

> **Version 2:** the rules here about Executives, record ownership, moving records and the Executive limit apply to version 1 only. Version 2 uses four logins instead; see [V2_PLAN.md](V2_PLAN.md) section 4.

---

## 1. Who uses DealerDesk

DealerDesk is sold to dealers on a **yearly subscription**. Each dealer is a separate account (tenant), and one dealer never sees another dealer's data.

| Role | Who | Can do |
| --- | --- | --- |
| **Master** | Us (DealerDesk / Trulle Tech) | Create and manage dealer accounts, the subscription (plan, start and end dates, renew, suspend, **Executive limit**) and each dealer's first Admin. **Can open any dealer's data** for support. Every time Master opens a dealer's data, it is logged; only Master can see these entries. |
| **Admin** | Dealer owner or manager | Everything inside their dealership: vehicle catalogue and service schedules, vendors, financiers, stock, users (add and disable Executives, up to the limit), **all** customers, enquiries, bookings, retails and services, **moving records between Executives**, reports, cancellations, and the activity log. |
| **Executive** | Dealer sales or service staff | Works **only on their own records**: create customers and enquiries, log follow-ups, make bookings, block vehicles, record retail, enter insurance and registration details, and log service follow-ups. **Cannot see other Executives' customers, enquiries, bookings or services.** Cannot manage users or the catalogue, delete records, cancel a retail or reassign records. |

- **One dealer = one showroom.** There are no branches.
- **Executive limit:** each subscription sets a maximum number of active Executives: **5 for now**, which Master can change per dealer later. This limits misuse and keeps load predictable. A disabled Executive frees a slot only after their records are moved to someone else.
- **No money in this version.** There are no prices, booking amounts, payments or invoice amounts anywhere in the app.

### Subscription lifecycle (Master side)
```
Trial / Active → Expiring (warnings 30, 7, 1 days before, and once in grace) → Grace (read-only, 7 days) → Suspended (login blocked) → Renewed → Active
```

---

## 2. Vehicle catalogue (set up by Admin)

```
Manufacturer → Model → Variant
```
- **Manufacturer:** for example, any OEM the dealer sells. A dealer can sell several brands.
- **Model:** belongs to one manufacturer. **Creating a model asks for its service schedule** (see section 7).
- **Variant:** belongs to a model, for example Drum / Disc / Connected.
- **Colour is NOT part of the catalogue.** It is typed in when a vehicle is received. The app suggests colours already used for that variant, so the same variant can arrive in any number of colours without setting them up first.

---

## 3. Vendors and vehicle stock

### Vendors (set up by Admin)
Small showrooms don't get bikes straight from the manufacturer: they buy from **vendors** (sub-dealers and distributors), and each bike can come from a different vendor.

- The Admin keeps the dealership's **vendor list**: name, contact person, mobile, city, GSTIN (optional) and notes. Each dealer has their own list.
- A vendor is not tied to a manufacturer: any vendor can supply any bike.
- A vendor that is no longer used can be hidden from the list. Vehicles already received from it keep showing its name.
- No money: the app does not record purchase prices or payments to vendors.

### Vehicle stock
Each physical vehicle is one record: **chassis no., engine no., manufacturer / model / variant, colour, vendor, received date**.

When a vehicle is received, the **vendor is required** and is picked from the dealer's vendor list (a new vendor can be added from the same screen by an Admin).

```
In stock → Booked (held for a booking) → Retailed (sold)
            ↑            │
            └────────────┘  booking cancelled → back to In stock
```

Vehicles appear in stock only once they are **in the showroom**. There is no transit or ordered status.

Executives see every **In stock** vehicle, so they can block one. A vehicle Booked or Retailed by another Executive shows only its status, never the customer.

**Stock screen tabs** (*approved 22/12/2026, built*): **In showroom** (In stock and Booked: every bike physically here; opens first), **Retailed**, and **All stock** (everything, including bikes returned to the vendor). Each tab shows its count.

**Wording** (*decided 22/12/2026*): a bike held for a booking is called **Booked** on screen (it was "Blocked"), and a booking with a bike is **Vehicle booked**. The action that holds a bike is still called *Block*.

When a vehicle is added to stock, the app checks for bookings in **Needs vehicle** with the same variant and colour and **notifies** the user, so they can block it right away (see section 5).

### Returning a vehicle to the vendor (rare) — *approved 19/12/2026, built with the Stock screen*
Sometimes a bike goes back to the vendor it came from (wrong variant or colour sent, damage on arrival, or the vendor takes it back).

- **Admin only.** Only a vehicle that is **In stock** can be returned. A Booked vehicle must first be released from its booking.
- The Admin enters the **return date** and a **reason** (required). The vendor is the one the vehicle came from; it can't be changed here.
- The vehicle leaves stock with the status **Returned to vendor**. Its record stays, so the history is never lost, and the return is written to the activity log.
- If the same bike (same chassis no.) comes back later, it is received again as normal: the old record stays as history.

```
In stock → Returned to vendor   (Admin, with date and reason)
```

---

## 4. Customer and enquiry

1. **Create customer:** name, mobile, address and optional details. The customer **belongs to the Executive who created it**. The mobile number is unique per dealer: if it already belongs to another Executive's customer, the app says *"This customer is handled by another executive. Ask your Admin."* and shows no details.
2. **Create enquiry** for that customer: interested model / variant / colour, source (walk-in, phone, referral and so on), assigned Executive, and **next follow-up date**.
3. **Log follow-ups:** each call or visit adds a log entry (date, note, outcome) and sets the next follow-up date. The follow-up list shows what is due today and what is overdue.
4. An enquiry ends in one of these:
   - **Booked:** continue to section 5
   - **Lost:** with a reason (bought elsewhere, price, postponed, and so on)

```
Open ──follow-up──▶ Open ──▶ Booked
                       └────▶ Lost (reason)
```

---

## 5. Booking

Created from an enquiry: **variant + colour wanted, booking date, expected delivery date**. No amounts are recorded.

When the booking is saved, the app checks stock for an **In stock** vehicle of that variant and colour:
- **Available:** the user picks the chassis and **blocks** it. Booking status becomes **Vehicle booked**.
- **Not available:** booking status becomes **Needs vehicle**. When a matching vehicle is added to stock, the app notifies the user to block it.

```mermaid
stateDiagram-v2
    [*] --> NeedsVehicle: no matching stock
    [*] --> VehicleBlocked: matching stock blocked
    NeedsVehicle --> VehicleBlocked: matching vehicle received and blocked
    VehicleBlocked --> Retailed: retail recorded
    NeedsVehicle --> Cancelled
    VehicleBlocked --> Cancelled: vehicle released to stock
    Retailed --> [*]
```

**Cancelling a booking** (*approved 19/12/2026*): the reason is required. The enquiry it came from changes to **Booking cancelled** and its history shows "Booking cancelled: reason". The enquiry is not reopened; if the customer comes back, add a new enquiry.

**Bookings screen tabs:** Needs vehicle, Vehicle booked, **Retailed**, Paperwork pending, All bookings. Once retailed, a booking moves to the Retailed tab as a sale and leaves the booking lists (All bookings shows waiting, booked and cancelled ones). On the Stock screen, a booked or retailed bike shows who it is booked for or sold to, only to the executive who owns that customer, and to the Admin.

---

## 6. Retail, then insurance, then registration

1. **Retail:** record invoice no., retail date and **payment method**, as references only with no amount. The vehicle becomes **Retailed** and is **added to the customer's profile** ("My vehicles").
   - **Payment method** is required: **Cash** (the customer pays in full, by any means) or **Finance**.
   - If **Finance**, the **financier** is required and is picked from the dealer's financier list. Nothing else is entered: no amounts, no loan number.
   - **Customer and nominee details** are required at retail (*approved 21/12/2026, built*):
     - **On the customer** (kept for their next purchase, and pre-filled from it): address with a separate **6-digit pincode**; **guardian** as S/O, D/O, W/O or C/O plus a name; **date of birth** (18 or older); **Aadhaar** (12 digits, checked for typing mistakes, stored and shown in full); **PAN** (optional, like ABCDE1234F); **secondary mobile** (optional, different from the main one).
     - **On the sale:** the **nominee** for the insurance (name; relation: Spouse, Father, Mother, Son, Daughter, Brother, Sister or Other; date of birth) and the **RTO office code**, like TN25 (pre-filled with the code the person used last).
     - The sale's Executive or the Admin can correct them from the sale while it is active. **Edit customer** shows the customer fields too, optional there.
     - Sales recorded before this change show **Details missing** with an **Add details** button. Nothing forces them.
     - Aadhaar and PAN are seen only by those who can see the customer (owner Executive, Admin, Master) and are **never written to the activity log or notifications**. Storing full Aadhaar numbers carries UIDAI/DPDP duties: take the customer's consent and use it only for registration and insurance.
2. **Insurance pending:** the app keeps notifying until insurance details are entered (insurer, policy no., start date). These are typed in, with no file upload.
3. **Registration pending:** only after insurance is in (this order is fixed), the app keeps notifying until the **registration number** is entered. It must start with the sale's RTO office code (the box starts with it filled in).
4. When both are done, the vehicle's paperwork is complete.

```
Retailed → Insurance pending → Registration pending → Paperwork complete
```

### Customer returns a sold bike (rare) — *approved 19/12/2026, built with the Retail screen*
Very occasionally a customer returns a bike after the retail.

- **Admin only**, with the **return date** and a **reason** (both required). Written to the activity log.
- The retail is marked **Returned** (it is not deleted). The invoice no., payment method, financier, insurance and registration details stay on it as history.
- The customer keeps their profile; the bike moves from "My vehicles" to their history as **Returned on DD/MM/YYYY**.
- The booking is marked **Returned**.
- Reminders stop: insurance and registration reminders end, and every service not yet done is closed as **Cancelled (bike returned)**. Services already done stay.
- The bike goes **back into stock** as **In stock**, marked **"Returned by customer"** so everyone can see it is not a new bike. From there it can be sold again (a new booking and retail, with its own paperwork) or returned to the vendor.

```
Retailed → Returned  (retail)        vehicle: Retailed → In stock (marked "Returned by customer")
```

### Financiers (set up by Admin)
- The Admin keeps the dealership's **financier list** (banks and finance companies that fund customers' bikes): name, contact person, mobile, city and notes. Each dealer has their own list.
- A financier no longer used can be hidden. Retails already made keep showing its name.
- Where the financier pays the money (the dealer's receiving account) is **not** recorded in this version. It belongs with the accounts module in a later version.

---

## 7. Service schedule and service follow-up

### Service schedule set on the model
When an Admin creates a model, they enter its service schedule as a list. For example:

| # | Service | Due after (days from retail) | Or after (km) | Type |
| --- | --- | --- | --- | --- |
| 1 | 1st service | 30 | 750 | Free |
| 2 | 2nd service | 180 | 5,000 | Free |
| 3 | 3rd service | 365 | 10,000 | Free |
| 4 | Periodic | every 180 after that | every 5,000 | Paid |

### After retail
- The app **generates that vehicle's services** from its model's schedule, with **due date = retail date + days**.
- Each service is **Upcoming**. From *X days before due* (Admin setting, for example 7) it becomes **Due**, then **Overdue** after the due date.
- Due and overdue services appear in the **service follow-up list**. Each call is logged (date, note, outcome, next follow-up date), the same way as enquiry follow-ups.
- The service ends as **Done** (date, km reading) or **Skipped / Not reachable** (reason).

```
Upcoming → Due (reminder window) → Overdue
              └──────────┴──────▶ Done (date, km) / Skipped (reason)
```

### Services screen — *approved 19/12/2026, built*
- Tabs: **To call** (overdue, then due now), **Upcoming**, **Closed** (done, skipped, cancelled because the bike was returned) and **All services**. Executives see their own customers' services; the Admin sees all and can filter by executive.
- **Log call** on a service: *Call again* (note and next call date), *Service done* (date, km reading optional) or *Skipped* (reason: Not reachable, Serviced elsewhere, Vehicle sold / moved away, Not interested, Other). Done and Skipped close the service; later services stay open.
- A planned call date decides when the service shows in To call again. Without one, the service shows from its reminder window.
- The **reminder window** (days before the due date, 0 to 60, default 7) is set by the Admin on the Services screen. Changes are logged.
- The sidebar shows how many services are to be called about. A sale's service schedule links to each service.

**Enquiry after retail** (*approved 19/12/2026*): when a booking is retailed, its enquiry changes from Booked to **Retailed** and its history shows the invoice. If the customer returns the bike, the enquiry stays Retailed and its history shows the return.

---

### Dashboard — *approved 19/12/2026, built*
- Four cards: **Follow-ups due**, **Bookings waiting** (and how many can be blocked now), **Paperwork pending** and **Services to call**. Each opens that screen at the right tab.
- **Today's work**: up to five of the most urgent items in each group (follow-ups, bikes in stock to block, paperwork, services), each with a call button; tapping one opens it.
- **This month**: enquiries, bookings, bikes retailed and services done, so far this month. Each shows the change against the same days of last month (e.g. 1–22 November on 22 December), so the comparison is fair partway through a month. Bikes the customer returned are not counted as retailed. Counts only.
- **Search** (*approved 22/12/2026, built*; Admin and Executives): a box at the top of the dashboard finds a **customer by mobile** (main or second, typed with or without +91 or spaces) or a **bike by registration or chassis number**. A chassis number matches on any part of it, e.g. its last 6 characters. At least 6 letters or digits are needed; spaces, dashes and capitals don't matter. Results follow the usual rules: an Executive finds only their own customers and sales, and a bike sold or booked by someone else shows its status only. A result opens the customer, the sale, or the bike's stock record.
- **Dashboard order** (*design approved 22/12/2026, see `docs/mockups/`*): summary cards, This month, then (Admin) Analysis, then Stock in showroom. Each chart has its own form: columns, funnel, ring, coloured tiles, ranked list, half-ring gauge, table, and age columns in deepening orange.
- Executives see their own work. The Admin sees the whole dealership.
- **Stock in showroom** (*approved 22/12/2026, built*; Admin and Executives): In stock, Booked and Total by brand; each brand opens to its models. A model, or "See all", opens the Stock screen filtered to it.
- **Admin dashboard** (*changed 22/12/2026*): no Today's work lists. Instead an **Analysis** section, with a period choice (this month, last 3 months, last 6 months). Counts only:
  - **Sales per month** (always the last 6 months; bikes returned by the customer left out)
  - **Enquiry funnel**: enquiries made in the period → booked → retailed, with %, plus lost and still open
  - **Why enquiries were lost**, by reason
  - **After retail status**: paperwork of the period's sales (Insurance pending, Registration pending, Complete), with the oldest wait in days. Services are not included.
  - **Top models sold** (top 5, the rest as "Other models")
  - **Cash and finance**, and finance sales by financier
  - **By executive**: enquiries, bookings, retailed and conversion % (their enquiries from the period already retailed)
  - **Stock age**: bikes in the showroom now, 0–30, 31–60, 61–90 and over 90 days since they arrived
- Executives keep **Today's work** and have no charts.

## 8. Notifications (in the app)

A bell icon and dashboard lists, worked out from dates and statuses:

| Notification | Goes to |
| --- | --- |
| Enquiry follow-up due today or overdue | Assigned Executive, plus Admin |
| Matching vehicle received for a *Needs vehicle* booking | Booking's Executive, plus Admin |
| Insurance pending after retail | Retail's Executive, plus Admin |
| Registration no. pending after insurance | Retail's Executive, plus Admin |
| Service due or overdue | Assigned Executive, plus Admin |
| Subscription expiring | Dealer Admin, plus Master |
| Record moved to you | The receiving Executive |

SMS, WhatsApp and push notifications to staff or customers can come later.

### How the bell works — *approved 20/12/2026, built*
- **Daily reminders**, one per topic: follow-ups due, waiting bookings with a bike in stock, sales waiting for paperwork, services to call about. Each opens the matching tab (Enquiries *Due*, Bookings *Needs vehicle* / *Paperwork pending*, Services *To call*).
- Executives get reminders for their own records. The Admin gets whole-team reminders ("across the team").
- A topic with nothing due gets no reminder. Each day's reminders replace the day before's.
- Reminders are made on the **first app open each day**, once per person per day.
- **Subscription warnings** at 30, 7 and 1 days before the end date, and once in the grace period, each shown only once. Dealer Admins see "Contact Trulle Tech to renew." Master gets one per dealer, opening that dealer's page.
- Instant notices (matching bike added to stock, record moved to you) still arrive as they happen.

---

## 9. End-to-end at a glance

```mermaid
flowchart LR
    V[Vendor] -->|vehicle received| ST[Stock]
    C[Customer] --> E[Enquiry + follow-ups]
    E -->|Lost| L[Closed: lost]
    E -->|Booked| B{Matching vehicle in stock?}
    B -->|Yes| VB[Block vehicle]
    B -->|No| NV[Needs vehicle] -->|vehicle received| VB
    VB --> R[Retail: added to customer profile]
    R --> I[Insurance details] --> RN[Registration no.]
    R --> S[Service schedule from model] --> SF[Service follow-ups]
```

---

### Passwords — *admin reset approved 20/12/2026, built*
- Everyone can change their own password (user menu → Change password).
- **Forgot password:** there is no email link. An **Admin resets an Executive's** password (Users → ⋯ → Reset password), and **Master resets a dealer's Admin** (dealer page → Reset password). The new temporary password is shown once, to pass on; the person should change it after signing in.
- Nobody resets their own password this way. Admins can't reset during the read-only grace period.
- After a reset, the person is signed out of every device (within the hour, when their current sign-in token runs out).
- Every reset is written to the activity log ("Password reset for …"). The password itself is never stored or logged by DealerDesk.
- Runs in the `reset-password` server function (Supabase Edge Function), which holds the rules.

## 10. Ownership, moving records and the activity log

- Every customer has an **owner Executive**. Their enquiries, bookings, retailed vehicles, insurance and registration tasks, and service follow-ups all go with the customer.
- **Only an Admin can move** a customer, with everything under it, from one Executive to another, either one at a time or in bulk (for example, when an Executive leaves). A reason is required.
- **Activity log** (Admin and Master can read it; nobody can edit or delete it). It records:
  - record moves: who moved what, from whom, to whom, when and why
  - creates and status changes: enquiry lost or booked, vehicle blocked or released, retail, insurance, registration, service done
  - user changes: Executive added, disabled or re-enabled, password reset
  - Master opening a dealer's data (**visible to Master only**, hidden from the dealer's Admin)
  - Sign-ins are **not** logged (*decided 21/12/2026*): they were most of the log's growth and told the dealer little. Entries written before then were deleted.

### Activity log screen — *approved 20/12/2026, built*
- **Admin** (Manage → Activity log): the dealership's entries, newest first. Each line shows when, what happened, who did it, and its kind (Sales, Bookings, Stock, Services, Users, Settings). Filters: dates (last 30 days to start with), kind and person. Tapping an entry opens its record where there is one. Changes made by Master (e.g. a renewal) show **DealerDesk** as the person.
- **Master** (Activity log): every dealer, with a Dealer filter and column, including DealerDesk's own visits. Each dealer's page shows its 10 latest entries, with a link to see all.
- Entries load 200 at a time; "Load older entries" fetches more. There is no export.

## 11. Decisions (18/12/2026)
1. Each dealer builds their own catalogue.
2. Executives see only their own records. Admin can move records between Executives, and every move is logged. Each subscription has an Executive limit of 5 for now.
3. Master can access dealer data, and that access is logged. Master's visits are kept in the log but hidden from the dealer (decided 18/12/2026).
4. One showroom per dealer, with no branches.
5. No money in this version.
6. No transit status. Statuses apply only to vehicles in the showroom.
7. Insurance first, then registration.
8. **No file uploads anywhere in the app.** Insurance and registration are typed-in details only.
9. Bikes come from **vendors**, not straight from the manufacturer. Each dealer keeps a vendor list, and every vehicle received records its vendor (decided 18/12/2026).
10. Retail records the **payment method** (Cash or Finance) and, for Finance, the **financier** from the dealer's list. No amounts, and no receiving account until the accounts module (decided 18/12/2026).
